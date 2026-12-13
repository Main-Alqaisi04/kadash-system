/** Readable temporary passwords (no 0/O, 1/l/I): e.g. "Kx7m-Pq4t-9Rd". Works in the browser and on the server. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

export function generatePassword(): string {
  const bytes = new Uint32Array(11);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8).join("")}`;
}

export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "كلمة المرور 8 أحرف على الأقل";
  if (pw.length > 72) return "كلمة المرور طويلة جداً";
  return null;
}

export const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;
export function usernameProblem(u: string): string | null {
  if (!u) return "اكتب اسم المستخدم";
  if (!USERNAME_RE.test(u)) return "اسم المستخدم من 3 إلى 30 حرفاً: أحرف إنجليزية صغيرة وأرقام و . _ - فقط";
  return null;
}
