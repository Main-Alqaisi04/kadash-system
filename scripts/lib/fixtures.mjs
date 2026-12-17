// Synthetic fixtures for layout sweeps: invented items named "فحص …" (long names, both classes) with stock in the
// main warehouse. restore-defaults deletes items "فحص%"; reset-custody empties the ledger. Never real company names.
import { createClient } from "@supabase/supabase-js";

export function serviceClient() {
  process.loadEnvFile(".env.local");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

const NAMES = [
  "فحص آلة حاسبة", "فحص باب حديد عرض 1 متر ارتفاع 2.10 متر مؤقت للشقة رئيسي طويل جداً", "فحص أسافين حديد لزوايا الاعمدة", "فحص جهاز تخزين كاميرات 8 مخارج مع ملحقاته",
  "فحص زجاج كوري", "فحص بريبش غاز", "فحص كابل نحاس 3×2.5 ملم", "فحص مفك كهربائي بطارية", "فحص دهان أبيض داخلي 18 لتر", "فحص سيراميك أرضيات 60×60",
];

/** creates (or reuses) the fixture items; returns their ids */
export async function makeItems(sb, count = NAMES.length) {
  const { data: unit } = await sb.from("units").select("id").limit(1).single();
  const rows = NAMES.slice(0, count).map((name, i) => ({ name, unit_id: unit.id, item_class: i % 2 ? "consumable" : "tool", source: "manual" }));
  const { data, error } = await sb.from("items").upsert(rows, { onConflict: "normalized_name", ignoreDuplicates: true }).select("id, name");
  if (error) throw error;
  return data;
}
