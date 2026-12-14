import { createElement } from "react";
import { connection, NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getCurrentUser } from "@/lib/auth";
import { getHistory, HISTORY_KIND_LABEL } from "@/lib/data/history";
import { formatDate } from "@/lib/format";
import { HistoryList } from "@/lib/pdf/history-list";
import { createClient } from "@/lib/supabase/server";

/** GET /api/pdf/history?q&kind&from&to&archived. Runs as the signed-in user (RLS). */
export async function GET(req: NextRequest) {
  await connection();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "انتهت الجلسة" }, { status: 401 });
  if (!user.isAdmin && !user.access.has("admin.history")) return NextResponse.json({ error: "لا تملك صلاحية" }, { status: 403 });
  const p = req.nextUrl.searchParams;
  const rows = await getHistory({ q: p.get("q") ?? "", kind: p.get("kind") ?? "", from: p.get("from") ?? "", to: p.get("to") ?? "", archived: p.get("archived") === "1" }, 500);
  const supabase = await createClient();
  const { data: setting } = await supabase.from("settings").select("value").eq("key", "company").maybeSingle();
  const company = ((setting?.value ?? {}) as { name_ar?: string }).name_ar ?? "";
  const doc = createElement(HistoryList, {
    data: {
      company, title: "السجل (History)", date: formatDate(new Date()),
      rows: rows.map((r) => ({ kind: HISTORY_KIND_LABEL[r.kind], ref: r.refNo, title: r.title, closed: r.closedAt ? formatDate(r.closedAt) : "—", detail: r.detail ?? "" })),
    },
  }) as unknown as React.ReactElement<DocumentProps>;
  const pdf = await renderToBuffer(doc);
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline; filename=history.pdf", "Cache-Control": "private, no-store" } });
}
