import "server-only";
import { createClient } from "@/lib/supabase/server";
import { INCIDENT_KIND_UI, TRANSFER_TYPE_UI, type IncidentKind } from "@/lib/ui-labels";

export type HistoryKind = "transfer" | "incident" | "request" | "ticket";
export const HISTORY_KIND_LABEL: Record<HistoryKind, string> = { transfer: "عملية عهدة", incident: "بلاغ", request: "طلب مواد", ticket: "تذكرة صيانة" };
export type HistoryFilters = { q?: string; kind?: string; from?: string; to?: string; archived?: boolean };
export type HistoryRow = {
  kind: HistoryKind; id: string; refNo: string; title: string; detail: string | null;
  closedAt: string | null; archivedAt: string | null; hidden: boolean; href: string;
};

const HREF: Record<HistoryKind, (id: string) => string> = {
  transfer: (id) => `/api/pdf/custody?transfer=${id}`,
  incident: (id) => `/reports/${id}`,
  request: (id) => `/requests/${id}`,
  ticket: (id) => `/maintenance/${id}`,
};
const subLabel = (kind: HistoryKind, sub: string | null) => {
  if (kind === "transfer") return TRANSFER_TYPE_UI[sub as keyof typeof TRANSFER_TYPE_UI] ?? "عملية";
  if (kind === "incident") return INCIDENT_KIND_UI[sub as IncidentKind]?.label ?? "بلاغ";
  if (kind === "request") return sub === "floor" ? "طلب مواد لطابق" : "طلب مواد لشقة";
  return sub ?? "صيانة";
};

/** Closed operations as the user sees them (RLS on the underlying tables). Admin-archived ones are a separate view. */
export async function getHistory(f: HistoryFilters, limit = 300): Promise<HistoryRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from("v_history")
    .select("kind, id, ref_no, sub_kind, detail, closed_at, archived_at, hidden")
    .eq("hidden", !!f.archived)
    .order("closed_at", { ascending: false })
    .limit(limit);
  if (f.kind && f.kind in HREF) q = q.eq("kind", f.kind);
  if (f.from) q = q.gte("closed_at", f.from);
  if (f.to) q = q.lte("closed_at", `${f.to}T23:59:59`);
  const term = f.q?.trim().replace(/[%,()]/g, " ");
  if (term) q = q.or(`ref_no.ilike.%${term}%,detail.ilike.%${term}%`);
  const { data } = await q;
  return (data ?? []).map((r) => {
    const kind = r.kind as HistoryKind;
    return {
      kind, id: r.id, refNo: r.ref_no, title: subLabel(kind, r.sub_kind), detail: r.detail,
      closedAt: r.closed_at, archivedAt: r.archived_at, hidden: r.hidden, href: HREF[kind](r.id),
    };
  });
}
