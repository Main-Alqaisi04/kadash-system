import { createElement } from "react";
import { connection, NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import * as XLSX from "xlsx";
import { getCurrentUser } from "@/lib/auth";
import { cardsFor } from "@/lib/dashboard/cards";
import { DASHBOARD_LOADERS } from "@/lib/data/dashboard";
import { getKpis } from "@/lib/data/kpis";
import { formatDate } from "@/lib/format";
import { DashboardSummary } from "@/lib/pdf/dashboard-summary";
import { createClient } from "@/lib/supabase/server";

/** GET /api/dashboard/export?format=pdf|xlsx: the dashboard numbers as the signed-in user sees them (RLS applies). */
export async function GET(req: NextRequest) {
  await connection();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "انتهت الجلسة" }, { status: 401 });
  if (!user.isAdmin && !user.access.has("admin.dashboard")) return NextResponse.json({ error: "لا تملك صلاحية" }, { status: 403 });

  const k = await getKpis();
  const rows: { section: string; label: string; value: string }[] = [
    { section: "الأرقام العلوية", label: "الطلبات المعلقة", value: String(k.pending) },
    { section: "الأرقام العلوية", label: "الحالات الحرجة / تجاوز الاستهلاك", value: String(k.critical) },
    { section: "الأرقام العلوية", label: "مهام الصيانة الجارية", value: String(k.maintenance) },
    { section: "الأرقام العلوية", label: "طلبات بانتظار الاعتماد", value: String(k.approvals) },
    { section: "الأرقام العلوية", label: "تقييمات الزبائن (راضٍ)", value: k.satisfiedPct == null ? "—" : `${k.satisfiedPct}%` },
  ];
  for (const card of cardsFor(user)) {
    const loader = DASHBOARD_LOADERS[card.key];
    if (!loader) continue;
    const data = await loader(user).catch(() => null);
    for (const m of data?.metrics ?? []) rows.push({ section: user.labels[`card.${card.key}`]?.trim() || card.title, label: m.label, value: String(m.value) });
  }

  const date = formatDate(new Date());
  if (req.nextUrl.searchParams.get("format") === "xlsx") {
    const ws = XLSX.utils.aoa_to_sheet([["القسم", "البيان", "القيمة"], ...rows.map((r) => [r.section, r.label, r.value])]);
    ws["!cols"] = [{ wch: 26 }, { wch: 34 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, "اللوحة");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return new NextResponse(new Uint8Array(buf), {
      headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename=dashboard.xlsx", "Cache-Control": "private, no-store" },
    });
  }
  const supabase = await createClient();
  const { data: setting } = await supabase.from("settings").select("value").eq("key", "company").maybeSingle();
  const company = ((setting?.value ?? {}) as { name_ar?: string }).name_ar ?? "";
  const doc = createElement(DashboardSummary, { data: { company, title: "ملخص اللوحة", date, rows } }) as unknown as React.ReactElement<DocumentProps>;
  const pdf = await renderToBuffer(doc);
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline; filename=dashboard.pdf", "Cache-Control": "private, no-store" } });
}
