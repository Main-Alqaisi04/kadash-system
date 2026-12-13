"use client";

import { useMemo, useState } from "react";
import { Hammer, Plus, Search, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI, ITEM_CLASS_UI, type ItemClass } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { addToolAction, deleteToolAction, type ToolInput } from "../items/actions";

export type ToolRow = {
  itemId: string;
  name: string;
  itemClass: ItemClass;
  unit: string;
  people: number;
  contractors: number;
  warehouse: number;
  bad: number;
};
export type SerialTool = { id: string; serialNo: string; condition: "new" | "used" | "damaged" | "lost"; notes: string | null; itemName: string };

const METER = "متر";

export function ToolsView({
  rows,
  serials,
  toolItems,
  canEdit,
  initialTab,
}: {
  rows: ToolRow[];
  serials: SerialTool[];
  toolItems: { id: string; name: string }[];
  canEdit: boolean;
  initialTab: string;
}) {
  const [tab, setTab] = useState(initialTab);
  const [q, setQ] = useState("");
  const [cls, setCls] = useState<"all" | ItemClass>("all");
  const filtered = rows.filter((r) => (!q.trim() || r.name.includes(q.trim())) && (cls === "all" || r.itemClass === cls));

  // pieces and meters are never added together
  const totals = useMemo(() => {
    const t = { handed: 0, warehouse: 0, bad: 0, meters: 0 };
    for (const r of rows) {
      if (r.unit === METER) t.meters += r.people + r.contractors + r.warehouse + r.bad;
      else {
        t.handed += r.people + r.contractors;
        t.warehouse += r.warehouse;
        t.bad += r.bad;
      }
    }
    return t;
  }, [rows]);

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
        <TabsTrigger value="stock" className="px-3">
          الأرصدة
        </TabsTrigger>
        <TabsTrigger value="serials" className="px-3">
          بأرقام تسلسلية
        </TabsTrigger>
      </TabsList>

      <TabsContent value="stock" className="space-y-4">
        <dl className="grid grid-cols-3 gap-2">
          {[
            ["مسلَّمة", totals.handed, "text-info"],
            ["في المستودع", totals.warehouse, "text-success"],
            ["تالفة/مفقودة", totals.bad, "text-danger"],
          ].map(([l, v, c]) => (
            <div key={l as string} className="rounded-lg border bg-card p-3 text-center">
              <dd className={`text-2xl font-bold tabular-nums ${c}`}>{formatNumber(v as number)}</dd>
              <dt className="text-sm text-muted-foreground">{l} (قطعة)</dt>
            </div>
          ))}
        </dl>
        {totals.meters > 0 && (
          <p className="text-sm text-muted-foreground">+ {formatNumber(totals.meters)} متر (لا تُجمع مع القطع)</p>
        )}

        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم المادة" aria-label="بحث" className="ps-10" />
          </div>
          <Select value={cls} onValueChange={(v) => setCls(v as typeof cls)}>
            <SelectTrigger className="w-full sm:w-36" aria-label="النوع">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">العدة والأصول</SelectItem>
              <SelectItem value="tool">العدة فقط</SelectItem>
              <SelectItem value="asset">الأصول فقط</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={Hammer} title={rows.length ? "لا توجد نتائج" : "لا توجد عدة أو أصول في العهدة بعد"} />
        ) : (
          <>
            <div className="hidden rounded-lg border bg-card md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>المادة</TableHead>
                    <TableHead>النوع</TableHead>
                    <TableHead>عند الموظفين</TableHead>
                    <TableHead>عند المقاولين</TableHead>
                    <TableHead>في المستودع</TableHead>
                    <TableHead>تالفة/مفقودة</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((r) => (
                    <TableRow key={r.itemId}>
                      <TableCell className="max-w-80 font-medium whitespace-normal">{r.name}</TableCell>
                      <TableCell>
                        <StatusBadge tone={ITEM_CLASS_UI[r.itemClass].tone}>{ITEM_CLASS_UI[r.itemClass].label}</StatusBadge>
                      </TableCell>
                      {[r.people, r.contractors, r.warehouse, r.bad].map((n, i) => (
                        <TableCell key={i} className={`tabular-nums ${i === 3 && n ? "font-bold text-danger" : ""}`}>
                          {n ? `${formatNumber(n)} ${r.unit}` : "—"}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="space-y-2 md:hidden">
              {filtered.map((r) => (
                <li key={r.itemId} className="rounded-lg border bg-card p-3">
                  <p className="font-medium">{r.name}</p>
                  <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
                    {[
                      ["الموظفون", r.people],
                      ["المقاولون", r.contractors],
                      ["المستودع", r.warehouse],
                      ["تالفة/مفقودة", r.bad],
                    ].map(([l, n]) => (
                      <div key={l as string} className="flex gap-1">
                        <dt className="text-muted-foreground">{l}:</dt>
                        <dd className="font-bold tabular-nums">{n ? `${formatNumber(n as number)} ${r.unit}` : "—"}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}
      </TabsContent>

      <TabsContent value="serials">
        <SerialsTab serials={serials} toolItems={toolItems} canEdit={canEdit} />
      </TabsContent>
    </Tabs>
  );
}

function SerialsTab({ serials, toolItems, canEdit }: { serials: SerialTool[]; toolItems: { id: string; name: string }[]; canEdit: boolean }) {
  const [form, setForm] = useState<ToolInput | null>(null);
  const [del, setDel] = useState<SerialTool | null>(null);
  const [pending, run] = useAction();
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">للعدة الثمينة التي لها رقم تسلسلي (مثل الصواريخ والمكنات). باقي العدة تُعدّ بالكمية.</p>
      {canEdit && (
        <Button onClick={() => setForm({ itemId: "", serialNo: "", condition: "new", notes: "" })} disabled={!toolItems.length}>
          <Plus />
          إضافة عدة برقم تسلسلي
        </Button>
      )}
      {serials.length === 0 ? (
        <EmptyState icon={Hammer} title="لا توجد عدة مسجلة بأرقام تسلسلية" />
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {serials.map((s) => (
            <li key={s.id} className="flex min-h-14 items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <p className="font-medium">{s.itemName}</p>
                <p className="text-sm text-muted-foreground" dir="ltr">
                  {s.serialNo}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge tone={CONDITION_UI[s.condition].tone}>{CONDITION_UI[s.condition].label}</StatusBadge>
                {canEdit && (
                  <Button size="icon-sm" variant="ghost" aria-label={`حذف ${s.serialNo}`} onClick={() => setDel(s)}>
                    <Trash2 className="text-danger" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {form && (
        <FormSheet
          open
          onOpenChange={(o) => !o && setForm(null)}
          title="إضافة عدة برقم تسلسلي"
          pending={pending}
          onSubmit={() => run(() => addToolAction(form), "تمت إضافة العدة", () => setForm(null))}
        >
          <Field id="s-item" label="المادة" required>
            <Select value={form.itemId} onValueChange={(v) => setForm({ ...form, itemId: v })}>
              <SelectTrigger id="s-item" className="w-full">
                <SelectValue placeholder="اختر من العدة والأصول" />
              </SelectTrigger>
              <SelectContent>
                {toolItems.map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="s-serial" label="الرقم التسلسلي" required>
            <Input id="s-serial" dir="ltr" value={form.serialNo} onChange={(e) => setForm({ ...form, serialNo: e.target.value })} />
          </Field>
          <Field id="s-cond" label="الحالة">
            <Select value={form.condition} onValueChange={(v) => setForm({ ...form, condition: v as ToolInput["condition"] })}>
              <SelectTrigger id="s-cond" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(CONDITION_UI) as ToolInput["condition"][]).map((c) => (
                  <SelectItem key={c} value={c}>
                    {CONDITION_UI[c].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="s-notes" label="ملاحظات">
            <Input id="s-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </FormSheet>
      )}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={`حذف ${del?.serialNo ?? ""}؟`}
        confirmLabel="حذف"
        pending={pending}
        onConfirm={() => del && run(() => deleteToolAction(del.id), "تم الحذف", () => setDel(null))}
      />
    </div>
  );
}
