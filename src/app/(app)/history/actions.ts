"use server";

import { check, userAction, type ActionResult } from "@/lib/actions";

/** Admin only (the database checks it too). Rows are never deleted: the flag only moves them to the archive view. */
export async function archiveHistoryAction(kind: string, id: string, on: boolean): Promise<ActionResult> {
  return userAction(() => false, async ({ supabase }) => {
    check(await supabase.rpc("archive_history", { p_kind: kind, p_id: id, p_on: on }));
  });
}
