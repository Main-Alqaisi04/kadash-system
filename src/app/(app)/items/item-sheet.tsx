"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MapPin, Plus, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { ItemRow, UnitFull } from "@/lib/data/items";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI, ITEM_CLASS_UI, ITEM_SOURCE_UI, type ItemClass } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { deleteItemAction, itemLocationsAction, saveItemAction, type ItemInput, type ItemLocation } from "./actions";

const CLASSES = Object.keys(ITEM_CLASS_UI) as ItemClass[];

export function ItemSheet({
  item,
  units,
  categories,
  canEdit,
  prices,
  onClose,
}: {
  item: ItemRow | null;
  units: UnitFull[];
  categories: string[];
  canEdit: boolean;
  prices: boolean;
  onClose: () => void;
}) {
  const [v, setV] = useState<ItemInput>(() => ({
    id: item?.id,
    name: item?.name ?? "",
    itemClass: item?.itemClass ?? "consumable",
    category: item?.category ?? "",
    unitId: item?.unitId ?? units.find((u) => u.active)?.id ?? "",
    shape: item?.shape ?? "",
    size: item?.size ?? "",
    estPrice: item?.estPrice != null ? String(item.estPrice) : "",
    minQty: item?.minQty != null ? String(item.minQty) : "",
    notes: item?.notes ?? "",
    active: item?.active ?? true,
    conversions: item?.conversions.map((c) => ({ unitId: c.unitId, factor: String(c.factor) })) ?? [],
  }));
  const [error, setError] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [pending, run] = useAction();
  const set = <K extends keyof ItemInput>(k: K, val: ItemInput[K]) => setV((p) => ({ ...p, [k]: val }));
  const unitName = units.find((u) => u.id === v.unitId)?.name ?? "";
  const ro = !canEdit;

  return (
    <>
      <FormSheet
        open
        wide
        onOpenChange={(o) => !o && onClose()}
        title={item ? item.name : "إضافة مادة"}
        description={item ? `${item.code} · ${ITEM_SOURCE_UI[item.source] ?? ""}` : "الاسم يُطابَق عند الاستيراد، فاكتبه كما يُكتب في الملفات."}
        pending={pending}
        onSubmit={
          canEdit
            ? () => {
                if (!v.name.trim()) {
                  setError("اكتب اسم المادة");
                  return;
                }
                setError(null);
                run(() => saveItemAction(v), item ? "تم حفظ المادة" : `تمت إضافة "${v.name.trim()}"`, onClose);
              }
            : undefined
        }
        footer={
          item && canEdit ? (
            <Button type="button" variant="destructive" className="w-full" onClick={() => setConfirmDel(true)} disabled={item.balance !== 0}>
              <Trash2 />
              {item.balance !== 0 ? "لا تُحذف مادة لها رصيد (أوقفها)" : "حذف المادة"}
            </Button>
          ) : null
        }
      >
        {item && (
          <div className="mb-3 grid grid-cols-2 gap-2">
            <Link href={`/items/${item.id}/history`} className="flex h-11 items-center justify-center rounded-lg border font-medium hover:bg-muted">سجل المادة</Link>
            <Link href={`/tools/where?item=${item.id}`} className="flex h-11 items-center justify-center rounded-lg border font-medium hover:bg-muted">وين هي؟</Link>
          </div>
        )}
        <fieldset disabled={ro} className="space-y-4">
          <Field id="i-name" label="الاسم" required error={error}>
            <Input id="i-name" value={v.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!error} />
          </Field>
          <Field id="i-class" label="النوع" required hint="العدة تُسلَّم وتُرجَع ولا تُستهلك. ضوابط الاستهلاك على المواد فقط.">
            <div role="radiogroup" aria-label="النوع" className="grid grid-cols-2 gap-2">
              {CLASSES.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={v.itemClass === c}
                  onClick={() => set("itemClass", c)}
                  className={
                    "h-12 rounded-md border font-medium " +
                    (v.itemClass === c ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")
                  }
                >
                  {ITEM_CLASS_UI[c].label}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="i-unit" label="الوحدة" required>
              <Select value={v.unitId} onValueChange={(u) => set("unitId", u)}>
                <SelectTrigger id="i-unit" className="w-full">
                  <SelectValue placeholder="اختر" />
                </SelectTrigger>
                <SelectContent>
                  {units
                    .filter((u) => u.active || u.id === v.unitId)
                    .map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="i-cat" label="المجموعة">
              <Input id="i-cat" value={v.category} onChange={(e) => set("category", e.target.value)} placeholder="كهرباء، سباكة…" />
              <div className="mt-2 flex flex-wrap gap-1.5" aria-label="المجموعات">
                {categories.slice(0, 12).map((c) => (
                  <button key={c} type="button" onClick={() => set("category", c)} className={"h-9 rounded-full border px-3 text-sm " + (v.category === c ? "border-primary bg-primary-soft text-primary" : "bg-card")}>
                    {c}
                  </button>
                ))}
              </div>
            </Field>
            <Field id="i-min" label="الحد الأدنى في المستودع" hint="ينبّهك على اللوحة إذا نزل الرصيد تحته">
              <Input id="i-min" inputMode="decimal" value={v.minQty} onChange={(e) => set("minQty", e.target.value)} />
            </Field>
            <Field id="i-shape" label="الشكل">
              <Input id="i-shape" value={v.shape} onChange={(e) => set("shape", e.target.value)} />
            </Field>
            <Field id="i-size" label="المقاس/الحجم">
              <Input id="i-size" value={v.size} onChange={(e) => set("size", e.target.value)} />
            </Field>
          </div>

          <Field label="وحدات التعبئة" hint={`مثال: كرتونة = 50 ${unitName || "حبة"}`}>
            <div className="space-y-2">
              {v.conversions.map((c, idx) => (
                <div key={idx} className="grid grid-cols-[1fr_auto_6rem_auto_auto] items-center gap-2">
                  <Select
                    value={c.unitId}
                    onValueChange={(u) => set("conversions", v.conversions.map((x, j) => (j === idx ? { ...x, unitId: u } : x)))}
                  >
                    <SelectTrigger className="w-full" aria-label="وحدة التعبئة">
                      <SelectValue placeholder="الوحدة" />
                    </SelectTrigger>
                    <SelectContent>
                      {units
                        .filter((u) => u.id !== v.unitId)
                        .map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <span>=</span>
                  <Input
                    inputMode="decimal"
                    aria-label="المعامل"
                    value={c.factor}
                    onChange={(e) => set("conversions", v.conversions.map((x, j) => (j === idx ? { ...x, factor: e.target.value } : x)))}
                  />
                  <span className="text-muted-foreground">{unitName}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="حذف وحدة التعبئة"
                    onClick={() => set("conversions", v.conversions.filter((_, j) => j !== idx))}
                  >
                    <X />
                  </Button>
                </div>
              ))}
              {canEdit && (
                <Button type="button" variant="outline" size="sm" onClick={() => set("conversions", [...v.conversions, { unitId: "", factor: "" }])}>
                  <Plus />
                  إضافة وحدة تعبئة
                </Button>
              )}
            </div>
          </Field>

          {prices && (
            <Field id="i-price" label="السعر التقديري" hint="للتقارير فقط، لا يظهر للموظفين.">
              <Input id="i-price" inputMode="decimal" value={v.estPrice} onChange={(e) => set("estPrice", e.target.value)} />
            </Field>
          )}
          <Field id="i-notes" label="ملاحظات">
            <Textarea id="i-notes" value={v.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
          <label className="flex min-h-12 items-center justify-between gap-3 rounded-md border px-3">
            <span>
              <span className="font-medium">نشطة</span>
              <span className="block text-sm text-muted-foreground">الموقوفة لا تظهر عند التسليم والطلب.</span>
            </span>
            <Switch checked={v.active} onCheckedChange={(a) => set("active", a)} />
          </label>
        </fieldset>

        {item && <Locations itemId={item.id} unit={item.unitName} />}
      </FormSheet>
      {item && (
        <ConfirmDialog
          open={confirmDel}
          onOpenChange={setConfirmDel}
          title={`حذف ${item.name}؟`}
          description="تُحذف المادة فقط إذا لم تكن لها أي حركة."
          confirmLabel="حذف المادة"
          pending={pending}
          onConfirm={() => run(() => deleteItemAction(item.id), "تم حذف المادة", onClose)}
        />
      )}
    </>
  );
}

function Locations({ itemId, unit }: { itemId: string; unit: string }) {
  const [rows, setRows] = useState<ItemLocation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    itemLocationsAction(itemId).then((r) => {
      if (!live) return;
      if (r.ok) setRows(r.data ?? []);
      else setError(r.error);
    });
    return () => {
      live = false;
    };
  }, [itemId]);

  return (
    <section className="space-y-2 border-t pt-4">
      <h3 className="flex items-center gap-2 font-bold">
        <MapPin className="size-5 text-muted-foreground" />
        أين توجد
      </h3>
      {error && <p className="text-danger">{error}</p>}
      {!rows && !error && (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}
      {rows && rows.length === 0 && <p className="text-muted-foreground">لا يوجد رصيد لهذه المادة عند أحد.</p>}
      {rows && rows.length > 0 && (
        <ul className="divide-y rounded-md border">
          {rows.map((r, i) => (
            <li key={i} className="flex min-h-12 items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <p className="font-medium">{r.holder}</p>
                <p className="text-sm text-muted-foreground">
                  {r.role}
                  {r.project ? ` · ${r.project}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge tone={CONDITION_UI[r.condition as keyof typeof CONDITION_UI]?.tone ?? "neutral"}>
                  {CONDITION_UI[r.condition as keyof typeof CONDITION_UI]?.label ?? r.condition}
                </StatusBadge>
                <span className="font-bold tabular-nums">
                  {formatNumber(r.qty)} {unit}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
