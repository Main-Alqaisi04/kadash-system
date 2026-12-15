import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";

export const DEFAULT_NAME = "منظومة العمليات";
export type Branding = { name: string; logoUrl: string | null; logoPath: string };

/** V3 R1-K: the system name and logo the admin set in الإعدادات ← الهوية (public bucket "branding"). Safe before login. */
export async function getBranding(): Promise<Branding> {
  "use cache";
  cacheLife("minutes");
  cacheTag("branding");
  try {
    const { data } = await createAdminClient().from("settings").select("value").eq("key", "branding").maybeSingle();
    const v = (data?.value ?? {}) as { name?: string; logo_path?: string; v?: number };
    const path = (v.logo_path ?? "").trim();
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    return { name: (v.name ?? "").trim() || DEFAULT_NAME, logoPath: path, logoUrl: path && base ? `${base}/storage/v1/object/public/branding/${path}` : null };
  } catch {
    return { name: DEFAULT_NAME, logoUrl: null, logoPath: "" };
  }
}

/** The logo for PDFs: react-pdf embeds PNG and JPG only. */
export async function pdfLogo(): Promise<string | null> {
  const b = await getBranding();
  return b.logoUrl && /\.(png|jpe?g)$/i.test(b.logoPath) ? b.logoUrl : null;
}
