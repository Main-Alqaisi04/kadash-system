"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createRequestV3Action, previewRequestAction, type Preview } from "@/app/(app)/requests/actions";
import { PersonPicker, type PersonOption } from "@/components/common/person-picker";
import { ItemPicker } from "@/components/custody/item-picker";
import { newLine, selectClass, type PickLine, type PickOption } from "@/components/custody/line-picker";
import { toNumber } from "@/lib/digits";
import type { ItemOption, RequestTarget } from "@/lib/data/waste";
import { COLOR_UI } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";
import { ColorBadge } from "./color-badge";

const BAR = { green: "bg-success/10 border-success", yellow: "bg-warning/15 border-warning", red: "bg-danger/10 border-danger", none: "bg-muted border-border" } as const;

/**
 * V3 R1-D: a material request is project → floor (optional) → items, with the same picker as every custody screen.
 * Choosing a floor turns the colour check on; without a floor the request still goes through (no colour rule applies).
 */
export type SendTo = { warehouses: { id: string; label: string; main: boolean }[]; people: PersonOption[] };

export function NewRequest({ targets, items, sendTo, label = "طلب مواد جديد" }: { targets: RequestTarget[]; items: ItemOption[]; sendTo?: SendTo; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [project, setProject] = useState("");
  const [floor, setFloor] = useState("");
  const [lines, setLines] = useState<PickLine[]>([newLine()]);
  const [note, setNote] = useState("");
  // where the request goes: "" = the main warehouse (default), "wh:<keeper>" = another warehouse, "p" = a person
  const [dest, setDest] = useState("");
  const [person, setPerson] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const tick = useRef(0);

  const projects = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of targets) m.set(t.projectId, t.projectName);
    return [...m.entries()].map(([id, name]) => ({ id, name }));
  }, [targets]);
  const floors = useMemo(() => targets.filter((t) => t.scope === "floor" && t.projectId === project), [targets, project]);
  const options = useMemo<PickOption[]>(() => items.map((i) => ({ itemId: i.id, name: i.name, unit: i.unit, group: i.group, decimal: i.decimal, itemClass: i.itemClass as PickOption["itemClass"] })), [items]);
  const chosen = lines.filter((l) => l.itemId);
  const asRows = chosen.map((l) => ({ itemId: l.itemId, qty: String(toNumber(l.qty) || "") }));

  useEffect(() => {
    const mine = ++tick.current;
    if (!floor) return;
    const handle = setTimeout(async () => {
      const res = await previewRequestAction({ scope: "floor", id: floor }, asRows);
      if (mine === tick.current && res.ok) setPreview(res.data ?? null);
    }, 250);
    return () => clearTimeout(handle);
  }, [floor, lines]); // eslint-disable-line react-hooks/exhaustive-deps

  const worst = floor ? (preview?.color ?? "none") : "none";

  async function submit() {
    setError(null);
    if (!project) return setError("اختر المشروع.");
    setPending(true);
    const sendId = dest === "p" ? person : dest.startsWith("wh:") ? dest.slice(3) : null;
    if (dest === "p" && !person) {
      setPending(false);
      return setError("اختر الشخص الذي سيسلّم المواد.");
    }
    const res = await createRequestV3Action(project, floor || null, asRows, note, sendId);
    setPending(false);
    if (!res.ok) return setError(res.error);
    const d = res.data!;
    toast.success(d.status === "approved" ? `تم إرسال الطلب ${d.docNo} للمستودع ✓` : `أُرسل الطلب ${d.docNo} للاعتماد (${COLOR_UI[d.color].label}).`);
    setOpen(false);
    setDest("");
    setPerson(null);
    setLines([newLine()]);
    setNote("");
    setProject("");
    setFloor("");
    setPreview(null);
    router.push(`/requests/${d.id}`);
  }

  return (
    <>
      <Button variant="success" onClick={() => setOpen(true)}>
        <Plus className="size-5" />
        {label}
      </Button>
      <FormSheet open={open} onOpenChange={setOpen} title="طلب مواد" description="اختر المشروع، ثم الطابق إن أردت، ثم المواد." onSubmit={submit} pending={pending} submitLabel="إرسال الطلب" wide>
        <Field label="المشروع" required>
          <select className={selectClass} value={project} onChange={(e) => { setProject(e.target.value); setFloor(""); setPreview(null); }} aria-label="المشروع">
            <option value="">اختر المشروع…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </Field>
        {project && (
          <Field label="الطابق" hint="اختياري. عند اختيار طابق يظهر لون الاستهلاك لكل مادة.">
            <select className={selectClass} value={floor} onChange={(e) => { setFloor(e.target.value); setPreview(null); }} aria-label="الطابق">
              <option value="">بدون تحديد طابق</option>
              {floors.map((f) => (
                <option key={f.id} value={f.id}>{f.floorLabel}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="المواد" required>
          <ItemPicker options={options} lines={lines} onChange={setLines} fromBalance={false} />
        </Field>
        {floor && preview && preview.lines.length > 0 && (
          <ul className="space-y-1.5" aria-live="polite">
            {preview.lines.map((l) => (
              <li key={l.itemId} className={cn("flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2", BAR[l.color])} data-color={l.color}>
                <span className="font-medium">{items.find((i) => i.id === l.itemId)?.name}</span>
                <ColorBadge color={l.color} pct={l.pct} />
              </li>
            ))}
          </ul>
        )}
        {floor && worst !== "none" && (
          <p className={cn("rounded-md border p-3 font-bold", BAR[worst])} data-worst={worst}>
            {worst === "green" ? "ضمن المعدل: يُعتمد تلقائياً." : worst === "yellow" ? "تجاوز بسيط: قد يحتاج اعتماداً حسب الإعدادات." : "تجاوز كبير: سيُبلَّغ الأدمن والمدير فوراً."}
          </p>
        )}
        {sendTo && (
          <Field label="تُرسل إلى" hint="الافتراضي المستودع الرئيسي.">
            <select className={selectClass} value={dest} onChange={(e) => setDest(e.target.value)} aria-label="تُرسل إلى">
              <option value="">{sendTo.warehouses.find((w) => w.main)?.label ?? "المستودع الرئيسي"} (الافتراضي)</option>
              {sendTo.warehouses.filter((w) => !w.main).map((w) => (
                <option key={w.id} value={`wh:${w.id}`}>{w.label}</option>
              ))}
              {sendTo.people.length > 0 && <option value="p">شخص محدد…</option>}
            </select>
            {dest === "p" && <div className="mt-2"><PersonPicker people={sendTo.people} value={person} onChange={setPerson} label="اختر الشخص" /></div>}
          </Field>
        )}
        <Field label="ملاحظة">
          <Textarea rows={2} aria-label="ملاحظة" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
      </FormSheet>
    </>
  );
}
