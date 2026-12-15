import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/common/states";
import { WhatsAppButton } from "@/components/common/whatsapp-button";
import { StatusBadge } from "@/components/common/status-badge";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { ColorBadge } from "@/components/requests/color-badge";
import { RequestActions, type RequestFlags } from "@/components/requests/request-actions";
import { buttonVariants } from "@/components/ui/button";
import { requireScreen } from "@/lib/auth";
import { getHolders } from "@/lib/data/stock";
import { getHolderStocks, getReceivers } from "@/lib/data/transfers";
import { getRequest, getRequestNumbers } from "@/lib/data/waste";
import { formatDateTime, formatNumber } from "@/lib/format";
import { REQUEST_STATUS_UI } from "@/lib/ui-labels";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "تفاصيل الطلب" };

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-md border p-2 text-center">
      <div className={`text-lg font-bold ${tone ?? ""}`}>{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

export default async function Page({ params }: PageProps<"/requests/[id]">) {
  const user = await requireScreen("projects.requests", "warehouse.issue", "tasks.mine");
  const { id } = await params;
  const r = await getRequest(id);
  if (!r) notFound();
  const supabase = await createClient();
  const [{ data: task }, holders, live] = await Promise.all([
    supabase.from("tasks").select("id").eq("assignee_id", user.id).eq("type", "approval").eq("ref_id", id).eq("status", "open").maybeSingle(),
    getHolders(),
    r.status === "closed" ? Promise.resolve(new Map()) : getRequestNumbers(id),
  ]);
  const { data: apt } = r.scope === "project" ? { data: null } : await supabase.from("holders").select("id").eq("kind", r.scope).eq(r.scope === "apartment" ? "apartment_id" : "floor_id", (r.apartmentId ?? r.floorId)!).eq("project_id", r.projectId).maybeSingle();
  const aptHolder = apt?.id ? holders.get(apt.id as string) : undefined;
  const stocks = aptHolder ? await getHolderStocks([aptHolder]) : [];
  const flags: RequestFlags = {
    status: r.status,
    canDecide: user.isAdmin || !!task,
    canIssue: user.isAdmin || user.permissions.has("warehouse.edit"),
    canWork: user.isAdmin || r.requesterId === user.id || user.access.has("projects.requests"),
    warehouses: [...holders.values()].filter((h) => h.kind === "warehouse").map((h) => ({ id: h.id, label: h.name })),
    aptHolder: aptHolder?.id ?? null,
    returnOptions: (stocks[0]?.options ?? []).filter((o) => r.lines.some((l) => l.itemId === o.itemId)),
    receivers: aptHolder ? await getReceivers() : [],
  };
  const closed = r.status === "closed";
  return (
    <>
      <PageHeader title={`طلب ${r.docNo}`} description={r.label} actions={<div className="flex flex-wrap gap-2"><WhatsAppButton label="واتساب" text={`طلب مواد ${r.docNo}\n${r.label}\n` + r.lines.map((l) => `- ${l.itemName}: ${formatNumber(l.qty)} ${l.unitName}`).join("\n")} /><Link href="/requests" className={buttonVariants({ variant: "outline" })}>كل الطلبات</Link></div>} />
      <LiveRefresh tables={["material_requests", "transfers", "tasks"]} />
      <div className="mx-auto max-w-2xl space-y-4">
        <section className="rounded-lg border bg-card p-4">
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={REQUEST_STATUS_UI[r.status].tone}>{REQUEST_STATUS_UI[r.status].label}</StatusBadge>
            {r.color !== "none" && <ColorBadge color={r.color} />}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {r.requesterName ?? "—"} · {formatDateTime(r.createdAt)}
          </p>
          {r.note && <p className="mt-1">{r.note}</p>}
          {r.decisionNote && <p className="mt-1 text-danger">سبب القرار: {r.decisionNote}</p>}
        </section>

        <RequestActions id={r.id} flags={flags} />

        <section className="space-y-3">
          <h2 className="text-lg font-bold">{closed ? "تقرير الاستهلاك النهائي" : "المواد"}</h2>
          {r.lines.map((l) => {
            const n = live.get(l.itemId);
            const received = closed ? l.received : (n?.received ?? null);
            const retOk = closed ? l.returnedOk : (n?.returnedOk ?? null);
            const bad = closed ? l.returnedDamaged : (n?.returnedDamaged ?? null);
            const lost = closed ? l.lost : (n?.lost ?? null);
            const consumed = closed ? l.consumed : (n?.consumed ?? null);
            return (
              <article key={l.id} className="rounded-lg border bg-card p-4" data-item={l.itemName}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">{l.itemName}</h3>
                  <ColorBadge color={closed && l.finalColor ? l.finalColor : l.color} pct={closed ? l.finalPct : l.pct} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  المطلوب {formatNumber(l.qty)} {l.unitName}
                  {l.expected != null && ` · المتوقع ${formatNumber(l.expected)}`}
                </p>
                {received != null && (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <Stat label="المستلم" value={formatNumber(received)} />
                    <Stat label="المرتجع السليم" value={formatNumber(retOk ?? 0)} />
                    <Stat label="تالف (هدر)" value={formatNumber(bad ?? 0)} tone={(bad ?? 0) > 0 ? "text-danger" : ""} />
                    <Stat label="مفقود" value={formatNumber(lost ?? 0)} tone={(lost ?? 0) > 0 ? "text-danger" : ""} />
                    <Stat label={closed ? "الاستهلاك" : "الاستهلاك حتى الآن"} value={formatNumber(consumed ?? 0)} tone="text-primary" />
                  </div>
                )}
                {l.outlier && <p className="mt-3 rounded-md bg-warning/15 p-2 text-sm font-medium">أعلى بوضوح من الشقق المتطابقة (المتوسط + انحرافين).</p>}
              </article>
            );
          })}
          {closed && <p className="text-sm text-muted-foreground">الاستهلاك = المستلم − المرتجع السليم. التالف والمفقود يُعرضان منفصلين ولا يُدمجان.</p>}
        </section>
      </div>
    </>
  );
}
