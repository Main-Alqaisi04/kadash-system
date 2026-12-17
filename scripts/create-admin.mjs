// Creates (or resets) the FIRST real admin of a new project. Everything comes from the shell environment, nothing is printed back:
//   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY            (the new project)
//   ADMIN_USERNAME, ADMIN_PASSWORD (8+ characters), ADMIN_NAME
// Usage (PowerShell): $env:ADMIN_USERNAME="..."; $env:ADMIN_PASSWORD="..."; $env:ADMIN_NAME="..."; npm run create-admin
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: secret, ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
const die = (m) => { console.error(`✗ ${m}`); process.exit(1); };
if (!url || !secret) die("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in the shell.");
if (!ADMIN_USERNAME?.trim() || !ADMIN_NAME?.trim()) die("Set ADMIN_USERNAME and ADMIN_NAME.");
if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 8) die("ADMIN_PASSWORD must be at least 8 characters.");

const sb = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const username = ADMIN_USERNAME.trim().toLowerCase();
// same mapping as src/lib/identity.ts: plain when 8-72 bytes, else a SHA-256 form
const pw = Buffer.byteLength(ADMIN_PASSWORD) <= 72 ? ADMIN_PASSWORD : "x!" + createHash("sha256").update(ADMIN_PASSWORD).digest("hex");

const { data: role } = await sb.from("roles").select("id").eq("key", "admin").single();
if (!role) die("The admin role is missing: apply the migrations first (npm run db:apply).");
const { data: existing } = await sb.from("users").select("id, auth_email").eq("username", username).maybeSingle();
let id = existing?.id;
if (id) {
  const { error } = await sb.auth.admin.updateUserById(id, { password: pw, ban_duration: "none" });
  if (error) die(`reset password: ${error.message}`);
} else {
  const email = `u${randomBytes(10).toString("hex")}@ops.internal`;
  const { data, error } = await sb.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (error) die(`create auth user: ${error.message}`);
  id = data.user.id;
  const ins = await sb.from("users").insert({ id, username, full_name: ADMIN_NAME.trim(), role_id: role.id, auth_email: email, is_active: true, status: "active" });
  if (ins.error) { await sb.auth.admin.deleteUser(id); die(`create profile: ${ins.error.message}`); }
}
await sb.from("user_roles").upsert({ user_id: id, role_id: role.id }, { onConflict: "user_id,role_id" });
console.log(existing ? "✓ Admin password reset." : "✓ Admin created.", "Sign in with the username you set.");
