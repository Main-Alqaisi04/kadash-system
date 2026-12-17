import "server-only";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanForms, type PortalForm } from "@/lib/portal-forms";

/** Shared server helpers of the public customer portal. The portal has no login: everything is validated here. */

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** The active link behind a /c/<token> URL, or null (unknown, revoked, replaced). */
export type FixedApartment = { projectId: string; projectName: string; number: string };
export type { PortalForm };
export type PortalLink = { id: string; forms: PortalForm[]; apartment?: FixedApartment };

/** An optional map link: http(s) only, kept as typed (opens in the maps app). Returns "" when empty, null when not a link. */
export function cleanLocation(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (!s) return "";
  return /^https?:\/\/\S{4,480}$/i.test(s) ? s : null;
}

export async function findLink(token: string): Promise<PortalLink | null> {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const db = createAdminClient();
  const { data } = await db.from("portal_links").select("id, forms").eq("token_hash", hashToken(token)).eq("active", true).maybeSingle();
  if (data) return { id: data.id, forms: cleanForms(data.forms) };
  // a permanent apartment QR: it works through whichever general link is active
  const { data: t } = await db.from("apartment_tokens").select("forms, apartments(number, floors(buildings(project_id, projects(name))))").eq("token", token).maybeSingle();
  const tForms = cleanForms((t as { forms?: string[] } | null)?.forms);
  const a = (t as unknown as { apartments: { number: string; floors: { buildings: { project_id: string; projects: { name: string } | null } | null } | null } | null } | null)?.apartments;
  const b = a?.floors?.buildings;
  if (!a || !b) return null;
  // the portal stays switchable: with no active general link the stickers stop working too
  const { data: act } = await db.from("portal_links").select("id").eq("active", true).maybeSingle();
  return act ? { id: act.id, forms: tForms, apartment: { projectId: b.project_id, projectName: b.projects?.name ?? "", number: a.number } } : null;
}

export async function companyName(): Promise<string> {
  const { data } = await createAdminClient().from("settings").select("value").eq("key", "company").maybeSingle();
  return ((data?.value as { name_ar?: string } | null)?.name_ar ?? "").trim();
}

export async function portalConfig() {
  const db = createAdminClient();
  const [{ data: projects }, { data: setting }, { data: criteria }] = await Promise.all([
    db.from("projects").select("id, name").eq("status", "active").order("name"), // new projects show up by themselves, closed ones are hidden
    db.from("settings").select("value").eq("key", "maintenance").maybeSingle(),
    db.from("feedback_criteria").select("id, kind, label, sort").eq("active", true).order("sort"),
  ]);
  const types = ((setting?.value as { problem_types?: string[] } | null)?.problem_types ?? []).filter(Boolean);
  return {
    projects: (projects ?? []) as { id: string; name: string }[],
    problemTypes: types.length ? types : ["كهرباء", "سباكة", "أخرى"],
    criteria: (criteria ?? []) as { id: string; kind: "apartment" | "maintenance"; label: string }[],
    turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || null,
  };
}

/** Hashed address + device cookie, used only for the daily limit. */
export async function clientHashes(): Promise<{ ip: string; device: string }> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  const salt = process.env.SUPABASE_SECRET_KEY ?? "portal";
  const hmac = (v: string) => createHmac("sha256", salt).update(v).digest("hex").slice(0, 40);
  const jar = await cookies();
  let dv = jar.get("ops_dv")?.value;
  if (!dv) {
    dv = randomUUID();
    jar.set("ops_dv", dv, { httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365, path: "/" });
  }
  return { ip: hmac(ip), device: hmac(dv) };
}

/** Honeypot + minimum fill time always; Cloudflare Turnstile as well when its keys exist in the environment. */
export async function passesBotCheck(form: FormData): Promise<boolean> {
  if (String(form.get("website") ?? "").trim() !== "") return false;
  const started = Number(form.get("started") ?? 0);
  if (!started || Date.now() - started < 2500) return false;
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  const token = String(form.get("cf-turnstile-response") ?? "");
  if (!token) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
    });
    return ((await res.json()) as { success?: boolean }).success === true;
  } catch {
    return false;
  }
}

const MESSAGES: [string, string][] = [
  ["DAILY_LIMIT", "وصلت إلى الحد اليومي للإرسال. حاول غداً أو تواصل مع الشركة."],
  ["PHONE_REQUIRED", "اكتب رقم هاتف صحيح."],
  ["FIELDS_REQUIRED", "أكمل الحقول المطلوبة."],
  ["LINK_INVALID", "هذا الرابط غير صالح أو انتهت صلاحيته."],
  ["NOT_PENDING", "لم تكتمل الصيانة بعد، يمكنك التقييم بعد الإنجاز."],
  ["ALREADY_RATED", "تم تقييم هذا الطلب من قبل. شكراً لك."],
];
export const portalError = (e: unknown) => {
  const msg = (e as { message?: string })?.message ?? "";
  return MESSAGES.find(([k]) => msg.includes(k))?.[1] ?? "تعذّر الإرسال. أعد المحاولة بعد قليل.";
};
