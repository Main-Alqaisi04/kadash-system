import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { thumbPath } from "@/lib/uploads";

/** طلبات التصميم from the portal. RLS: admin or customers.view (the design manager). */
export type DesignStatus = "new" | "in_progress" | "done";
export type DesignRow = {
  id: string;
  requestNo: string;
  name: string;
  phone: string;
  projectName: string | null;
  outside: boolean;
  /** the free «أخرى» text */
  other: string | null;
  apartmentNo: string | null;
  area: number | null;
  locationUrl: string | null;
  description: string;
  status: DesignStatus;
  notes: string | null;
  createdAt: string;
  photos: { id: string; url: string; thumbUrl: string }[];
};

type Db = {
  id: string; request_no: string; name: string; phone: string; outside_project: boolean; project_other: string | null; apartment_no_text: string | null;
  area_m2: number | null; location_url: string | null; description: string; status: DesignStatus; notes: string | null; created_at: string;
  projects: { name: string } | null; design_request_photos: { id: string; path: string }[];
};
export const DESIGN_SELECT =
  "id, request_no, name, phone, outside_project, project_other, apartment_no_text, area_m2, location_url, description, status, notes, created_at, projects(name), design_request_photos(id, path)";

export async function listDesignRequests(filter: { status?: string } = {}): Promise<DesignRow[]> {
  const supabase = await createClient();
  let q = supabase.from("design_requests").select(DESIGN_SELECT).order("created_at", { ascending: false }).limit(300);
  if (filter.status === "open") q = q.in("status", ["new", "in_progress"]);
  else if (filter.status === "new" || filter.status === "in_progress" || filter.status === "done") q = q.eq("status", filter.status);
  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as unknown as Db[];
  const paths = rows.flatMap((r) => r.design_request_photos.flatMap((p) => [p.path, thumbPath(p.path)]));
  const signed = paths.length ? (await createAdminClient().storage.from("ticket-photos").createSignedUrls(paths, 3600)).data ?? [] : [];
  const url = new Map(signed.map((s) => [s.path, s.signedUrl]));
  return rows.map((r) => ({
    id: r.id, requestNo: r.request_no, name: r.name, phone: r.phone, projectName: r.projects?.name ?? (r.outside_project ? "خارج المشاريع" : null), outside: r.outside_project,
    other: r.project_other, apartmentNo: r.apartment_no_text, area: r.area_m2 === null ? null : Number(r.area_m2), locationUrl: r.location_url, description: r.description,
    status: r.status, notes: r.notes, createdAt: r.created_at,
    photos: r.design_request_photos.map((p) => ({ id: p.id, url: url.get(p.path) ?? "", thumbUrl: url.get(thumbPath(p.path)) ?? url.get(p.path) ?? "" })).filter((p) => p.url),
  }));
}
