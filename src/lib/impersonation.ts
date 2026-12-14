import "server-only";
import { cookies } from "next/headers";

export const IMP_COOKIE = "ops_imp";
export type ImpCookie = { rt: string; adminId: string; adminName: string; targetId: string };

/** The admin behind an "الدخول كهذا المستخدم" session (display only; the database keeps the real record). */
export async function readImpersonation(): Promise<ImpCookie | null> {
  const raw = (await cookies()).get(IMP_COOKIE)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as ImpCookie;
    return v.rt && v.adminId && v.targetId ? v : null;
  } catch {
    return null;
  }
}
