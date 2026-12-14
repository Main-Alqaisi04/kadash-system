"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CloseApprovalButtons } from "@/components/team/close-approval-buttons";
import { formatRelative } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { bulkApproveAction } from "./actions";

export type PendingItem = { taskId: string; id: string; kind: "close" | "request"; title: string; at: string };

/** بانتظار اعتمادي: tick several and approve them together, or open one to reject it with a reason. */
export function ApprovalsBox({ items }: { items: PendingItem[] }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [pending, run] = useAction();
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <section className="rounded-lg border bg-card p-3" aria-label="بانتظار اعتمادي">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">بانتظار اعتمادي ({items.length})</h2>
        {items.length > 0 && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setSel(new Set(sel.size === items.length ? [] : items.map((i) => i.taskId)))}>{sel.size === items.length ? "إلغاء التحديد" : "تحديد الكل"}</Button>
            <Button variant="success" disabled={pending || !sel.size} onClick={() =>
              run(() => bulkApproveAction(items.filter((i) => sel.has(i.taskId)).map((i) => ({ kind: i.kind, id: i.id }))),
                (d) => `تم اعتماد ${d?.done ?? 0}${d?.failed ? ` وتعذّر ${d.failed}` : ""} ✓`, () => setSel(new Set()))}>
              <CheckCheck className="size-5" /> اعتماد المحدد ({sel.size})
            </Button>
          </div>
        )}
      </div>
      {!items.length ? <p className="mt-2 text-muted-foreground">لا يوجد شيء ينتظر اعتمادك.</p> : (
        <ul className="mt-2 divide-y">
          {items.map((i) => (
            <li key={i.taskId} className="py-3">
              <div className="flex items-center gap-3">
                <input type="checkbox" className="size-6" checked={sel.has(i.taskId)} onChange={() => toggle(i.taskId)} aria-label={`تحديد ${i.title}`} />
                <div className="flex-1">
                  <p className="font-medium">{i.title}</p>
                  <p className="text-sm text-muted-foreground" suppressHydrationWarning>{formatRelative(i.at)}</p>
                </div>
                {i.kind === "request" && <Link href={`/requests/${i.id}`} className="text-primary underline">تفاصيل</Link>}
              </div>
              {i.kind === "close" && <div className="mt-2 ps-9"><CloseApprovalButtons id={i.id} /></div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
