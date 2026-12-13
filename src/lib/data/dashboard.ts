import "server-only";
import type { CurrentUser } from "@/lib/auth";
import { describe } from "@/lib/audit-format";
import type { Tone } from "@/lib/dashboard/cards";
import { getAudit, getNames, listUsers, statusOf } from "./admin";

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
};
