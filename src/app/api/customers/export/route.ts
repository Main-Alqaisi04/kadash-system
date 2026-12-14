import { connection, NextResponse, type NextRequest } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const FACE = ["", "سيئ", "مقبول", "ممتاز"];
const fmt = (d: string | null) => (d ? new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(new Date(d)) : "");

/**
 * GET /api/customers/export?kind=apartment|maintenance&from=YYYY-MM-DD&to=YYYY-MM-DD&project=<id>
 * One row per rating (never duplicated), one column per question, always the complete file for the filter.
 * RLS applies: the user only exports what he may see (customers.export or admin).
 */
export async function GET(req: NextRequest) {
  await connection();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "انتهت الجلسة" }, { status: 401 });
  if (!user.isAdmin && !user.permissions.has("customers.export")) return NextResponse.json({ error: "لا تملك صلاحية التصدير" }, { status: 403 });
  const p = req.nextUrl.searchParams;
  const kind = p.get("kind") === "maintenance" ? "maintenance" : "apartment";
  const supabase = await createClient();

  let q = supabase
    .from("customer_feedback")
    .select("id, name, phone, apartment_no_text, address_text, satisfied, answers, notes, created_at, projects(name), maintenance_tickets(ticket_no, completed_at, users:assigned_to(full_name))")
    .eq("kind", kind)
    .order("created_at", { ascending: true });
  if (p.get("project")) q = q.eq("project_id", p.get("project")!);
  if (/^\d{4}-\d{2}-\d{2}$/.test(p.get("from") ?? "")) q = q.gte("created_at", `${p.get("from")}T00:00:00+03:00`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(p.get("to") ?? "")) q = q.lte("created_at", `${p.get("to")}T23:59:59.999+03:00`);
  const [{ data, error }, { data: crit }] = await Promise.all([q.limit(20000), supabase.from("feedback_criteria").select("label, sort").eq("kind", kind).order("sort")]);
  if (error) return NextResponse.json({ error: "تعذر التصدير" }, { status: 500 });

  type Row = {
    id: string; name: string | null; phone: string | null; apartment_no_text: string | null; address_text: string | null; satisfied: boolean;
    answers: { label: string; score: number }[] | null; notes: string | null; created_at: string; projects: { name: string } | null;
    maintenance_tickets: { ticket_no: string; completed_at: string | null; users: { full_name: string } | null } | null;
  };
  const rows = (data ?? []) as unknown as Row[];
  // question columns: the defined criteria in order, plus any label that only appears in old answers
  const labels = (crit ?? []).map((c) => c.label as string);
  for (const r of rows) for (const a of r.answers ?? []) if (!labels.includes(a.label)) labels.push(a.label);

  const head = kind === "maintenance"
    ? ["التاريخ", "رقم التذكرة", "اسم الزبون", "الهاتف", "المشروع", "رقم الشقة", "العنوان", "اسم الفني", "تاريخ الإنجاز", "راضٍ / غير راضٍ", ...labels, "الملاحظات"]
    : ["التاريخ", "اسم الزبون", "الهاتف", "المشروع", "رقم الشقة", "العنوان", "راضٍ / غير راضٍ", ...labels, "الملاحظات"];
  const body = rows.map((r) => {
    const ans = labels.map((l) => {
      const a = (r.answers ?? []).find((x) => x.label === l);
      return a ? (FACE[a.score] ?? String(a.score)) : "";
    });
    const common = [r.name ?? "", r.phone ?? "", r.projects?.name ?? "", r.apartment_no_text ?? "", r.address_text ?? ""];
    const verdict = r.satisfied ? "راضٍ" : "غير راضٍ";
    return kind === "maintenance"
      ? [fmt(r.created_at), r.maintenance_tickets?.ticket_no ?? "", ...common, r.maintenance_tickets?.users?.full_name ?? "", fmt(r.maintenance_tickets?.completed_at ?? null), verdict, ...ans, r.notes ?? ""]
      : [fmt(r.created_at), ...common, verdict, ...ans, r.notes ?? ""];
  });
  const ws = XLSX.utils.aoa_to_sheet([head, ...body]);
  ws["!cols"] = head.map((h) => ({ wch: Math.max(12, String(h).length + 4) }));
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, kind === "maintenance" ? "تقييمات الصيانة" : "تقييمات الشقق");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx", compression: true }) as Buffer;
  const name = kind === "maintenance" ? "maintenance-ratings.xlsx" : "apartment-ratings.xlsx";
  return new NextResponse(new Uint8Array(buf), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" },
  });
}
