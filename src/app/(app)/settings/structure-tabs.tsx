"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2, Truck, Users, Warehouse } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { PartyRow, VehicleRow, WarehouseRow } from "@/lib/data/projects";
import type { CompanySetting } from "@/lib/settings";
import { PARTY_KIND_UI } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { deleteStructureRowAction, savePartyAction, saveSettingAction, saveVehicleAction, saveWarehouseAction } from "./actions";

type Person = { id: string; name: string; roleKeys: string[] };
const NONE = "none";

// عام ------------------------------------------------------------------------------
export function CompanyTab({ initial }: { initial: CompanySetting }) {
  const [v, setV] = useState<CompanySetting>({ name_ar: initial?.name_ar ?? "", name_en: initial?.name_en ?? "" });
  const [pending, run] = useAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">اسم الشركة</CardTitle>
        <p className="text-muted-foreground">يُطبع في رأس المستندات مثل &quot;إستلام عهدة&quot;.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <Field id="c-ar" label="الاسم بالعربية">
          <Input id="c-ar" value={v.name_ar} onChange={(e) => setV({ ...v, name_ar: e.target.value })} />
        </Field>
        <Field id="c-en" label="الاسم بالإنجليزية">
          <Input id="c-en" dir="ltr" value={v.name_en} onChange={(e) => setV({ ...v, name_en: e.target.value })} />
        </Field>
        <Button disabled={pending} className="max-md:w-full" onClick={() => run(() => saveSettingAction("company", v), "تم حفظ اسم الشركة ✓")}>
          {pending ? "جارٍ الحفظ…" : "حفظ"}
        </Button>
      </CardContent>
    </Card>
  );
}

