import { createElement } from "react";
import { connection, NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getCurrentUser } from "@/lib/auth";
import { SECTIONS, SECTION_KEYS, SECTION_SCREEN } from "@/lib/export-data";
import { formatDate } from "@/lib/format";
import { TablePdf } from "@/lib/pdf/table";
import { createClient } from "@/lib/supabase/server";
import { buildXlsx, XLSX_MIME } from "@/lib/xlsx-write";

/**
 * GET /api/export?section=<key>&format=xlsx|pdf (+ the page's own filters). section=all (xlsx, admin) = one sheet per section.
 * Runs as the signed-in user, so row-level security decides what is in the file.
 */
export async function GET(req: NextRequest) {
  await connection();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "انتهت الجلسة" }, { status: 401 });
  const p = req.nextUrl.searchParams;
  const section = p.get("section") ?? "";
  const format = p.get("format") === "pdf" ? "pdf" : "xlsx";
  const stamp = new Date().toISOString().slice(0, 10);
  const headers = (name: string, mime: string) => ({ "Content-Type": mime, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" });

  if (section === "all") {
    if (!user.isAdmin) return NextResponse.json({ error: "للأدمن فقط" }, { status: 403 });
    const tables = await Promise.all(SECTION_KEYS.map((k) => SECTIONS[k].load(p, user).catch(() => ({ title: SECTIONS[k].title, head: ["تعذّر تحميل هذا القسم"], rows: [] }))));
    const buf = await buildXlsx(tables.filter((t) => !!t).map((t) => ({ name: t!.title, rows: [t!.head, ...t!.rows] })));
    return new NextResponse(new Uint8Array(buf), { headers: headers(`all-${stamp}.xlsx`, XLSX_MIME) });
  }
  const def = Object.hasOwn(SECTIONS, section) ? SECTIONS[section] : undefined;
  if (!def) return NextResponse.json({ error: "قسم غير معروف" }, { status: 400 });
  if (!user.isAdmin && !user.access.has(SECTION_SCREEN[section])) return NextResponse.json({ error: "لا تملك صلاحية" }, { status: 403 });
  const t = await def.load(p, user);
  if (format === "xlsx") return new NextResponse(new Uint8Array(await buildXlsx([{ name: t.title, rows: [t.head, ...t.rows] }])), { headers: headers(`${section}-${stamp}.xlsx`, XLSX_MIME) });
  const supabase = await createClient();
  const { data: setting } = await supabase.from("settings").select("value").eq("key", "company").maybeSingle();
  const company = ((setting?.value ?? {}) as { name_ar?: string }).name_ar ?? "";
  const doc = createElement(TablePdf, { company, title: t.title, date: formatDate(new Date()), head: t.head, rows: t.rows.slice(0, 1000) }) as unknown as React.ReactElement<DocumentProps>;
  return new NextResponse(new Uint8Array(await renderToBuffer(doc)), { headers: headers(`${section}-${stamp}.pdf`, "application/pdf") });
}
