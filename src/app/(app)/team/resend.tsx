"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";
import { resendNotificationAction, resendTaskAction } from "./actions";

type Option = { id: string; label: string };

function Picker({ options, onSend, pending, current }: { options: Option[]; onSend: (u: string | null) => void; pending: boolean; current?: string }) {
  const [to, setTo] = useState(current ?? "");
  return (
    <span className="flex items-center gap-2">
      <select value={to} onChange={(e) => setTo(e.target.value)} className="h-12 rounded-md border bg-background px-2 md:h-10" aria-label="إرسال إلى">
        <option value="">نفس المستخدم</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      <Button variant="outline" disabled={pending} onClick={() => onSend(to || null)}><Send className="size-5" /> إعادة إرسال</Button>
    </span>
  );
}

export function ResendTask({ taskId, options }: { taskId: string; options: Option[] }) {
  const [pending, run] = useAction();
  return <Picker options={options} pending={pending} onSend={(u) => run(() => resendTaskAction(taskId, u), "أُعيد إرسال المهمة ✓")} />;
}

export function ResendNotification({ id, options }: { id: string; options: Option[] }) {
  const [pending, run] = useAction();
  return <Picker options={options} pending={pending} onSend={(u) => run(() => resendNotificationAction(id, u), "أُعيد إرسال الإشعار ✓")} />;
}
