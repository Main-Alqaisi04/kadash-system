import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { PickOption } from "@/components/custody/line-picker";
import { holdersOfUser } from "./stock";
import { thumbPath } from "@/lib/uploads";
import { getHolderStocks } from "./transfers";

/** Maintenance tickets (Phase 6). Everything runs as the signed-in user (RLS decides who sees which ticket). */

export type TicketStatus = "new" | "assigned" | "in_progress" | "done" | "closed";
export type TicketRow = {
  id: string;
  ticketNo: string;
  source: "portal" | "internal";
  requesterName: string | null;
  requesterPhone: string | null;
  projectId: string | null;
  projectName: string | null;
  apartmentNo: string | null;
  address: string | null;
  /** item 19: the customer's map link (opens in the maps app) */
  locationUrl: string | null;
  /** item 20: an apartment outside the company's projects (projectName then reads «خارج المشاريع», the free text is in address) */
  outside: boolean;
  apartmentId: string | null;
  matchStatus: "matched" | "unmatched" | "linked";
  problemType: string;
  description: string;
  priority: "normal" | "urgent";
  status: TicketStatus;
  managerNotes: string | null;
  assignedTo: string | null;
  assigneeName: string | null;
  assignedAt: string | null;
  dueAt: string | null;
  arrivedAt: string | null;
  completedAt: string | null;
  workSummary: string | null;
  feedbackToken: string;
  createdAt: string;
  /** past the target response time and not finished (red) */
  late: boolean;
};
export type TicketPhoto = { id: string; kind: "customer" | "before" | "after"; url: string; thumbUrl: string };
export type TicketEvent = { id: string; event: string; note: string | null; createdAt: string; actor: string | null };

type Db = {
  id: string; ticket_no: string; source: "portal" | "internal"; requester_name: string | null; requester_phone: string | null; project_id: string | null;
  apartment_no_text: string | null; address_text: string | null; apartment_id: string | null; match_status: TicketRow["matchStatus"]; problem_type: string;
  description: string; priority: TicketRow["priority"]; status: TicketStatus; manager_notes: string | null; assigned_to: string | null; assigned_at: string | null;
  due_at: string | null; arrived_at: string | null; completed_at: string | null; work_summary: string | null; feedback_token: string; created_at: string;
  location_url: string | null; outside_project: boolean; project_other: string | null;
  projects: { name: string } | null; assignee: { full_name: string } | null;
};
const SELECT =
  "id, ticket_no, source, requester_name, requester_phone, project_id, apartment_no_text, address_text, apartment_id, match_status, problem_type, description, priority, status, manager_notes, assigned_to, assigned_at, due_at, arrived_at, completed_at, work_summary, feedback_token, created_at, location_url, outside_project, project_other, projects(name), assignee:users!maintenance_tickets_assigned_to_fkey(full_name)";

const toRow = (r: Db): TicketRow => ({
  id: r.id, ticketNo: r.ticket_no, source: r.source, requesterName: r.requester_name, requesterPhone: r.requester_phone, projectId: r.project_id,
  projectName: r.projects?.name ?? (r.outside_project ? "خارج المشاريع" : null), apartmentNo: r.apartment_no_text,
  address: [r.project_other, r.address_text].filter(Boolean).join(" — ") || null, locationUrl: r.location_url, outside: r.outside_project, apartmentId: r.apartment_id, matchStatus: r.match_status,
  problemType: r.problem_type, description: r.description, priority: r.priority, status: r.status, managerNotes: r.manager_notes, assignedTo: r.assigned_to,
  assigneeName: r.assignee?.full_name ?? null, assignedAt: r.assigned_at, dueAt: r.due_at, arrivedAt: r.arrived_at, completedAt: r.completed_at,
  workSummary: r.work_summary, feedbackToken: r.feedback_token, createdAt: r.created_at,
  late: !["done", "closed"].includes(r.status) && !!r.due_at && new Date(r.due_at).getTime() < Date.now(),
});

