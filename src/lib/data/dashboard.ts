import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { describe } from "@/lib/audit-format";
import { ammanDay } from "@/lib/format";
import type { Tone } from "@/lib/dashboard/cards";
import { createClient } from "@/lib/supabase/server";
import { ITEM_CLASS_UI, ITEM_SOURCE_UI } from "@/lib/ui-labels";
import { getAudit, getNames, listUsers, statusOf } from "./admin";
import { listProjects } from "./projects";
import { COUNTABLE_UNITS, getHolders, getStock } from "./stock";
import { getRecentTransfers } from "./transfers";
import { TRANSFER_TYPE_UI } from "@/lib/ui-labels";

/** Projects the user works on (admins: all). Project rows are reference data, so scope them here. */
async function scopeProjects(user: CurrentUser) {
  const projects = await listProjects();
  if (user.isAdmin) return projects;
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_project_ids");
  const mine = new Set(((data ?? []) as unknown[]).map((r) => (typeof r === "string" ? r : (r as { my_project_ids: string }).my_project_ids)));
  return projects.filter((p) => mine.has(p.id));
}

const fmt = (n: number) => Math.round(n * 1000) / 1000;

type TransferLite = { id: string; type: string; status: string; sent_at: string | null; confirmed_at: string | null };

/** Transfers of the last week plus everything still pending, as the user sees them (RLS). */
async function recentTransfers(): Promise<TransferLite[]> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data } = await supabase
    .from("transfers")
    .select("id, type, status, sent_at, confirmed_at")
    .neq("type", "opening")
    .or(`status.eq.pending,sent_at.gte.${since}`);
  return (data ?? []) as TransferLite[];
}

const isToday = (iso: string | null) => !!iso && ammanDay(iso) === ammanDay();
const DONE = ["confirmed", "partial", "closed"];

export type CardData = {
  metrics: { label: string; value: number | string; tone?: Tone; href?: string }[];
  items: { id: string; text: string; at?: string; tone?: Tone; href?: string }[];
};

type Loader = (user: CurrentUser) => Promise<CardData>;

/**
 * Dashboard loaders by card key (decision 53). Each phase adds the loader for its card.
 * Loaders read through the user's session, so RLS limits a manager to his team.
 */
