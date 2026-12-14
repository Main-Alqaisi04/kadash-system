import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { WhatsAppButton } from "@/components/common/whatsapp-button";
import { requireAdmin } from "@/lib/auth";
import { getDirectory } from "@/lib/data/admin";
import { sentMessages } from "@/lib/data/messages";
import { formatRelative } from "@/lib/format";
import { MessageComposer } from "./composer";

export const metadata: Metadata = { title: "الرسائل" };

const TONE = { normal: "info", important: "warning", urgent: "danger" } as const;
const LABEL = { normal: "عادي", important: "مهم", urgent: "عاجل" } as const;

async function Body() {
  const [dir, sent] = await Promise.all([getDirectory(), sentMessages()]);
  const roles = [...new Map(dir.map((d) => [d.role_key, d.role_name])).entries()].map(([key, name]) => ({ key, name }));
  return (
    <div className="space-y-6">
      <MessageComposer roles={roles} users={dir.map((d) => ({ id: d.id, name: d.full_name, role: d.role_name }))} />
      <section className="space-y-3">
        <h2 className="text-lg font-bold">المرسلة</h2>
        {!sent.length && <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">لم تُرسل رسائل بعد.</p>}
        <ul className="space-y-2">
          {sent.map((m) => (
            <li key={m.id} className="rounded-lg border bg-card p-3" data-message={m.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge tone={TONE[m.priority]}>{LABEL[m.priority]}</StatusBadge>
                <span className="text-sm text-muted-foreground" suppressHydrationWarning>{m.audience} · {formatRelative(m.createdAt)}</span>
              </div>
              <p className="mt-2 font-bold">{m.title}</p>
              <p className="text-muted-foreground">{m.body}</p>
              <p className="mt-2 text-sm" data-receipts>
                <span className="font-medium text-success">قرأها {m.read}</span> من {m.total}
                {m.unreadNames.length > 0 && <span className="text-muted-foreground"> · لم يقرأ: {m.unreadNames.slice(0, 8).join("، ")}{m.unreadNames.length > 8 ? "…" : ""}</span>}
              </p>
              <div className="mt-2">
                <WhatsAppButton size="sm" text={`${m.title}\n${m.body}`} label="مشاركة عبر واتساب" />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default async function MessagesPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="الرسائل" description="اكتب رسالة لشخص أو عدة أشخاص أو دور كامل أو الجميع. تظهر في «شاشتي» ويصل إشعار، والعاجل بصوت. تعرف من قرأها." />
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <Body />
      </Suspense>
    </>
  );
}
