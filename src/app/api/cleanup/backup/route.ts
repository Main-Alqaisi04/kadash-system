import { connection, NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { beforeOf } from "@/lib/cleanup";
import { createClient } from "@/lib/supabase/server";
import { buildXlsx, XLSX_MIME, type SheetData } from "@/lib/xlsx-write";

const DEMO_TABLES = ["transfers", "transfer_lines", "tasks", "material_requests", "incidents", "maintenance_tickets", "customer_feedback", "evaluation_cycles", "admin_messages", "users"];
const CATS = ["notifications", "audit", "shortages", "evaluations", "ratings", "maintenance"];
const cell = (v: unknown): string | number | null => (v === null || v === undefined ? null : typeof v === "number" ? v : typeof v === "object" ? JSON.stringify(v) : String(v));

/** GET /api/cleanup/backup?cat&days&project&cycle&hidden: the Excel backup of exactly what a cleanup will remove (admin only). cat=demo: the key tables. */
export async function GET(req: NextRequest) {
  await connection();
  const user = await getCurrentUser();
  if (!user?.isAdmin) return NextResponse.json({ error: "للأدمن فقط" }, { status: 403 });
  const p = req.nextUrl.searchParams;
  const cat = p.get("cat") ?? "";
  const supabase = await createClient();
  const sheets: SheetData[] = [];
  const toSheet = (name: string, data: Record<string, unknown>[]) => {
    const head = [...new Set(data.flatMap((r) => Object.keys(r)))];
    sheets.push({ name, rows: [head, ...data.map((r) => head.map((h) => cell(r[h])))] });
  };
  if (cat === "demo") {
    for (const t of DEMO_TABLES) {
      const { data } = await supabase.from(t).select("*").limit(5000);
      toSheet(t, (data ?? []) as Record<string, unknown>[]);
    }
  } else if (CATS.includes(cat)) {
    const uuid = (v: string | null) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
    const { data, error } = await supabase.rpc("cleanup_rows", { p_cat: cat, p_before: beforeOf(Math.max(0, Math.floor(Number(p.get("days")) || 0))), p_project: uuid(p.get("project")), p_cycle: uuid(p.get("cycle")), p_hidden: p.get("hidden") === "1" });
    if (error) return NextResponse.json({ error: "تعذّر تجهيز النسخة" }, { status: 500 });
    toSheet(cat, (data ?? []) as Record<string, unknown>[]);
  } else {
    return NextResponse.json({ error: "قسم غير معروف" }, { status: 400 });
  }
  const buf = await buildXlsx(sheets.length ? sheets : [{ name: "فارغ", rows: [["لا توجد بيانات"]] }]);
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": XLSX_MIME, "Content-Disposition": `attachment; filename="backup-${cat}-${new Date().toISOString().slice(0, 10)}.xlsx"`, "Cache-Control": "private, no-store" } });
}
