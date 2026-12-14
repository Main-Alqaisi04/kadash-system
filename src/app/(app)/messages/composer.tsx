"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { sendMessageAction, type MessageInput } from "./actions";

const PRIORITIES = [
  { key: "normal", label: "عادي", cls: "border-primary bg-primary-soft text-primary" },
  { key: "important", label: "مهم", cls: "border-warning bg-warning/15 text-[color-mix(in_oklch,var(--warning),black_30%)]" },
  { key: "urgent", label: "عاجل", cls: "border-danger bg-danger/10 text-danger" },
] as const;
const MODES = [
  { key: "all", label: "الجميع" },
  { key: "roles", label: "دور كامل" },
  { key: "users", label: "أشخاص" },
] as const;

export function MessageComposer({ roles, users }: { roles: { key: string; name: string }[]; users: { id: string; name: string; role: string }[] }) {
  const [v, setV] = useState<MessageInput>({ title: "", body: "", priority: "normal", mode: "all", roles: [], users: [] });
  const [pending, run] = useAction();
  const toggle = (k: "roles" | "users", id: string) => setV((s) => ({ ...s, [k]: s[k].includes(id) ? s[k].filter((x) => x !== id) : [...s[k], id] }));
  return (
    <form
      className="space-y-4 rounded-xl border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => sendMessageAction(v), (d) => `أُرسلت الرسالة إلى ${d?.count ?? 0} شخص ✓`, () => setV({ ...v, title: "", body: "" }));
      }}
    >
      <div className="space-y-1.5">
        <p className="font-medium">إلى</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="المستلمون">
          {MODES.map((m) => (
            <button key={m.key} type="button" role="radio" aria-checked={v.mode === m.key} onClick={() => setV({ ...v, mode: m.key })} className={cn("h-11 rounded-full border px-4 font-medium", v.mode === m.key ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}>
              {m.label}
            </button>
          ))}
        </div>
        {v.mode === "roles" && (
          <div className="flex flex-wrap gap-2 pt-1">
            {roles.map((r) => (
              <label key={r.key} className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3", v.roles.includes(r.key) && "border-primary bg-primary-soft")}>
                <input type="checkbox" className="size-5" checked={v.roles.includes(r.key)} onChange={() => toggle("roles", r.key)} />
                {r.name}
              </label>
            ))}
          </div>
        )}
        {v.mode === "users" && (
          <div className="grid max-h-64 gap-2 overflow-y-auto pt-1 sm:grid-cols-2">
            {users.map((u) => (
              <label key={u.id} className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3", v.users.includes(u.id) && "border-primary bg-primary-soft")}>
                <input type="checkbox" className="size-5" checked={v.users.includes(u.id)} onChange={() => toggle("users", u.id)} />
                {u.name} <span className="text-sm text-muted-foreground">({u.role})</span>
              </label>
            ))}
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <p className="font-medium">الأهمية</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="الأهمية">
          {PRIORITIES.map((p) => (
            <button key={p.key} type="button" role="radio" aria-checked={v.priority === p.key} onClick={() => setV({ ...v, priority: p.key })} className={cn("h-11 rounded-full border px-5 font-medium", v.priority === p.key ? p.cls : "hover:bg-muted")}>
              {p.label}
            </button>
          ))}
        </div>
        {v.priority === "urgent" && <p className="text-sm text-muted-foreground">العاجل يصل بصوت وإشعار على الجوال حتى لو كان التطبيق مغلقاً.</p>}
      </div>
      <Input aria-label="عنوان الرسالة" placeholder="العنوان" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} maxLength={120} />
      <Textarea aria-label="نص الرسالة" placeholder="نص الرسالة" rows={4} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} maxLength={2000} />
      <Button type="submit" variant="success" disabled={pending} className="w-full md:w-auto">
        <Send className="size-5" />
        {pending ? "جارٍ الإرسال…" : "إرسال الرسالة"}
      </Button>
    </form>
  );
}
