import "server-only";
import { cache } from "react";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type MyWarehouse = { id: string; name: string; kind: "main" | "project"; projectName: string | null; holderId: string | null };

/** Warehouses I may work on (admin: all; keeper: his own, and those of the keepers who report to him). */
export const getMyWarehouses = cache(async (): Promise<MyWarehouse[]> => {
  const supabase = await createClient();
  const [{ data: ids }, { data: ws }, { data: hs }] = await Promise.all([
    supabase.rpc("my_warehouse_ids"),
    supabase.from("warehouses").select("id, name, kind, projects(name)").eq("active", true).order("kind").order("name"),
    supabase.from("holders").select("id, warehouse_id").eq("kind", "warehouse"),
  ]);
  const mine = new Set((ids ?? []) as unknown as string[]);
  return ((ws ?? []) as unknown as { id: string; name: string; kind: string; projects: { name: string } | null }[])
    .filter((w) => mine.has(w.id))
    .map((w) => ({
      id: w.id,
      name: w.name,
      kind: w.kind === "main" ? "main" : "project",
      projectName: w.projects?.name ?? null,
      holderId: (hs ?? []).find((h) => h.warehouse_id === w.id)?.id ?? null,
    }));
});

/** The warehouse a keeper screen works on: ?w= (when allowed), else the last one he used, else the first. */
export async function resolveWarehouse(w?: string | string[]): Promise<{ all: MyWarehouse[]; current: MyWarehouse | null }> {
  const all = await getMyWarehouses();
  const asked = typeof w === "string" ? w : undefined;
  let current = all.find((x) => x.id === asked) ?? null;
  if (!current) {
    const me = await getCurrentUser();
    if (me) {
      const supabase = await createClient();
      const { data } = await supabase.from("user_prefs").select("last_choice").eq("user_id", me.id).maybeSingle();
      const last = (data?.last_choice as { warehouse?: string } | null)?.warehouse;
      current = all.find((x) => x.id === last) ?? null;
    }
  }
  return { all, current: current ?? all[0] ?? null };
}
