"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Layers, Minus, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StickyBar } from "@/components/common/sticky-bar";
import type { FloorRow } from "@/lib/data/projects";
import { formatNumber } from "@/lib/format";
import { APARTMENT_STATUS_UI, type ApartmentStatus } from "@/lib/ui-labels";
import { buildFloors, draftKey, structureError, toPayload, withApartmentCount, type FloorDraft } from "@/lib/structure";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { saveStructureAction, setApartmentStatusAction } from "../actions";

const toDraft = (floors: FloorRow[]): FloorDraft[] =>
  floors.map((f) => ({ key: f.id, number: f.number, apartments: f.apartments.map((a) => ({ key: a.id, id: a.id, number: a.number, area: a.area == null ? "" : String(a.area), status: a.status })) }));

const num = (v: string) => {
  const n = parseInt(v.replace(/[^0-9]/g, ""), 10);
  return Number.isNaN(n) ? 0 : n;
};

/**
 * R1B 8, 9: the floors of a project like a basket. Enter the number of floors, then per floor how many apartments (numbered
 * automatically, editable, optional area m²). «نفس العدد لكل الطوابق» fills every floor at once. One save writes it all
 * (existing apartments keep their id and QR; one that is in use cannot be removed).
 */
export function StructureEditor({ projectId, floors, canEdit }: { projectId: string; floors: FloorRow[]; canEdit: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState<FloorDraft[]>(() => toDraft(floors));
  const [count, setCount] = useState(String(floors.length || ""));
  const [same, setSame] = useState("");
  const [dirty, setDirty] = useState(false);
  const [pending, run] = useAction();
  const [statusPending, runStatus] = useAction();
  const error = useMemo(() => structureError(draft), [draft]);
  const total = draft.reduce((n, f) => n + f.apartments.length, 0);
  const edit = (next: FloorDraft[]) => { setDraft(next); setDirty(true); };
  const patchFloor = (key: string, fn: (f: FloorDraft) => FloorDraft) => edit(draft.map((f) => (f.key === key ? fn(f) : f)));

  function applyCount() {
    const n = Math.min(60, num(count));
    setCount(String(n));
    if (n >= draft.length) {
      const add = Array.from({ length: n - draft.length }, (_, i) => ({ key: draftKey(), number: (draft.length ? Math.max(...draft.map((f) => f.number)) : 0) + i + 1, apartments: [] }));
      edit([...draft, ...add]);
    } else edit(draft.slice(0, n));
  }
  function fillSame() {
    const per = Math.min(100, num(same));
    if (!per) return;
    const base = draft.length ? draft : buildFloors(num(count) || 1, 0);
    if (!draft.length) setCount(String(base.length));
    edit(base.map((f) => withApartmentCount(f, per)));
  }
  const removed = floors.filter((f) => !draft.some((d) => d.number === f.number)).length;

  return (
    <div className="space-y-3 pb-20 md:pb-0">
      {canEdit && (
        <section className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-2" aria-label="هيكل المشروع">
          <div>
            <label htmlFor="s-count" className="mb-1 block font-medium">عدد الطوابق</label>
            <div className="flex gap-2">
              <Input id="s-count" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} className="h-12 w-24 text-center text-lg font-bold" />
              <Button type="button" variant="outline" className="h-12" onClick={applyCount}><Layers />تطبيق</Button>
            </div>
          </div>
          <div>
            <label htmlFor="s-same" className="mb-1 block font-medium">نفس العدد لكل الطوابق</label>
            <div className="flex gap-2">
              <Input id="s-same" inputMode="numeric" placeholder="شقق/طابق" value={same} onChange={(e) => setSame(e.target.value)} className="h-12 w-24 text-center text-lg font-bold" />
              <Button type="button" variant="outline" className="h-12" disabled={!num(same)} onClick={fillSame}>تعبئة</Button>
            </div>
          </div>
        </section>
      )}

      <p className="text-sm text-muted-foreground">{formatNumber(draft.length)} طابق · {formatNumber(total)} شقة</p>
      {!draft.length && <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">لا توجد طوابق بعد. اكتب عدد الطوابق ثم «تطبيق».</p>}

      <ul className="space-y-3">
        {draft.map((f) => (
          <li key={f.key} className="rounded-xl border bg-card">
            <div className="flex items-center justify-between gap-2 border-b p-3">
              <p className="font-bold">طابق {formatNumber(f.number)}</p>
              {canEdit && (
                <div className="flex items-center gap-1.5" role="group" aria-label={`عدد شقق الطابق ${f.number}`}>
                  <button type="button" aria-label="إنقاص" className="grid size-9 place-items-center rounded-lg border bg-card hover:bg-muted" disabled={!f.apartments.length} onClick={() => patchFloor(f.key, (x) => withApartmentCount(x, x.apartments.length - 1))}><Minus className="size-4" /></button>
                  <span className="min-w-14 text-center font-bold tabular-nums">{formatNumber(f.apartments.length)} شقة</span>
                  <button type="button" aria-label="زيادة" className="grid size-9 place-items-center rounded-lg border bg-card hover:bg-muted" disabled={f.apartments.length >= 100} onClick={() => patchFloor(f.key, (x) => withApartmentCount(x, x.apartments.length + 1))}><Plus className="size-4" /></button>
                </div>
              )}
            </div>
            {f.apartments.length > 0 && (
              <ul className="divide-y">
                {f.apartments.map((a) => (
                  <li key={a.key} className="flex items-center gap-2 px-3 py-2">
                    <Input aria-label={`رقم الشقة في الطابق ${f.number}`} value={a.number} disabled={!canEdit} onChange={(e) => patchFloor(f.key, (x) => ({ ...x, apartments: x.apartments.map((y) => (y.key === a.key ? { ...y, number: e.target.value } : y)) }))} className="h-10 w-24 font-bold tabular-nums" />
                    <Input aria-label={`مساحة الشقة ${a.number} (م²)`} placeholder="م²" inputMode="decimal" value={a.area} disabled={!canEdit} onChange={(e) => patchFloor(f.key, (x) => ({ ...x, apartments: x.apartments.map((y) => (y.key === a.key ? { ...y, area: e.target.value } : y)) }))} className="h-10 w-20" />
                    {a.id && a.status ? (
                      <select aria-label={`حالة الشقة ${a.number}`} disabled={!canEdit || statusPending} value={a.status} className="h-10 min-w-0 flex-1 rounded-md border bg-transparent px-2 text-sm"
                        onChange={(e) => { const status = e.target.value as ApartmentStatus; runStatus(() => setApartmentStatusAction(a.id!, status), "تم تحديث الحالة", () => patchFloor(f.key, (x) => ({ ...x, apartments: x.apartments.map((y) => (y.key === a.key ? { ...y, status } : y)) }))); }}>
                        {(Object.keys(APARTMENT_STATUS_UI) as ApartmentStatus[]).map((k) => <option key={k} value={k}>{APARTMENT_STATUS_UI[k].label}</option>)}
                      </select>
                    ) : <span className="flex-1 text-sm text-muted-foreground">جديدة</span>}
                    {canEdit && (
                      <button type="button" aria-label={`حذف الشقة ${a.number}`} className="grid size-9 shrink-0 place-items-center rounded-lg text-danger hover:bg-danger/10" onClick={() => patchFloor(f.key, (x) => ({ ...x, apartments: x.apartments.filter((y) => y.key !== a.key) }))}><Trash2 className="size-4" /></button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      {canEdit && dirty && (
        <StickyBar>
          {error && <p role="alert" className="mb-2 rounded-md bg-danger/10 p-2 text-sm text-danger">{error}</p>}
          {!error && removed > 0 && <p className="mb-2 text-sm text-warning">سيُحذف {formatNumber(removed)} طابق من المحفوظ (إن لم يكن مستخدماً).</p>}
          <Button type="button" size="block" variant="success" className={cn("h-14 text-lg")} disabled={pending || !!error} onClick={() => run(() => saveStructureAction(projectId, toPayload(draft)), (d) => `تم حفظ ${d?.floors ?? 0} طوابق و${d?.apartments ?? 0} شقة ✓`, () => { setDirty(false); router.refresh(); })}>
            <Save />
            {pending ? "جارٍ الحفظ…" : "حفظ الهيكل"}
          </Button>
        </StickyBar>
      )}
    </div>
  );
}
