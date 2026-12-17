import "server-only";
import { createClient } from "@/lib/supabase/server";
import { cleanForms, type PortalForm } from "@/lib/portal-forms";

/** Customer ratings from the public portal (Phase 11). Only users with the customers permission can read them (RLS). */

export type FeedbackRow = {
  id: string;
  kind: "apartment" | "maintenance";
  name: string | null;
  phone: string | null;
  projectId: string | null;
  projectName: string | null;
  apartmentNo: string | null;
  address: string | null;
  locationUrl: string | null;
  outside: boolean;
  apartmentId: string | null;
  matchStatus: "matched" | "unmatched" | "linked";
  ticketNo: string | null;
  satisfied: boolean;
  answers: { label: string; score: number }[];
  notes: string | null;
  isRead: boolean;
  createdAt: string;
};

type Db = {
  id: string; kind: FeedbackRow["kind"]; name: string | null; phone: string | null; project_id: string | null; apartment_no_text: string | null; address_text: string | null;
  location_url: string | null; outside_project: boolean; project_other: string | null;
  apartment_id: string | null; match_status: FeedbackRow["matchStatus"]; satisfied: boolean; answers: { label: string; score: number }[] | null; notes: string | null;
  is_read: boolean; created_at: string; projects: { name: string } | null; maintenance_tickets: { ticket_no: string } | null;
};

export async function listFeedback(kind: "apartment" | "maintenance", filter: { project?: string; satisfied?: string; apartment?: string; from?: string; to?: string; unread?: string; id?: string; archived?: boolean } = {}): Promise<FeedbackRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from("customer_feedback")
    .select("id, kind, name, phone, project_id, apartment_no_text, address_text, location_url, outside_project, project_other, apartment_id, match_status, satisfied, answers, notes, is_read, created_at, projects(name), maintenance_tickets(ticket_no)")
    .eq("kind", kind)
    .order("created_at", { ascending: false })
    .limit(500);
  if (filter.project) q = q.eq("project_id", filter.project);
  q = filter.archived ? q.not("hidden_at", "is", null) : q.is("hidden_at", null);
  if (filter.unread === "1") q = q.eq("is_read", false);
  if (/^[0-9a-f-]{36}$/i.test(filter.id ?? "")) q = q.eq("id", filter.id!);
  if (filter.satisfied === "yes") q = q.eq("satisfied", true);
  if (filter.satisfied === "no") q = q.eq("satisfied", false);
  if (/^\d{4}-\d{2}-\d{2}$/.test(filter.from ?? "")) q = q.gte("created_at", `${filter.from}T00:00:00+03:00`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(filter.to ?? "")) q = q.lte("created_at", `${filter.to}T23:59:59.999+03:00`);
  if (filter.apartment) q = q.ilike("apartment_no_text", `%${filter.apartment}%`);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as unknown as Db[]).map((r) => ({
    id: r.id, kind: r.kind, name: r.name, phone: r.phone, projectId: r.project_id, projectName: r.projects?.name ?? (r.outside_project ? "خارج المشاريع" : null), apartmentNo: r.apartment_no_text,
    address: [r.project_other, r.address_text].filter(Boolean).join(" — ") || null, locationUrl: r.location_url, outside: r.outside_project, apartmentId: r.apartment_id, matchStatus: r.match_status, ticketNo: r.maintenance_tickets?.ticket_no ?? null, satisfied: r.satisfied,
    answers: r.answers ?? [], notes: r.notes, isRead: r.is_read, createdAt: r.created_at,
  }));
}

export type CriteriaRow = { id: string; kind: "apartment" | "maintenance"; label: string; sort: number; active: boolean };
export async function listCriteria(): Promise<CriteriaRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("feedback_criteria").select("id, kind, label, sort, active").order("kind").order("sort");
  if (error) throw error;
  return (data ?? []) as CriteriaRow[];
}

export async function portalLinkState(): Promise<{ active: boolean; since: string | null; forms: PortalForm[] }> {
  const supabase = await createClient();
  const { data } = await supabase.from("portal_links").select("created_at, forms").eq("active", true).maybeSingle();
  return { active: !!data, since: data?.created_at ?? null, forms: cleanForms(data?.forms) };
}