export async function listTickets(filter: { status?: string; source?: string; unassigned?: boolean; urgent?: boolean; late?: boolean; archived?: boolean } = {}): Promise<TicketRow[]> {
  const supabase = await createClient();
  let q = supabase.from("maintenance_tickets").select(SELECT).order("created_at", { ascending: false }).limit(300);
  if (filter.status === "open") q = q.in("status", ["new", "assigned", "in_progress"]);
  else if (filter.status) q = q.eq("status", filter.status);
  q = filter.archived ? q.not("hidden_at", "is", null) : q.is("hidden_at", null);
  if (filter.urgent) q = q.eq("priority", "urgent");
  if (filter.late) q = q.lt("due_at", new Date().toISOString()).in("status", ["new", "assigned", "in_progress"]);
  if (filter.source) q = q.eq("source", filter.source);
  if (filter.unassigned) q = q.is("assigned_to", null).eq("status", "new");
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as unknown as Db[]).map(toRow);
}

export async function getTicket(id: string): Promise<{ ticket: TicketRow; photos: TicketPhoto[]; events: TicketEvent[] } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("maintenance_tickets").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [{ data: ph }, { data: ev }] = await Promise.all([
    supabase.from("ticket_photos").select("id, kind, path").eq("ticket_id", id).order("created_at"),
    supabase.from("ticket_events").select("id, event, note, created_at, users(full_name)").eq("ticket_id", id).order("created_at"),
  ]);
  const photos = await signPhotos((ph ?? []) as { id: string; kind: TicketPhoto["kind"]; path: string }[]);
  return {
    ticket: toRow(data as unknown as Db),
    photos,
    events: ((ev ?? []) as unknown as { id: string; event: string; note: string | null; created_at: string; users: { full_name: string } | null }[]).map((e) => ({
      id: e.id, event: e.event, note: e.note, createdAt: e.created_at, actor: e.users?.full_name ?? null,
    })),
  };
}

async function signPhotos(rows: { id: string; kind: TicketPhoto["kind"]; path: string }[]): Promise<TicketPhoto[]> {
  if (!rows.length) return [];
  const { data } = await createAdminClient().storage.from("ticket-photos").createSignedUrls(rows.flatMap((r) => [r.path, thumbPath(r.path)]), 3600);
  const urls = new Map((data ?? []).filter((u) => u.signedUrl).map((u) => [u.path, u.signedUrl]));
  // lists show the small thumbnail (when the phone made one); the link opens the full photo
  return rows.map((r) => ({ id: r.id, kind: r.kind, url: urls.get(r.path) ?? "", thumbUrl: urls.get(thumbPath(r.path)) ?? urls.get(r.path) ?? "" })).filter((p) => p.url);
}

/** The technician's jobs: assigned to him and not finished, with the photo counts the 4 steps need. */
export async function getMyJobs(userId: string): Promise<{ ticket: TicketRow; before: number; after: number }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("maintenance_tickets").select(SELECT).eq("assigned_to", userId).in("status", ["assigned", "in_progress"]).order("created_at");
  if (error) throw error;
  const rows = ((data ?? []) as unknown as Db[]).map(toRow);
  if (!rows.length) return [];
  const { data: ph } = await supabase.from("ticket_photos").select("ticket_id, kind").in("ticket_id", rows.map((r) => r.id));
  const count = (id: string, kind: string) => (ph ?? []).filter((p) => p.ticket_id === id && p.kind === kind).length;
  return rows.map((t) => ({ ticket: t, before: count(t.id, "before"), after: count(t.id, "after") }));
}

/** Consumables the technician holds (the materials he can report as used on a job). */
export async function myMaterialOptions(userId: string): Promise<PickOption[]> {
  const stocks = await getHolderStocks(await holdersOfUser(userId));
  const seen = new Set<string>();
  return stocks.flatMap((h) => h.consumeOptions).filter((o) => {
    const k = `${o.itemId}|${o.condition}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
}
