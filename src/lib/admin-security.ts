import "server-only";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mailConfigured, sendMail } from "@/lib/mail";

const COOKIE = "ops_dev";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const codeHash = (userId: string, code: string) => sha(`${userId}:${code}`);

export type AdminSecurity = { email_code: boolean; tested_at: string | null };

export async function getAdminSecurity(admin: SupabaseClient): Promise<AdminSecurity> {
  const { data } = await admin.from("settings").select("value").eq("key", "admin_security").maybeSingle();
  const v = (data?.value ?? {}) as Partial<AdminSecurity>;
  return { email_code: v.email_code === true, tested_at: v.tested_at ?? null };
}

/** Does this person have to prove a new device by email (admin account + switch on + mail set up)? `email` is where the code goes; null = none saved (the login is then refused, never waved through). */
export async function codeTarget(admin: SupabaseClient, userId: string): Promise<{ email: string | null } | null> {
  if (!mailConfigured()) return null;
  const [{ email_code }, { data: u }, { data: roles }] = await Promise.all([
    getAdminSecurity(admin),
    admin.from("users").select("contact_email").eq("id", userId).single(),
    admin.from("user_roles").select("roles!inner(kind)").eq("user_id", userId).eq("roles.kind", "admin").limit(1),
  ]);
  return email_code && (roles?.length ?? 0) > 0 ? { email: u?.contact_email ?? null } : null;
}

export async function deviceIsTrusted(admin: SupabaseClient, userId: string): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return false;
  const { data } = await admin.rpc("device_trusted", { p_user: userId, p_hash: sha(token) });
  return data === true;
}

export async function trustThisDevice(admin: SupabaseClient, userId: string, label: string) {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value ?? randomBytes(32).toString("hex");
  await admin.rpc("device_trust", { p_user: userId, p_hash: sha(token), p_label: label });
  jar.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

/** Creates and emails a 6-digit code (valid 10 minutes, 5 tries, 5 codes an hour). */
export async function sendLoginCode(admin: SupabaseClient, userId: string, to: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { data: stored } = await admin.rpc("login_code_store", { p_user: userId, p_hash: codeHash(userId, code) });
  if (stored !== true) return { ok: false, error: "طلبت رموزاً كثيرة. حاول بعد ساعة." };
  const sent = await sendMail(to, "رمز الدخول", `رمز الدخول: ${code}\nصالح 10 دقائق. إن لم تكن أنت من يحاول الدخول فتجاهل هذه الرسالة وغيّر كلمة مرورك.`);
  return sent.ok ? { ok: true } : { ok: false, error: `تعذّر إرسال الرمز. ${sent.error}` };
}

export async function codeIsRight(admin: SupabaseClient, userId: string, code: string): Promise<boolean> {
  const { data } = await admin.rpc("login_code_check", { p_user: userId, p_hash: codeHash(userId, code.trim()) });
  return data === true;
}

export const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, "$1•••$2");
