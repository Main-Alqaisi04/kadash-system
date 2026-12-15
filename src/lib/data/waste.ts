import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { IncidentKind, IncidentStatus, RequestColor, RequestStatus } from "@/lib/ui-labels";

/** Incidents, consumption rules and material requests (Phases 4 + 5). Everything runs as the signed-in user (RLS). */

export type ItemOption = { id: string; name: string; unit: string; itemClass: string; shape: string | null; size: string | null; group?: string; decimal?: boolean };

export async function getItemOptions(consumableOnly = false): Promise<ItemOption[]> {
  const supabase = await createClient();
  const all: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase.from("items").select("id, name, item_class, shape, size, units(name, allow_decimal), item_groups(name)").eq("active", true).order("name").range(from, from + 999);
    if (consumableOnly) q = q.eq("item_class", "consumable");
    const { data, error } = await q;
    if (error) throw error;
    all.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return (all as unknown as { id: string; name: string; item_class: string; shape: string | null; size: string | null; units: { name: string; allow_decimal: boolean } | null; item_groups: { name: string } | null }[]).map((i) => ({
    id: i.id,
    name: i.name,
    unit: i.units?.name ?? "",
    itemClass: i.item_class,
    shape: i.shape,
    size: i.size,
    group: i.item_groups?.name ?? undefined,
    decimal: !!i.units?.allow_decimal,
  }));
}

// ---------------------------------------------------------------- incidents
export type IncidentRow = {
  id: string;
  docNo: string;
  kind: IncidentKind;
  status: IncidentStatus;
  itemName: string | null;
  unitName: string;
  qty: number | null;
  shape: string | null;
  size: string | null;
  occurredOn: string;
  reason: string | null;
  comment: string | null;
  reporterName: string | null;
  createdAt: string;
  transferId: string | null;
  transferDocNo: string | null;
  resolution: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  photoUrl: string | null;
};

type Db = {
  id: string; doc_no: string; kind: IncidentKind; status: IncidentStatus; qty: number | string | null; shape: string | null; size: string | null;
  occurred_on: string; reason: string | null; comment: string | null; reporter_name: string | null; created_at: string; transfer_id: string | null;
  resolution: string | null; resolution_note: string | null; resolved_at: string | null; photo_path: string | null;
  items: { name: string; units: { name: string } | null } | null; transfers: { doc_no: string } | null;
};
const SELECT = "id, doc_no, kind, status, qty, shape, size, occurred_on, reason, comment, reporter_name, created_at, transfer_id, resolution, resolution_note, resolved_at, photo_path, items(name, units(name)), transfers(doc_no)";

async function sign(paths: (string | null)[]) {
  const list = paths.filter(Boolean) as string[];
  const urls = new Map<string, string>();
  if (!list.length) return urls;
  const store = createAdminClient().storage;
  // photos come from incident reports or from the transfer-photos bucket (shortage evidence)
  const own = list.filter((p) => p.startsWith("incident/"));
  const other = list.filter((p) => !p.startsWith("incident/"));
  for (const [bucket, ps] of [["incident-photos", own], ["transfer-photos", other]] as const) {
    if (!ps.length) continue;
    const { data } = await store.from(bucket).createSignedUrls(ps, 3600);
    for (const u of data ?? []) if (u.path && u.signedUrl) urls.set(u.path, u.signedUrl);
  }
  return urls;
}

const toRow = (r: Db, urls: Map<string, string>): IncidentRow => ({
  id: r.id, docNo: r.doc_no, kind: r.kind, status: r.status, itemName: r.items?.name ?? null, unitName: r.items?.units?.name ?? "",
  qty: r.qty == null ? null : Number(r.qty), shape: r.shape, size: r.size, occurredOn: r.occurred_on, reason: r.reason, comment: r.comment,
  reporterName: r.reporter_name, createdAt: r.created_at, transferId: r.transfer_id, transferDocNo: r.transfers?.doc_no ?? null,
  resolution: r.resolution, resolutionNote: r.resolution_note, resolvedAt: r.resolved_at, photoUrl: r.photo_path ? (urls.get(r.photo_path) ?? null) : null,
});

