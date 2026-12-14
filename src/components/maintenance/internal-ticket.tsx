"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createInternalTicketAction } from "@/app/(app)/maintenance/actions";
import { selectClass } from "@/components/custody/line-picker";
import { useAction } from "@/lib/use-action";

/** An internal maintenance request (from an employee or the manager). It lands in the same inbox as the customers' requests. */
export function InternalTicket({ projects, problemTypes }: { projects: { id: string; name: string }[]; problemTypes: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ projectId: "", apartmentNo: "", address: "", problem: "", description: "", urgent: false });
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useAction();
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  function submit() {
    setError(null);
    if (!f.projectId) return setError("اختر المشروع.");
    if (!f.problem) return setError("اختر نوع العطل.");
    if (!f.description.trim()) return setError("اكتب وصف العطل.");
    run(() => createInternalTicketAction(f), (d) => `تم إنشاء التذكرة ${d?.ticketNo ?? ""} ✓`, (d) => {
      setOpen(false);
      setF({ projectId: "", apartmentNo: "", address: "", problem: "", description: "", urgent: false });
      if (d) router.push(`/maintenance/${d.id}`);
    });
  }

  return (
    <>
      <Button variant="success" onClick={() => setOpen(true)}>
        <Plus className="size-5" />
        تذكرة داخلية
      </Button>
      <FormSheet open={open} onOpenChange={setOpen} title="طلب صيانة داخلي" description="يصل لمدير الصيانة مع طلبات الزبائن." onSubmit={submit} pending={pending} submitLabel="إنشاء التذكرة">
        <Field label="المشروع" required>
          <select className={selectClass} aria-label="المشروع" value={f.projectId} onChange={(e) => set({ projectId: e.target.value })}>
            <option value="">اختر…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="رقم الشقة">
          <Input aria-label="رقم الشقة" value={f.apartmentNo} onChange={(e) => set({ apartmentNo: e.target.value })} />
        </Field>
        <Field label="العنوان التقريبي">
          <Input aria-label="العنوان التقريبي" value={f.address} onChange={(e) => set({ address: e.target.value })} />
        </Field>
        <Field label="نوع العطل" required>
          <select className={selectClass} aria-label="نوع العطل" value={f.problem} onChange={(e) => set({ problem: e.target.value })}>
            <option value="">اختر…</option>
            {problemTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Field label="وصف العطل" required>
          <Textarea rows={3} aria-label="وصف العطل" value={f.description} onChange={(e) => set({ description: e.target.value })} />
        </Field>
        <label className="flex items-center gap-2 text-base">
          <input type="checkbox" className="size-5" checked={f.urgent} onChange={(e) => set({ urgent: e.target.checked })} />
          عاجل
        </label>
        {error && (
          <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
            {error}
          </p>
        )}
      </FormSheet>
    </>
  );
}