export const DASHBOARD_LOADERS: Record<string, Loader> = {
  async activity(user) {
    if (!user.isAdmin) return { metrics: [], items: [] };
    const users = await listUsers();
    const [rows, names] = await Promise.all([getAudit({ hideSystem: true, limit: 5 }), getNames(users)]);
    const count = (s: string) => users.filter((u) => statusOf(u) === s).length;
    return {
      metrics: [
        { label: "نشط", value: count("active"), tone: "success" },
        { label: "مقفل", value: count("locked"), tone: "warning" },
        { label: "موقوف", value: count("inactive"), tone: "danger" },
      ],
      items: rows.map((r) => ({
        id: r.id,
        text: `${r.actor_id ? (names.users[r.actor_id] ?? "مستخدم") : "النظام"}: ${describe(r, names)}`,
        at: r.created_at,
      })),
    };
  },
  async projects(user) {
    const [projects, holders] = await Promise.all([scopeProjects(user), getHolders()]);
    const active = projects.filter((p) => p.status === "active");
    const supabase = await createClient();
    const { data: redLines } = await supabase
      .from("material_request_lines")
      .select("material_requests!inner(apartment_id, status)")
      .or("color.eq.red,final_color.eq.red")
      .not("material_requests.apartment_id", "is", null)
      .not("material_requests.status", "in", "(rejected,cancelled)");
    const over = new Set((redLines ?? []).map((l) => (l as unknown as { material_requests: { apartment_id: string } }).material_requests.apartment_id)).size;
    const holderCount = new Map<string, number>();
    for (const h of holders.values()) if (h.projectId) holderCount.set(h.projectId, (holderCount.get(h.projectId) ?? 0) + 1);
    return {
      metrics: [
        { label: "مشاريع نشطة", value: active.length, tone: "info" },
        { label: "مباني", value: projects.reduce((n, p) => n + p.buildingCount, 0) },
        { label: "شقق", value: projects.reduce((n, p) => n + p.apartmentCount, 0) },
        { label: "شقق بتجاوز", value: over, tone: over > 0 ? ("danger" as const) : ("success" as const) },
      ],
      items: projects.slice(0, 5).map((p) => ({
        id: p.id,
        text: `${p.name} — ${p.apartmentCount} شقق · ${holderCount.get(p.id) ?? 0} حائزي عهدة`,
        tone: p.status === "active" ? ("success" as const) : ("neutral" as const),
      })),
    };
  },

  async items() {
    const supabase = await createClient();
    const [{ data: all }, { data: latest }, { count: waiting }] = await Promise.all([
      supabase.from("items").select("item_class").eq("active", true),
      supabase.from("items").select("id, name, item_class, source, created_at").order("created_at", { ascending: false }).limit(5),
      supabase.from("material_requests").select("id", { count: "exact", head: true }).eq("status", "pending_approval"),
    ]);
    const count = (c: string) => (all ?? []).filter((i) => i.item_class === c).length;
    return {
      metrics: [
        { label: "عدد المواد", value: (all ?? []).length },
        { label: "مواد", value: count("consumable"), tone: "info" },
        { label: "عدة", value: count("tool"), tone: "warning" },
        { label: "طلبات بانتظار الاعتماد", value: waiting ?? 0, tone: (waiting ?? 0) > 0 ? ("warning" as const) : ("neutral" as const) },
      ],
      items: (latest ?? []).map((i) => ({
        id: i.id,
        text: `${i.name} · ${ITEM_CLASS_UI[i.item_class as keyof typeof ITEM_CLASS_UI]?.label ?? ""} · ${ITEM_SOURCE_UI[i.source] ?? ""}`,
        at: i.created_at,
      })),
    };
  },

  async tools() {
    const [stock, holders] = await Promise.all([getStock(), getHolders()]);
    let handed = 0, warehouse = 0, bad = 0, meters = 0;
    const perHolder = new Map<string, number>();
    for (const s of stock) {
      if (s.itemClass === "consumable") continue;
      if (!COUNTABLE_UNITS.has(s.unitName)) {
        meters += s.qty;
        continue;
      }
      const h = holders.get(s.holderId);
      if (s.condition === "damaged" || s.condition === "lost") bad += s.qty;
      else if (h?.kind === "warehouse") warehouse += s.qty;
      else handed += s.qty;
      if (h && h.kind !== "warehouse") perHolder.set(h.id, (perHolder.get(h.id) ?? 0) + s.qty);
    }
    const top = [...perHolder].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return {
      metrics: [
        { label: "مسلَّمة", value: fmt(handed), tone: "info" },
        { label: "في المستودع", value: fmt(warehouse), tone: "success" },
        { label: "تالفة/مفقودة", value: fmt(bad), tone: "danger" },
      ],
      items: [
        ...top.map(([id, n]) => {
          const h = holders.get(id)!;
          return { id, text: `${h.name}${h.projectName ? ` · ${h.projectName}` : ""} — ${fmt(n)} قطعة` };
        }),
        ...(meters > 0 ? [{ id: "meters", text: `+ ${fmt(meters)} متر (لا تُجمع مع القطع)` }] : []),
      ],
    };
  },

  async reports() {
    const supabase = await createClient();
    const [{ data: rows }, { data: sla }] = await Promise.all([
      supabase.from("incidents").select("id, doc_no, kind, status, created_at, items(name)").neq("status", "closed").order("created_at", { ascending: false }),
      supabase.from("settings").select("value").eq("key", "sla").maybeSingle(),
    ]);
    const lateHours = Number((sla?.value as { incident?: { late?: number } } | null)?.incident?.late ?? 72);
    const open = (rows ?? []) as unknown as { id: string; doc_no: string; kind: string; created_at: string; items: { name: string } | null }[];
    const isLate = (iso: string) => Date.now() - new Date(iso).getTime() >= lateHours * 3_600_000;
    const { count: today } = await supabase.from("incidents").select("id", { count: "exact", head: true }).gte("created_at", new Date(`${ammanDay()}T00:00:00+03:00`).toISOString());
    const KIND: Record<string, string> = { damaged: "تلف", lost: "فقد", shortage: "نقص", rejected: "رفض" };
    return {
      metrics: [
        { label: "مفتوحة", value: open.length, tone: "warning" },
        { label: "متأخرة", value: open.filter((r) => isLate(r.created_at)).length, tone: "danger" },
        { label: "اليوم", value: today ?? 0, tone: "info" },
      ],
      items: open.slice(0, 5).map((r) => ({
        id: r.id,
        text: `${KIND[r.kind] ?? ""} · ${r.items?.name ?? "استلام"} · ${r.doc_no}`,
        at: r.created_at,
        tone: isLate(r.created_at) ? ("danger" as const) : ("warning" as const),
      })),
    };
  },

  async maintenance() {
    const supabase = await createClient();
    const { data } = await supabase
      .from("maintenance_tickets")
      .select("id, ticket_no, problem_type, status, due_at, created_at, apartment_no_text, projects(name)")
      .in("status", ["new", "assigned", "in_progress"])
      .order("created_at", { ascending: false });
    const rows = (data ?? []) as unknown as { id: string; ticket_no: string; problem_type: string; status: string; due_at: string | null; created_at: string; apartment_no_text: string | null; projects: { name: string } | null }[];
    const late = (r: (typeof rows)[number]) => !!r.due_at && new Date(r.due_at).getTime() < Date.now();
    return {
      metrics: [
        { label: "تذاكر جديدة", value: rows.filter((r) => isToday(r.created_at)).length, tone: "info" },
        { label: "غير مسندة", value: rows.filter((r) => r.status === "new").length, tone: "warning" },
        { label: "قيد التنفيذ", value: rows.filter((r) => r.status === "in_progress" || r.status === "assigned").length },
        { label: "متأخرة", value: rows.filter(late).length, tone: "danger" },
      ],
      items: rows.slice(0, 5).map((r) => ({
        id: r.id,
        text: `${r.ticket_no} · ${r.problem_type} · ${r.projects?.name ?? "—"}${r.apartment_no_text ? ` شقة ${r.apartment_no_text}` : ""}`,
        at: r.created_at,
        tone: late(r) ? ("danger" as const) : r.status === "new" ? ("info" as const) : ("warning" as const),
      })),
    };
  },

  async evaluations() {
    const supabase = await createClient();
    const { data } = await supabase
      .from("evaluation_cycles")
      .select("id, name, ends_on, status, created_at, evaluations(status, final_color)")
      .eq("status", "open")
      .is("hidden_at", null)
      .order("created_at", { ascending: false })
      .limit(5);
    const cycles = (data ?? []) as unknown as { id: string; name: string; ends_on: string; evaluations: { status: string; final_color: string | null }[] }[];
    const cur = cycles[0];
    const total = cur?.evaluations.length ?? 0;
    const done = cur?.evaluations.filter((e) => e.status === "done").length ?? 0;
    const today = new Date().toISOString().slice(0, 10);
    const late = cycles.filter((c) => c.ends_on < today).reduce((a, c) => a + c.evaluations.filter((e) => e.status !== "done").length, 0);
    return {
      metrics: [
        { label: "دورات مفتوحة", value: cycles.length, tone: "info", href: "/evaluations/tracking" },
        { label: "نسبة الإنجاز", value: total ? `${Math.round((done / total) * 100)}٪` : "—", tone: "success" },
        { label: "متأخرون", value: late, tone: late ? "danger" : undefined },
      ],
      items: cycles.slice(0, 5).map((c) => ({
        id: c.id,
        text: `${c.name} · ${c.evaluations.filter((e) => e.status === "done").length} من ${c.evaluations.length}`,
        tone: c.ends_on < today ? ("danger" as const) : ("info" as const),
      })),
    };
  },

  async customers() {
    const supabase = await createClient();
    const [{ data: fb }, { data: tk }] = await Promise.all([
      supabase.from("customer_feedback").select("id, kind, name, satisfied, is_read, match_status, created_at, projects(name)").is("hidden_at", null).order("created_at", { ascending: false }).limit(300),
      supabase.from("maintenance_tickets").select("id, match_status, status").eq("source", "portal").is("hidden_at", null).not("status", "in", "(closed)"),
    ]);
    const f = (fb ?? []) as unknown as { id: string; kind: string; name: string | null; satisfied: boolean; is_read: boolean; match_status: string; created_at: string; projects: { name: string } | null }[];
    const t = (tk ?? []) as { match_status: string; status: string }[];
    const unread = f.filter((r) => !r.is_read);
    return {
      metrics: [
        { label: "تقييمات جديدة", value: unread.length, tone: "info", href: "/customers/ratings?unread=1" },
        { label: "غير راضٍ", value: unread.filter((r) => !r.satisfied).length, tone: "danger", href: "/customers/ratings?unread=1&satisfied=no" },
        { label: "طلبات صيانة", value: t.filter((r) => r.status !== "done").length, tone: "warning", href: "/customers/requests" },
      ],
      items: f.slice(0, 5).map((r) => ({
        id: r.id,
        text: `${r.kind === "apartment" ? "تقييم شقة" : "تقييم صيانة"} · ${r.satisfied ? "راضٍ" : "غير راضٍ"} · ${r.name ?? ""}${r.projects ? ` · ${r.projects.name}` : ""}`,
        at: r.created_at,
        href: r.kind === "apartment" ? `/customers/ratings?id=${r.id}` : `/customers/maintenance-ratings?id=${r.id}`,
        tone: r.satisfied ? ("success" as const) : ("danger" as const),
      })),
    };
  },

  async transport() {
    const supabase = await createClient();
    const [rows, { data: sla }, latest] = await Promise.all([
      recentTransfers(),
      supabase.from("settings").select("value").eq("key", "sla").maybeSingle(),
      getRecentTransfers(["issue", "handover", "return"], ["pending"], 5),
    ]);
    const lateHours = Number((sla?.value as { handover?: { late?: number } } | null)?.handover?.late ?? 24);
    const moves = rows.filter((r) => ["issue", "handover", "return"].includes(r.type));
    const pending = moves.filter((r) => r.status === "pending");
    const late = pending.filter((r) => r.sent_at && Date.now() - new Date(r.sent_at).getTime() >= lateHours * 3_600_000);
    return {
      metrics: [
        { label: "استُلم", value: moves.filter((r) => r.type === "issue" && DONE.includes(r.status) && isToday(r.confirmed_at)).length, tone: "info" as const, href: "/transfers?view=received" },
        { label: "بالطريق", value: pending.length, tone: "warning" as const, href: "/transfers" },
        { label: "سُلّم اليوم", value: moves.filter((r) => r.type === "handover" && DONE.includes(r.status) && isToday(r.confirmed_at)).length, tone: "success" as const, href: "/transfers?view=handed" },
        { label: "متأخر", value: late.length, tone: "danger" as const, href: "/transfers?view=late" },
      ],
      items: latest.map((t) => ({
        id: t.id,
        text: `${t.docNo} · ${t.from ?? "—"} ← ${t.to ?? "—"} · بانتظار التأكيد`,
        href: `/transfers/${t.id}`,
        at: t.at ?? undefined,
        tone: "warning" as const,
      })),
    };
  },

  async warehouse() {
    const [rows, latest] = await Promise.all([recentTransfers(), getRecentTransfers(["receive_in", "issue", "return"], ["confirmed", "partial", "pending"], 5)]);
    const today = (type: string, ok: (s: string) => boolean) => rows.filter((r) => r.type === type && ok(r.status) && isToday(r.sent_at)).length;
    return {
      metrics: [
        { label: "استلام اليوم", value: today("receive_in", (s) => DONE.includes(s)), tone: "info" as const },
        { label: "تسليم اليوم", value: today("issue", (s) => !["cancelled", "rejected"].includes(s)), tone: "success" as const },
        { label: "فائض مُرجع", value: today("return", (s) => DONE.includes(s)) },
        { label: "بانتظار التأكيد", value: rows.filter((r) => r.status === "pending" && ["issue", "return"].includes(r.type)).length, tone: "warning" as const },
      ],
      items: latest.map((t) => ({
        id: t.id,
        text: `${t.docNo} · ${TRANSFER_TYPE_UI[t.type]} · ${t.lines.length} مادة${t.status === "pending" ? " · معلق" : ""}`,
        at: t.at ?? undefined,
        tone: t.status === "pending" ? ("warning" as const) : ("neutral" as const),
      })),
    };
  },

  async custody() {
    const supabase = await createClient();
    const [rows, { data: open }, holders, stock] = await Promise.all([
      recentTransfers(),
      supabase.from("tasks").select("id, title, created_at").eq("type", "return").eq("status", "open").order("created_at").limit(50),
      getHolders(),
      getStock(),
    ]);
    const apartmentHolders = new Set<string>();
    let lost = 0;
    for (const s of stock) {
      const h = holders.get(s.holderId);
      if (!h) continue;
      if (["apartment", "floor", "party"].includes(h.kind)) apartmentHolders.add(h.id);
      if (h.kind === "loss" && COUNTABLE_UNITS.has(s.unitName)) lost += s.qty;
    }
    return {
      metrics: [
        { label: "عهد مفتوحة", value: (open ?? []).length, tone: "warning" as const },
        { label: "عهدة الشقق", value: apartmentHolders.size },
        { label: "نقلات اليوم", value: rows.filter((r) => ["handover", "custody_move"].includes(r.type) && DONE.includes(r.status) && isToday(r.confirmed_at)).length, tone: "info" as const },
      ],
      items: [
        ...(lost > 0 ? [{ id: "loss", text: `فاقد قيد التحقيق: ${fmt(lost)} قطعة`, tone: "danger" as const }] : []),
        ...(open ?? []).slice(0, lost > 0 ? 4 : 5).map((t) => ({ id: t.id, text: t.title, at: t.created_at, tone: "warning" as const })),
      ],
    };
  },
};
