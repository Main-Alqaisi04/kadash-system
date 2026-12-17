/** Readable temporary passwords (no 0/O, 1/l/I): e.g. "Kx7m-Pq4t-9Rd". Works in the browser and on the server. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

export function generatePassword(): string {
  const bytes = new Uint32Array(11);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8).join("")}`;
}

/** Normal users: any password. Admin accounts: at least 8 characters. */
export function passwordProblem(pw: string, admin = false): string | null {
  if (!pw) return "اكتب كلمة المرور";
  if (pw.length > 200) return "كلمة المرور طويلة جداً";
  if (admin && pw.length < 8) return "كلمة مرور الأدمن 8 أحرف على الأقل. اختر كلمة أطول.";
  return null;
}

/** No rules on the characters: Arabic, spaces and digits are fine. Only empty or very long is refused. */
export function usernameProblem(u: string): string | null {
  if (!u.trim()) return "اكتب اسم المستخدم";
  if (u.trim().length > 60) return "اسم المستخدم طويل جداً (60 حرفاً كحد أقصى)";
  return null;
}

export const normalizeUsername = (u: string) => u.trim().toLowerCase();