export async function listIncidents(filter: { status?: string; kind?: string } = {}): Promise<IncidentRow[]> {
  const supabase = await createClient();
  let q = supabase.from("incidents").select(SELECT).order("created_at", { ascending: false }).limit(200);
  if (filter.status === "active") q = q.neq("status", "closed");
  else if (filter.status) q = q.eq("status", filter.status);
  if (filter.kind) q = q.eq("kind", filter.kind);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as unknown as Db[]).map((r) => toRow(r, new Map()));
}

export async function getIncident(id: string): Promise<IncidentRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("incidents").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const r = data as unknown as Db;
  return toRow(r, await sign([r.photo_path]));
}

// ---------------------------------------------------------------- rules
export type RuleRow = {
  id: string; itemId: string; itemName: string; unitName: string; scope: "apartment" | "floor";
  typeId: string | null; typeName: string | null; projectId: string | null; projectName: string | null;
  expectedQty: number; greenPct: number; yellowPct: number; notes: string | null;
};

export async function listRules(): Promise<RuleRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("consumption_rules")
    .select("id, item_id, scope, apartment_type_id, project_id, expected_qty, green_pct, yellow_pct, notes, items(name, units(name)), apartment_types(name), projects(name)")
    .order("scope");
  if (error) throw error;
  type D = { id: string; item_id: string; scope: "apartment" | "floor"; apartment_type_id: string | null; project_id: string | null; expected_qty: number | string; green_pct: number; yellow_pct: number; notes: string | null; items: { name: string; units: { name: string } | null } | null; apartment_types: { name: string } | null; projects: { name: string } | null };
  return ((data ?? []) as unknown as D[])
    .map((r) => ({
      id: r.id, itemId: r.item_id, itemName: r.items?.name ?? "—", unitName: r.items?.units?.name ?? "", scope: r.scope,
      typeId: r.apartment_type_id, typeName: r.apartment_types?.name ?? null, projectId: r.project_id, projectName: r.projects?.name ?? null,
      expectedQty: Number(r.expected_qty), greenPct: r.green_pct, yellowPct: r.yellow_pct, notes: r.notes,
    }))
    .sort((a, b) => (a.typeName ?? "").localeCompare(b.typeName ?? "", "ar") || a.itemName.localeCompare(b.itemName, "ar"));
}

// ---------------------------------------------------------------- requests
export type RequestTarget = { scope: "apartment" | "floor"; id: string; label: string; projectId: string; projectName: string; floorLabel: string };

/** Apartments and floors the user may request materials for (his projects; admin: all). */
export async function getRequestTargets(): Promise<RequestTarget[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select("id, name, buildings(name, floors(id, number, apartments(id, number)))").eq("status", "active").order("name");
  if (error) throw error;
  type P = { id: string; name: string; buildings: { name: string; floors: { id: string; number: number; apartments: { id: string; number: string }[] }[] }[] };
  const out: RequestTarget[] = [];
  for (const p of (data ?? []) as unknown as P[])
    for (const b of p.buildings ?? [])
      for (const f of b.floors ?? []) {
        out.push({ scope: "floor", id: f.id, label: `${p.name} · ${b.name} · طابق ${f.number} (كل الطابق)`, projectId: p.id, projectName: p.name, floorLabel: `${b.name} · طابق ${f.number}` });
        for (const a of f.apartments ?? []) out.push({ scope: "apartment", id: a.id, label: `${p.name} · ${b.name} · طابق ${f.number} · شقة ${a.number}`, projectId: p.id, projectName: p.name, floorLabel: `${b.name} · طابق ${f.number}` });
      }
  return out;
}

export type RequestLine = {
  id: string; itemId: string; itemName: string; unitName: string; qty: number; expected: number | null; cumulativeBefore: number; pct: number | null; color: RequestColor;
  received: number | null; returnedOk: number | null; returnedDamaged: number | null; lost: number | null; consumed: number | null; finalPct: number | null; finalColor: RequestColor | null; outlier: boolean;
};
export type RequestRow = {
  id: string; docNo: string; scope: "apartment" | "floor" | "project"; apartmentId: string | null; floorId: string | null; projectId: string; projectName: string; label: string;
  requesterId: string | null; requesterName: string | null; status: RequestStatus; color: RequestColor; note: string | null; decisionNote: string | null;
  createdAt: string; closedAt: string | null; lines: RequestLine[];
};