// المستودعات والمركبات ----------------------------------------------------------------
export function WarehousesTab({ warehouses, vehicles, people, projects }: { warehouses: WarehouseRow[]; vehicles: VehicleRow[]; people: Person[]; projects: { id: string; name: string }[] }) {
  const [wForm, setWForm] = useState<{ id?: string; name: string; location: string; kind: "main" | "project"; projectId: string | null; keeperIds: string[]; active: boolean } | null>(null);
  const [vForm, setVForm] = useState<{ id?: string; plate: string; name: string; driverId: string | null; active: boolean } | null>(null);
  const [del, setDel] = useState<{ table: "warehouses" | "vehicles"; id: string; name: string } | null>(null);
  const [pending, run] = useAction();
  const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? "—";
  const keepers = people.filter((p) => ["warehouse_keeper", "mgr_warehouse", "tools_keeper"].some((k) => p.roleKeys.includes(k)));
  const drivers = people.filter((p) => ["driver", "driver_secondary"].some((k) => p.roleKeys.includes(k)));

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Warehouse className="size-5 text-muted-foreground" />
            المستودعات
          </h2>
          <Button onClick={() => setWForm({ name: "", location: "", kind: "project", projectId: null, keeperIds: [], active: true })}>
            <Plus />
            إضافة مستودع
          </Button>
        </div>
        {warehouses.length === 0 ? (
          <EmptyState icon={Warehouse} title="لا توجد مستودعات" />
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {warehouses.map((w) => (
              <Row
                key={w.id}
                title={w.name}
                sub={`${w.kind === "main" ? "رئيسي" : "مستودع مشروع"}${w.projectId ? ` · ${projects.find((p) => p.id === w.projectId)?.name ?? ""}` : ""} · المسؤولون: ${w.keeperIds.map(nameOf).join("، ") || "—"}`}
                active={w.active}
                onEdit={() => setWForm({ id: w.id, name: w.name, location: w.location ?? "", kind: w.kind, projectId: w.projectId, keeperIds: w.keeperIds, active: w.active })}
                onDelete={() => setDel({ table: "warehouses", id: w.id, name: w.name })}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Truck className="size-5 text-muted-foreground" />
            المركبات
          </h2>
          <Button onClick={() => setVForm({ plate: "", name: "", driverId: null, active: true })}>
            <Plus />
            إضافة مركبة
          </Button>
        </div>
        {vehicles.length === 0 ? (
          <EmptyState icon={Truck} title="لا توجد مركبات" description="تُستخدم في النقل والسائقين (المرحلة 3)." />
        ) : (
          <ul className="divide-y rounded-lg border bg-card">
            {vehicles.map((v) => (
              <Row
                key={v.id}
                title={v.plate}
                sub={`${v.name ?? "—"} · السائق: ${nameOf(v.driverId)}`}
                active={v.active}
                onEdit={() => setVForm({ id: v.id, plate: v.plate, name: v.name ?? "", driverId: v.driverId, active: v.active })}
                onDelete={() => setDel({ table: "vehicles", id: v.id, name: v.plate })}
              />
            ))}
          </ul>
        )}
      </section>

      {wForm && (
        <FormSheet
          open
          onOpenChange={(o) => !o && setWForm(null)}
          title={wForm.id ? `تعديل ${wForm.name}` : "إضافة مستودع"}
          pending={pending}
          onSubmit={() => run(() => saveWarehouseAction(wForm), "تم حفظ المستودع", () => setWForm(null))}
        >
          <Field id="w-name" label="الاسم" required>
            <Input id="w-name" value={wForm.name} onChange={(e) => setWForm({ ...wForm, name: e.target.value })} />
          </Field>
          <Field id="w-loc" label="الموقع">
            <Input id="w-loc" value={wForm.location} onChange={(e) => setWForm({ ...wForm, location: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="نوع المستودع">
            {([["main", "رئيسي"], ["project", "مستودع مشروع"]] as const).map(([k, t]) => (
              <Button key={k} type="button" variant={wForm.kind === k ? "default" : "outline"} aria-pressed={wForm.kind === k} onClick={() => setWForm({ ...wForm, kind: k })}>
                <Warehouse />
                {t}
              </Button>
            ))}
          </div>
          {wForm.kind === "project" && (
            <Field id="w-project" label="المشروع">
              <Select value={wForm.projectId ?? NONE} onValueChange={(v) => setWForm({ ...wForm, projectId: v === NONE ? null : v })}>
                <SelectTrigger id="w-project" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>بدون</SelectItem>
                  {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
          <fieldset className="space-y-2">
            <legend className="mb-1 font-medium">المسؤولون عن المستودع (واحد أو أكثر)</legend>
            {(keepers.length ? keepers : people).map((p) => {
              const on = wForm.keeperIds.includes(p.id);
              return (
                <label key={p.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3">
                  <input type="checkbox" className="size-5" checked={on} onChange={() => setWForm({ ...wForm, keeperIds: on ? wForm.keeperIds.filter((x) => x !== p.id) : [...wForm.keeperIds, p.id] })} />
                  <span className="font-medium">{p.name}</span>
                </label>
              );
            })}
          </fieldset>
          <ActiveRow checked={wForm.active} onChange={(a) => setWForm({ ...wForm, active: a })} />
        </FormSheet>
      )}
      {vForm && (
        <FormSheet
          open
          onOpenChange={(o) => !o && setVForm(null)}
          title={vForm.id ? `تعديل ${vForm.plate}` : "إضافة مركبة"}
          pending={pending}
          onSubmit={() => run(() => saveVehicleAction(vForm), "تم حفظ المركبة", () => setVForm(null))}
        >
          <Field id="v-plate" label="رقم اللوحة" required>
            <Input id="v-plate" dir="ltr" value={vForm.plate} onChange={(e) => setVForm({ ...vForm, plate: e.target.value })} />
          </Field>
          <Field id="v-name" label="الوصف">
            <Input id="v-name" value={vForm.name} onChange={(e) => setVForm({ ...vForm, name: e.target.value })} placeholder="بيك أب أبيض" />
          </Field>
          <PersonSelect id="v-driver" label="السائق" value={vForm.driverId} people={drivers.length ? drivers : people} onChange={(id) => setVForm({ ...vForm, driverId: id })} />
          <ActiveRow checked={vForm.active} onChange={(a) => setVForm({ ...vForm, active: a })} />
        </FormSheet>
      )}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={`حذف ${del?.name ?? ""}؟`}
        description="يُحذف فقط إذا لم يُستخدم. وإلا أوقفه."
        confirmLabel="حذف"
        pending={pending}
        onConfirm={() => del && run(() => deleteStructureRowAction(del.table, del.id), "تم الحذف", () => setDel(null))}
      />
    </div>
  );
}

// الجهات الخارجية ---------------------------------------------------------------------
type PartyForm = { id?: string; name: string; kind: "supplier" | "contractor"; phone: string; projectId: string | null; notes: string; active: boolean };

export function PartiesTab({ parties, projects }: { parties: PartyRow[]; projects: { id: string; name: string }[] }) {
  const [form, setForm] = useState<PartyForm | null>(null);
  const [del, setDel] = useState<PartyRow | null>(null);
  const [pending, run] = useAction();
  const projectName = (id: string | null) => projects.find((p) => p.id === id)?.name;

  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">الموردون يوردون المواد. المقاولون جهات تستلم عهدة في مشروع ولا تدخل النظام.</p>
      <Button onClick={() => setForm({ name: "", kind: "contractor", phone: "", projectId: null, notes: "", active: true })}>
        <Plus />
        إضافة جهة
      </Button>
      {parties.length === 0 ? (
        <EmptyState icon={Users} title="لا توجد جهات خارجية" />
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {parties.map((p) => (
            <Row
              key={p.id}
              title={p.name}
              badge={PARTY_KIND_UI[p.kind]}
              sub={[p.kind === "contractor" ? (projectName(p.projectId) ?? "بدون مشروع") : null, p.phone].filter(Boolean).join(" · ") || "—"}
              active={p.active}
              onEdit={() => setForm({ id: p.id, name: p.name, kind: p.kind, phone: p.phone ?? "", projectId: p.projectId, notes: p.notes ?? "", active: p.active })}
              onDelete={() => setDel(p)}
            />
          ))}
        </ul>
      )}
      {form && (
        <FormSheet
          open
          onOpenChange={(o) => !o && setForm(null)}
          title={form.id ? `تعديل ${form.name}` : "إضافة جهة خارجية"}
          pending={pending}
          onSubmit={() => run(() => savePartyAction(form), "تم الحفظ", () => setForm(null))}
        >
          <Field id="pt-kind" label="النوع" required>
            <div role="radiogroup" aria-label="النوع" className="grid grid-cols-2 gap-2">
              {(["contractor", "supplier"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={form.kind === k}
                  onClick={() => setForm({ ...form, kind: k })}
                  className={"h-12 rounded-md border font-medium " + (form.kind === k ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}
                >
                  {PARTY_KIND_UI[k]}
                </button>
              ))}
            </div>
          </Field>
          <Field id="pt-name" label="الاسم" required>
            <Input id="pt-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          {form.kind === "contractor" && (
            <Field id="pt-project" label="المشروع">
              <Select value={form.projectId ?? NONE} onValueChange={(v) => setForm({ ...form, projectId: v === NONE ? null : v })}>
                <SelectTrigger id="pt-project" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>بدون مشروع</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field id="pt-phone" label="الهاتف">
            <Input id="pt-phone" dir="ltr" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field id="pt-notes" label="ملاحظات">
            <Textarea id="pt-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <ActiveRow checked={form.active} onChange={(a) => setForm({ ...form, active: a })} />
        </FormSheet>
      )}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={`حذف ${del?.name ?? ""}؟`}
        description="لا يُحذف من استلم عهدة. أوقفه بدلاً من ذلك."
        confirmLabel="حذف"
        pending={pending}
        onConfirm={() => del && run(() => deleteStructureRowAction("external_parties", del.id), "تم الحذف", () => setDel(null))}
      />
    </div>
  );
}

// shared ---------------------------------------------------------------------------
function Row({
  title,
  sub,
  badge,
  active,
  onEdit,
  onDelete,
}: {
  title: string;
  sub: string;
  badge?: string;
  active: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="flex min-h-14 items-center justify-between gap-2 p-3">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          {title}
          {badge && <StatusBadge tone="info">{badge}</StatusBadge>}
          {!active && <StatusBadge tone="neutral">موقوف</StatusBadge>}
        </p>
        <p className="text-sm text-muted-foreground">{sub}</p>
      </div>
      <div className="flex gap-1">
        <Button size="icon-sm" variant="ghost" aria-label={`تعديل ${title}`} onClick={onEdit}>
          <Pencil />
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label={`حذف ${title}`} onClick={onDelete}>
          <Trash2 className="text-danger" />
        </Button>
      </div>
    </li>
  );
}

function PersonSelect({ id, label, value, people, onChange }: { id: string; label: string; value: string | null; people: Person[]; onChange: (id: string | null) => void }) {
  return (
    <Field id={id} label={label}>
      <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>بدون</SelectItem>
          {people.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function ActiveRow({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-3 rounded-md border px-3">
      <span className="font-medium">نشط</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
