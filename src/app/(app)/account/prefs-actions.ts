"use server";

import { userAction, type ActionResult } from "@/lib/actions";

/** حسابي → عرض الهاتف / عرض سطح المكتب (saved per user, follows him to every device). */
export async function saveViewModeAction(mode: "mobile" | "desktop"): Promise<ActionResult> {
  if (mode !== "mobile" && mode !== "desktop") return { ok: false, error: "قيمة غير صالحة" };
  return userAction(() => true, async ({ supabase, user }) => {
    const { error } = await supabase.from("user_prefs").upsert({ user_id: user.id, view_mode: mode, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
  });
}

/** V3 R1-J: the font size (عادي / كبير / كبير جداً) is saved per user and follows him to every device. */
export async function saveFontSizeAction(size: "normal" | "large" | "xlarge"): Promise<ActionResult> {
  if (!["normal", "large", "xlarge"].includes(size)) return { ok: false, error: "قيمة غير صالحة" };
  return userAction(() => true, async ({ supabase, user }) => {
    const { error } = await supabase.from("user_prefs").upsert({ user_id: user.id, font_size: size, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
  });
}

/** Mute / unmute the notification sound (per user, every device). */
export async function saveSoundMutedAction(muted: boolean): Promise<ActionResult> {
  return userAction(() => true, async ({ supabase, user }) => {
    const { error } = await supabase.from("user_prefs").upsert({ user_id: user.id, sound_muted: !!muted, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
  });
}