type RDb = {
  id: string; doc_no: string; scope: "apartment" | "floor" | "project"; apartment_id: string | null; floor_id: string | null; project_id: string; requested_by: string | null;
  requester_name: string | null; status: RequestStatus; color: RequestColor; note: string | null; decision_note: string | null; created_at: string; closed_at: string | null;
  projects: { name: string } | null; apartments: { number: string } | null; floors: { number: number } | null;
  material_request_lines: { id: string; item_id: string; qty: number | string; expected_qty: number | string | null; cumulative_before: number | string; pct: number | string | null; color: RequestColor;
    received: number | string | null; returned_ok: number | string | null; returned_damaged: number | string | null; lost: number | string | null; consumed: number | string | null;
    final_pct: number | string | null; final_color: RequestColor | null; outlier: boolean; items: { name: string; units: { name: string } | null } | null }[];
};
const n = (v: number | string | null) => (v == null ? null : Number(v));
const RSEL = "id, doc_no, scope, apartment_id, floor_id, project_id, requested_by, requester_name, status, color, note, decision_note, created_at, closed_at, projects(name), apartments(number), floors(number), material_request_lines(id, item_id, qty, expected_qty, cumulative_before, pct, color, received, returned_ok, returned_damaged, lost, consumed, final_pct, final_color, outlier, items(name, units(name)))";

const toReq = (r: RDb): RequestRow => ({
  id: r.id, docNo: r.doc_no, scope: r.scope, apartmentId: r.apartment_id, floorId: r.floor_id, projectId: r.project_id, projectName: r.projects?.name ?? "—",
  label: [r.projects?.name ?? "", r.apartments ? `شقة ${r.apartments.number}` : r.floors ? `طابق ${r.floors.number}` : "بدون تحديد موقع"].join(" · "),
  requesterId: r.requested_by, requesterName: r.requester_name, status: r.status, color: r.color, note: r.note, decisionNote: r.decision_note, createdAt: r.created_at, closedAt: r.closed_at,
  lines: r.material_request_lines.map((l) => ({
    id: l.id, itemId: l.item_id, itemName: l.items?.name ?? "—", unitName: l.items?.units?.name ?? "", qty: Number(l.qty), expected: n(l.expected_qty), cumulativeBefore: Number(l.cumulative_before),
    pct: n(l.pct), color: l.color, received: n(l.received), returnedOk: n(l.returned_ok), returnedDamaged: n(l.returned_damaged), lost: n(l.lost), consumed: n(l.consumed),
    finalPct: n(l.final_pct), finalColor: l.final_color, outlier: l.outlier,
  })),
});

export async function listRequests(): Promise<RequestRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("material_requests").select(RSEL).order("created_at", { ascending: false }).limit(200);
  if (error) throw error;
  return ((data ?? []) as unknown as RDb[]).map(toReq);
}

export async function getRequest(id: string): Promise<RequestRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("material_requests").select(RSEL).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? toReq(data as unknown as RDb) : null;
}

/** Approved requests waiting for the keeper (shown on the issue page). */
export async function listApprovedRequests(): Promise<RequestRow[]> {
  return (await listRequests()).filter((r) => r.status === "approved");
}

/** Live numbers (received / returned / damaged / lost / consumed) before the request is closed. */
export async function getRequestNumbers(id: string): Promise<Map<string, { received: number; returnedOk: number; returnedDamaged: number; lost: number; consumed: number }>> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("request_numbers", { p_id: id });
  const m = new Map<string, { received: number; returnedOk: number; returnedDamaged: number; lost: number; consumed: number }>();
  for (const r of (data ?? []) as { item_id: string; received: number; returned_ok: number; returned_damaged: number; lost: number; consumed: number }[])
    m.set(r.item_id, { received: Number(r.received), returnedOk: Number(r.returned_ok), returnedDamaged: Number(r.returned_damaged), lost: Number(r.lost), consumed: Number(r.consumed) });
  return m;
}
