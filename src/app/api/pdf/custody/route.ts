import { createElement } from "react";
import { connection, NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getCurrentUser } from "@/lib/auth";
import { getHolders, getStock, type HolderInfo } from "@/lib/data/stock";
import { formatDate, formatNumber } from "@/lib/format";
import { CustodyReceiptDocument, type Receipt } from "@/lib/pdf/custody-receipt";
import { createClient } from "@/lib/supabase/server";
import { CONDITION_UI } from "@/lib/ui-labels";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * GET /api/pdf/custody?holder=<id> | ?project=<id> | ?import=<id>
 * Runs as the signed-in user: RLS (can_see_holder) decides which holders exist for him (decision 65).
 */
export async function GET(req: NextRequest) {
  await connection();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "انتهت الجلسة" }, { status: 401 });

  const sp = req.nextUrl.searchParams;
  const holderId = sp.get("holder");
  const projectId = sp.get("project");
  const importId = sp.get("import");
  const id = holderId ?? projectId ?? importId;
  if (!id || !UUID.test(id)) return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });

  const supabase = await createClient();
  const holders = await getHolders();
  let targets: HolderInfo[] = [];
  if (holderId) {
    const h = holders.get(holderId);
    if (h) targets = [h];
  } else if (projectId) {
    targets = [...holders.values()].filter((h) => h.projectId === projectId);
  } else if (importId) {
    if (!user.isAdmin) return NextResponse.json({ error: "للأدمن فقط" }, { status: 403 });
    const { data } = await supabase.from("transfers").select("to_holder").eq("opening_import_id", importId).eq("type", "opening");
    targets = (data ?? []).map((t) => holders.get(t.to_holder as string)).filter(Boolean) as HolderInfo[];
  }
  if (!targets.length) return NextResponse.json({ error: "لا توجد عهدة تملك صلاحية طباعتها" }, { status: 404 });

  const [stock, { data: setting }] = await Promise.all([
    getStock({ holderIds: targets.map((h) => h.id) }),
    supabase.from("settings").select("value").eq("key", "company").maybeSingle(),
  ]);
  const company = (setting?.value ?? {}) as { name_ar?: string; name_en?: string };

  const order = (h: HolderInfo) => `${h.projectName ?? "~"}|${h.kind === "warehouse" ? "z" : h.roleName}|${h.name}`;
  const receipts: Receipt[] = targets
    .sort((a, b) => order(a).localeCompare(order(b), "ar", { numeric: true }))
    .map((h) => ({
      holderName: h.name,
      roleName: h.roleName,
      projectName: h.projectName,
      lines: stock
        .filter((s) => s.holderId === h.id && s.qty > 0)
        .map((s) => ({ name: s.itemName, qty: formatNumber(s.qty), unit: s.unitName, condition: CONDITION_UI[s.condition].label })),
    }))
    .filter((r) => r.lines.length > 0);
  if (!receipts.length) return NextResponse.json({ error: "لا توجد عهدة للطباعة" }, { status: 404 });

  const doc = createElement(CustodyReceiptDocument, {
    receipts,
    company: { ar: company.name_ar ?? "", en: company.name_en ?? "" },
    date: formatDate(new Date()),
  }) as unknown as React.ReactElement<DocumentProps>;
  const pdf = await renderToBuffer(doc);

  const name = receipts.length === 1 ? `custody-${receipts[0].projectName ?? "receipt"}` : "custody-receipts";
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(name)}.pdf`,
      "Cache-Control": "private, no-store",
    },
  });
}
