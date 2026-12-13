import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { describe } from "@/lib/audit-format";
import type { Tone } from "@/lib/dashboard/cards";
import { createClient } from "@/lib/supabase/server";
import { ITEM_CLASS_UI, ITEM_SOURCE_UI } from "@/lib/ui-labels";
import { getAudit, getNames, listUsers, statusOf } from "./admin";
import { listProjects } from "./projects";
import { COUNTABLE_UNITS, getHolders, getStock } from "./stock";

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

export type CardData = {
  metrics: { label: string; value: number | string; tone?: Tone }[];
  items: { id: string; text: string; at?: string; tone?: Tone }[];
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
    const holderCount = new Map<string, number>();
    for (const h of holders.values()) if (h.projectId) holderCount.set(h.projectId, (holderCount.get(h.projectId) ?? 0) + 1);
    return {
      metrics: [
        { label: "مشاريع نشطة", value: active.length, tone: "info" },
        { label: "مباني", value: projects.reduce((n, p) => n + p.buildingCount, 0) },
        { label: "شقق", value: projects.reduce((n, p) => n + p.apartmentCount, 0) },
        { label: "شقق بتجاوز · المرحلة 5", value: "—" },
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
    const [{ data: all }, { data: latest }] = await Promise.all([
      supabase.from("items").select("item_class").eq("active", true),
      supabase.from("items").select("id, name, item_class, source, created_at").order("created_at", { ascending: false }).limit(5),
    ]);
    const count = (c: string) => (all ?? []).filter((i) => i.item_class === c).length;
    return {
      metrics: [
        { label: "عدد المواد", value: (all ?? []).length },
        { label: "مستهلكة", value: count("consumable"), tone: "info" },
        { label: "أصول", value: count("asset") },
        { label: "عدة", value: count("tool"), tone: "warning" },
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
};
