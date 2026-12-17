import "server-only";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { usernameToEmail } from "@/lib/auth";

/**
 * Usernames and passwords have no rules (Arabic, spaces, any length), but the auth service has: an email-shaped
 * identity and passwords of 8-72 bytes. So new accounts get a random internal email (users.auth_email), and a password
 * outside 8-72 bytes is stored as "x!" + its SHA-256 (same mapping at every place that sets or checks a password).
 * Legacy accounts keep username@ops.internal (auth_email empty) and their plain password (always 8+).
 */
export const authPassword = (pw: string) =>
  pw.length >= 8 && Buffer.byteLength(pw) <= 72 ? pw : "x!" + createHash("sha256").update(pw).digest("hex");

/** Salted scrypt hash, to check the password of a waiting registration (its auth account is banned, so the auth service cannot). */
export function hashSecret(pw: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(pw, salt, 32).toString("hex")}`;
}
export function verifySecret(pw: string, stored: string | null): boolean {
  const [salt, hash] = (stored ?? "").split(":");
  if (!salt || !hash) return false;
  const a = scryptSync(pw, Buffer.from(salt, "hex"), 32);
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export const newAuthEmail = () => `u${randomBytes(10).toString("hex")}@ops.internal`;

export const authEmailOf = (u: { username: string; auth_email: string | null }) => u.auth_email ?? usernameToEmail(u.username);
