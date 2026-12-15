"use server";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** R1-E.28: remember the last chosen project / warehouse / person of this user (only his own row). */
export async function rememberChoiceAction(key: "project" | "warehouse" | "person", value: string): Promise<void> {
  if (!["project", "warehouse", "person"].includes(key) || !/^[0-9a-f-]{36}$/i.test(value)) return;
  await requireUser();
  const supabase = await createClient();
  // merged on the server in one statement, so two quick picks never overwrite each other
  await supabase.rpc("remember_choice", { p_key: key, p_value: value });
}
