"use client";

import { CheckCheck } from "lucide-react";
import { markMessageReadAction } from "@/app/(app)/messages/actions";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import type { MyMessage } from "@/lib/data/messages";
import { formatRelative } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

const TONE = { normal: "info", important: "warning", urgent: "danger" } as const;
const LABEL = { normal: "رسالة", important: "رسالة مهمة", urgent: "رسالة عاجلة" } as const;

/** A message from the admin on شاشتي; «تم الاطلاع» is the read receipt the admin sees. */
export function MessageCard({ m }: { m: MyMessage }) {
  const [pending, run] = useAction();
  return (
    <li className={cn("rounded-lg border bg-background p-3", m.priority === "urgent" && !m.readAt && "border-danger/50 bg-danger/5", m.readAt && "opacity-70")} data-message={m.id}>
      <div className="flex items-center justify-between gap-2">
        <StatusBadge tone={TONE[m.priority]}>{LABEL[m.priority]}</StatusBadge>
        <span className="text-sm text-muted-foreground" suppressHydrationWarning>{m.sender} · {formatRelative(m.createdAt)}</span>
      </div>
      <p className="mt-2 font-bold">{m.title}</p>
      <p className="whitespace-pre-line text-muted-foreground">{m.body}</p>
      {!m.readAt && (
        <Button className="mt-2 w-full md:w-auto" variant="success" disabled={pending} onClick={() => run(() => markMessageReadAction(m.id), "تم تسجيل اطلاعك ✓")}>
          <CheckCheck className="size-5" />
          تم الاطلاع
        </Button>
      )}
    </li>
  );
}
