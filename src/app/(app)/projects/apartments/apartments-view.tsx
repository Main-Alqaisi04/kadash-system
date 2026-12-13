"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Home, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { ApartmentTypeRow } from "@/lib/data/projects";
import { formatNumber } from "@/lib/format";
import { APARTMENT_STATUS_UI, type ApartmentStatus } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { deleteApartmentTypeAction, saveApartmentTypeAction } from "../actions";

export type FlatApartment = {
  id: string;
  number: string;
  status: ApartmentStatus;
  typeId: string | null;
  typeName: string | null;
  floor: number;
  building: string;
  projectId: string;
  projectName: string;
};

const ALL = "all";

export function ApartmentsView({
  rows,
  projects,
  types,
  canEdit,
  initialTab,
}: {
  rows: FlatApartment[];
  projects: { id: string; name: string }[];
  types: ApartmentTypeRow[];
  canEdit: boolean;
  initialTab: string;
}) {
  const [tab, setTab] = useState(initialTab);
  const [project, setProject] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [status, setStatus] = useState(ALL);

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (project === ALL || r.projectId === project) &&
          (type === ALL || (type === "none" ? !r.typeId : r.typeId === type)) &&
          (status === ALL || r.status === status),
      ),
    [rows, project, type, status],
  );

  return (
    <Tabs
      value={tab}
      onValueChange={(t) => {
        setTab(t);
        const url = new URL(window.location.href);
        url.searchParams.set("tab", t);
        window.history.replaceState(null, "", url);
      }}
      className="gap-4"
    >
      <TabsList>
        <TabsTrigger value="list" className="px-3">
          الشقق
        </TabsTrigger>
        <TabsTrigger value="types" className="px-3">
          نماذج الشقق
        </TabsTrigger>
      </TabsList>

      <TabsContent value="list" className="space-y-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 md:flex">
          <FilterSelect label="المشروع" value={project} onChange={setProject} all="كل المشاريع" options={projects.map((p) => [p.id, p.name])} />
          <FilterSelect
            label="النموذج"
            value={type}
            onChange={setType}
            all="كل النماذج"
            options={[["none", "بدون نموذج"], ...types.map((t) => [t.id, t.name] as [string, string])]}
          />
          <FilterSelect
            label="الحالة"
            value={status}
            onChange={setStatus}
            all="كل الحالات"
            options={(Object.keys(APARTMENT_STATUS_UI) as ApartmentStatus[]).map((k) => [k, APARTMENT_STATUS_UI[k].label])}
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Home}
            title={rows.length ? "لا توجد شقق تطابق الفلاتر" : "لا توجد شقق بعد"}
            description={rows.length ? undefined : "أضف الشقق من صفحة المشروع ← الهيكل."}
          />
        ) : (
          <>
            <div className="hidden rounded-lg border bg-card md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>المشروع</TableHead>
                    <TableHead>المبنى</TableHead>
                    <TableHead>الطابق</TableHead>
                    <TableHead>الشقة</TableHead>
                    <TableHead>النموذج</TableHead>
                    <TableHead>الحالة</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Link href={`/projects/${r.projectId}`} className="font-medium text-primary hover:underline">
                          {r.projectName}
                        </Link>
                      </TableCell>
                      <TableCell>{r.building}</TableCell>
                      <TableCell className="tabular-nums">{r.floor}</TableCell>
                      <TableCell className="font-bold tabular-nums">{r.number}</TableCell>
                      <TableCell>{r.typeName ?? "—"}</TableCell>
                      <TableCell>
                        <StatusBadge tone={APARTMENT_STATUS_UI[r.status].tone}>{APARTMENT_STATUS_UI[r.status].label}</StatusBadge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="space-y-2 md:hidden">
              {filtered.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg border bg-card p-3">
                  <div>
                    <p className="font-bold">
                      شقة {r.number} · {r.projectName}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {r.building} · الطابق {r.floor} · {r.typeName ?? "بدون نموذج"}
                    </p>
                  </div>
                  <StatusBadge tone={APARTMENT_STATUS_UI[r.status].tone}>{APARTMENT_STATUS_UI[r.status].label}</StatusBadge>
                </li>
              ))}
            </ul>
          </>
        )}
      </TabsContent>

      <TabsContent value="types">
        <TypesTab types={types} rows={rows} canEdit={canEdit} />
      </TabsContent>
    </Tabs>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  all,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  all: string;
  options: [string, string][];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full md:w-44" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{all}</SelectItem>
        {options.map(([k, l]) => (
          <SelectItem key={k} value={k}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type TypeForm = { id?: string; name: string; area: string; rooms: string; notes: string };

function TypesTab({ types, rows, canEdit }: { types: ApartmentTypeRow[]; rows: FlatApartment[]; canEdit: boolean }) {
  const [form, setForm] = useState<TypeForm | null>(null);
  const [del, setDel] = useState<ApartmentTypeRow | null>(null);
  const [pending, run] = useAction();
  const used = (id: string) => rows.filter((r) => r.typeId === id).length;

  return (
    <div className="space-y-3">
      {canEdit && (
        <Button onClick={() => setForm({ name: "", area: "", rooms: "", notes: "" })}>
          <Plus />
          إضافة نموذج
        </Button>
      )}
      {types.length === 0 ? (
        <EmptyState icon={Home} title="لا توجد نماذج شقق" description="النموذج يجمع الشقق المتشابهة (المساحة والغرف) لضوابط المواد في المرحلة 5." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {types.map((t) => (
            <li key={t.id} className="flex items-start justify-between gap-2 rounded-lg border bg-card p-4">
              <div>
                <p className="text-lg font-bold">{t.name}</p>
                <p className="text-muted-foreground">
                  {t.area ? `${formatNumber(t.area)} م²` : "بدون مساحة"} · {t.rooms ?? "—"} غرف · {used(t.id)} شقة
                </p>
                {t.notes && <p className="mt-1 text-sm">{t.notes}</p>}
              </div>
              {canEdit && (
                <div className="flex gap-1">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`تعديل ${t.name}`}
                    onClick={() =>
                      setForm({ id: t.id, name: t.name, area: t.area ? String(t.area) : "", rooms: t.rooms ? String(t.rooms) : "", notes: t.notes ?? "" })
                    }
                  >
                    <Pencil />
                  </Button>
                  {used(t.id) === 0 && (
                    <Button size="icon-sm" variant="ghost" aria-label={`حذف ${t.name}`} onClick={() => setDel(t)}>
                      <Trash2 className="text-danger" />
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {form && (
        <FormSheet
          open
          onOpenChange={(o) => !o && setForm(null)}
          title={form.id ? `تعديل ${form.name}` : "إضافة نموذج شقة"}
          pending={pending}
          onSubmit={() => run(() => saveApartmentTypeAction(form), "تم حفظ النموذج", () => setForm(null))}
        >
          <Field id="t-name" label="اسم النموذج" required>
            <Input id="t-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="نموذج أ" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="t-area" label="المساحة (م²)">
              <Input id="t-area" inputMode="decimal" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
            </Field>
            <Field id="t-rooms" label="عدد الغرف">
              <Input id="t-rooms" inputMode="numeric" value={form.rooms} onChange={(e) => setForm({ ...form, rooms: e.target.value })} />
            </Field>
          </div>
          <Field id="t-notes" label="ملاحظات">
            <Textarea id="t-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </FormSheet>
      )}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={`حذف ${del?.name ?? ""}؟`}
        confirmLabel="حذف النموذج"
        pending={pending}
        onConfirm={() => del && run(() => deleteApartmentTypeAction(del.id), "تم حذف النموذج", () => setDel(null))}
      />
    </div>
  );
}
