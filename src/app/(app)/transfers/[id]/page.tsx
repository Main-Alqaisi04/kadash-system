import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer, Undo2 } from "lucide-react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { WhatsAppButton } from "@/components/common/whatsapp-button";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { buttonVariants } from "@/components/ui/button";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { getTransferDetail } from "@/lib/data/transfers";
import { formatDateTime, formatNumber } from "@/lib/format";
import { CONDITION_UI, REVERSED_UI, SHORTAGE_STATE_UI, TRANSFER_TYPE_UI, shortageState, transferStatus } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";
import { ReceiveFlow } from "./receive-flow";
import { SenderActions } from "./sender-actions";

export const metadata: Metadata = { title: "تفاصيل التسليم" };

async function InvoicePhotos({ id }: { id: string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("transfers").select("invoice_paths").eq("id", id).maybeSingle();
  const paths = ((data?.invoice_paths ?? []) as string[]).slice(0, 10);
  if (!paths.length) return null;
  const { data: signed } = await createAdminClient().storage.from("transfer-photos").createSignedUrls(paths, 3600);
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">صور الفاتورة</h2>
      <ul className="flex flex-wrap gap-2">
        {(signed ?? []).map((s, i) => s.signedUrl && (
          <li key={i}>
            <a href={s.signedUrl} target="_blank" rel="noopener" className="block size-24 overflow-hidden rounded-lg border">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.signedUrl} alt={`فاتورة ${i + 1}`} className="size-full object-cover" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Body({ id }: { id: string }) {
  await requireUser();
  const t = await getTransferDetail(id);
  if (!t) notFound();
  const st = transferStatus(t.status);
  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-44 md:pb-6">
      <LiveRefresh tables={["transfers"]} silent />
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge tone={st.tone} icon={st.icon} size="lg">{st.label}</StatusBadge>
          {t.reversedBy && <StatusBadge tone={REVERSED_UI.tone} icon={REVERSED_UI.icon}>{REVERSED_UI.label} ({t.reversedBy})</StatusBadge>}
          <span className="text-muted-foreground">{TRANSFER_TYPE_UI[t.type]} · {t.docNo}</span>
        </div>
        <p className="text-muted-foreground">{st.hint}</p>
        <div className="flex items-center gap-3 text-lg font-bold">
          <span className="min-w-0 flex-1 break-words">{t.from ?? "—"}</span>
          <ArrowLeft className="size-6 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1 break-words text-end">{t.to ?? "—"}</span>
        </div>
        <p className="text-sm text-muted-foreground">
          {t.sentAt ? formatDateTime(t.sentAt) : ""}{t.request ? ` · طلب ${t.request}` : ""}{t.reverses ? ` · عكس ${t.reverses}` : ""}
        </p>
        {(t.notes || t.reason) && <p className="rounded-md bg-muted p-3">{t.reason ?? t.notes}</p>}
      </section>

      {t.canRespond ? (
        <ReceiveFlow t={t} />
      ) : (
        <>
          <h2 className="text-lg font-bold">المواد</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {t.lines.map((l) => {
              const got = l.received ?? l.qty;
              const miss = l.qty - got;
              return (
                <li key={l.id} className="flex items-center justify-between gap-3 p-4">
                  <span>
                    <span className="block text-lg font-bold">{l.name}</span>
                    <span className="text-sm text-muted-foreground">{CONDITION_UI[l.conditionReceived ?? l.condition].label}</span>
                  </span>
                  <span className="shrink-0 text-end">
                    <span className="block text-lg font-bold tabular-nums">{formatNumber(got)} {l.unit}</span>
                    {t.status !== "pending" && miss > 0 && <StatusBadge tone="danger" icon={st.icon}>ناقص {formatNumber(miss)}</StatusBadge>}
                    {t.status === "pending" && <span className="text-sm text-muted-foreground">أُرسل</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <InvoicePhotos id={t.id} />

      {t.shortages.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold">النواقص</h2>
          <ul className="space-y-2">
            {t.shortages.map((s) => {
              const u = SHORTAGE_STATE_UI[shortageState(s.status, s.resolution)];
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3">
                  <span className="font-bold">{s.item} · {formatNumber(s.qty)}</span>
                  <StatusBadge tone={u.tone} icon={u.icon}>{u.label}{s.lossUser ? ` على ${s.lossUser}` : ""}</StatusBadge>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {(t.canCancel || t.canReverse) && <SenderActions id={t.id} docNo={t.docNo} canCancel={t.canCancel} canReverse={t.canReverse} />}

      {["confirmed", "partial", "closed"].includes(t.status) && (
        <div className="flex flex-wrap gap-2">
          <a href={`/api/pdf/custody?transfer=${t.id}`} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline" }))}>
            <Printer />
            الإيصال
          </a>
          <WhatsAppButton label="إرسال عبر واتساب" text={`إيصال ${t.docNo} (${TRANSFER_TYPE_UI[t.type]})\n${t.from ?? "—"} ← ${t.to ?? "—"}\n` + t.lines.map((l) => `- ${l.name}: ${formatNumber(l.received ?? l.qty)} ${l.unit}`).join("\n")} />
        </div>
      )}
      {t.reverses && <p className="flex items-center gap-2 text-muted-foreground"><Undo2 className="size-4" />هذه الحركة عكسٌ لـ {t.reverses}.</p>}
    </div>
  );
}

export default async function TransferPage({ params }: PageProps<"/transfers/[id]">) {
  const { id } = await params;
  return (
    <>
      <PageHeader title="تفاصيل التسليم" />
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <Body id={id} />
      </Suspense>
    </>
  );
}
