"use server";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** R1-E.28: remember the last chosen project / warehouse / person of this user (only his own row). */
export async function rememberChoiceAction(key: "project" | "warehouse" | "person", value: string): Promise<void> {
  if (!["project", "warehouse", "person"].includes(key) || !/^[0-9a-f-]{36}$/i.test(value)) return;
  const me = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from("user_prefs").select("last_choice").eq("user_id", me.id).maybeSingle();
  const next = { ...((data?.last_choice as Record<string, string> | null) ?? {}), [key]: value };
  await supabase.from("user_prefs").upsert({ user_id: me.id, last_choice: next, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
}
