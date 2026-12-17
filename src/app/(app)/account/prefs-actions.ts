"use server";

import { userAction, type ActionResult } from "@/lib/actions";

/** V3 R1-J: the font size (عادي / كبير / كبير جداً) is saved per user and follows him to every device. */
export async function saveFontSizeAction(size: "small" | "normal" | "large" | "xlarge"): Promise<ActionResult> {
  if (!["small", "normal", "large", "xlarge"].includes(size)) return { ok: false, error: "قيمة غير صالحة" };
  return userAction(() => true, async ({ supabase, user }) => {
    const { error } = await supabase.from("user_prefs").upsert({ user_id: user.id, font_size: size, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw error;
  });
}

/** High-contrast "sun mode" for outdoor use (per user, every device). */
export async function saveSunModeAction(on: boolean): Promise<ActionResult> {
  return userAction(() => true, async ({ supabase, user }) => {
    const { error } = await supabase.from("user_prefs").upsert({ user_id: user.id, sun_mode: !!on, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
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
