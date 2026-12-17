"use client";

import { matchesQuery } from "@/lib/search";
import { useMemo, useState } from "react";
import Link from "next/link";
import { FileDown, FileUp, PackageOpen, Plus, Search, X } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { GroupRow, ItemRow, PendingItem, UnitFull } from "@/lib/data/items";
import { downloadXlsx } from "@/lib/excel";
import { formatNumber } from "@/lib/format";
import { ITEM_CLASS_UI, type ItemClass } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { setItemsActiveAction, setItemsClassAction, setItemsGroupAction } from "./actions";
import { ItemSheet } from "./item-sheet";
import { GroupsTab, ReviewTab } from "./groups-tab";
import { KitsTab } from "./kits-tab";
import type { Kit } from "@/lib/data/picker";
import { UnitsTab } from "./units-tab";

const ALL = "all";
const CLASSES = Object.keys(ITEM_CLASS_UI) as ItemClass[];

export function ItemsView({
  items,
  units,
  groups,
  pendingItems,
  kits,
  isAdmin,
  canEdit,
  canExport,
  prices,
  initialTab,
  initialEdit = null,
}: {
  items: ItemRow[];
  units: UnitFull[];
  groups: GroupRow[];
  pendingItems: PendingItem[];
  kits: Kit[];
  isAdmin: boolean;
  canEdit: boolean;
  canExport: boolean;
  prices: boolean;
  initialTab: string;
  initialEdit?: string | null;
}) {
  const [tab, setTab] = useState(initialTab);
  const [q, setQ] = useState("");
  const [cls, setCls] = useState(ALL);
  const [cat, setCat] = useState(ALL);
  const [unit, setUnit] = useState(ALL);
  const [active, setActive] = useState("active");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState<ItemRow | "new" | null>(() => items.find((i) => i.id === initialEdit) ?? null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [pending, run] = useAction();

  const categories = useMemo(() => [...new Set(items.map((i) => i.category).filter(Boolean) as string[])].sort(), [items]);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter(
      (i) =>
        (!s || matchesQuery(`${i.name} ${i.code} ${i.category ?? ""}`, s)) &&
        (cls === ALL || i.itemClass === cls) &&
        (cat === ALL || i.category === cat) &&
        (unit === ALL || i.unitId === unit) &&
        (active === ALL || (active === "active") === i.active),
    );
  }, [items, q, cls, cat, unit, active]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of items) if (i.active) c[i.itemClass] = (c[i.itemClass] ?? 0) + 1;
    return c;
  }, [items]);

  const ids = [...selected].filter((id) => filtered.some((i) => i.id === id));
  const allChecked = filtered.length > 0 && filtered.every((i) => selected.has(i.id));
  const toggle = (id: string, v: boolean) =>
    setSelected((p) => {
      const n = new Set(p);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });
  const hasFilters = q || cls !== ALL || cat !== ALL || unit !== ALL || active !== "active";

  function exportXlsx() {
    downloadXlsx(`المواد-${new Date().toISOString().slice(0, 10)}.xlsx`, [
      {
        name: "المواد",
        widths: [12, 40, 10, 16, 8, 12, 12, 10, 8],
        rows: [
          ["الرمز", "الاسم", "النوع", "المجموعة", "الوحدة", "الشكل", "المقاس", "الرصيد", "نشط"],
          ...filtered.map((i) => [
            i.code,
            i.name,
            ITEM_CLASS_UI[i.itemClass].label,
            i.category,
            i.unitName,
            i.shape,
            i.size,
            i.balance,
            i.active ? "نعم" : "لا",
          ]),
        ],
      },
    ]);
  }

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
        <TabsTrigger value="items" className="px-3">
          المواد
        </TabsTrigger>
        <TabsTrigger value="groups" className="px-3">
          المجموعات
        </TabsTrigger>
        <TabsTrigger value="kits" className="px-3">
          قوائم جاهزة
        </TabsTrigger>
        <TabsTrigger value="review" className="px-3">
          بانتظار المراجعة{pendingItems.length ? ` (${pendingItems.length})` : ""}
        </TabsTrigger>
        <TabsTrigger value="units" className="px-3">
          الوحدات
        </TabsTrigger>
      </TabsList>

      <TabsContent value="items" className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <>
              <Button onClick={() => setSheet("new")}>
                <Plus />
                إضافة مادة
              </Button>
              <Link href="/opening" className={buttonVariants({ variant: "outline" })}>
                <FileUp />
                استيراد من Excel
              </Link>
            </>
          )}
          {canExport && (
            <Button variant="outline" onClick={exportXlsx} disabled={!filtered.length}>
              <FileDown />
              تصدير Excel
            </Button>
          )}
        </div>
        {canEdit && <p className="text-sm text-muted-foreground">«استيراد من Excel»: ارفع ملفاً جاهزاً (وفيها قالب فارغ تعبّئه) وتُنشأ المواد وأرصدتها.</p>}

        <div className="flex flex-wrap gap-2 text-sm">
          {CLASSES.map((c) => (
            <StatusBadge key={c} tone={ITEM_CLASS_UI[c].tone}>
              {ITEM_CLASS_UI[c].label}: {counts[c] ?? 0}
            </StatusBadge>
          ))}
        </div>

        <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الرمز أو المجموعة" aria-label="بحث" className="ps-10" />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex">
            <Filter label="النوع" value={cls} onChange={setCls} all="كل الأنواع" options={CLASSES.map((c) => [c, ITEM_CLASS_UI[c].label])} />
            <Filter label="المجموعة" value={cat} onChange={setCat} all="كل المجموعات" options={categories.map((c) => [c, c])} />
            <Filter label="الوحدة" value={unit} onChange={setUnit} all="كل الوحدات" options={units.map((u) => [u.id, u.name])} />
            <Filter
              label="الحالة"
              value={active}
              onChange={setActive}
              all="الكل"
              options={[
                ["active", "النشطة"],
                ["inactive", "الموقوفة"],
              ]}
            />
          </div>
        </div>

        {canEdit && ids.length > 0 && (
          <div className="sticky top-[76px] z-20 flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-primary-soft p-2 shadow-sm">
            <span className="px-2 font-medium">{ids.length} محددة</span>
            <Select
              value=""
              onValueChange={(c) =>
                run(() => setItemsClassAction(ids, c as ItemClass), (n) => `تم تغيير نوع ${n} مادة إلى ${ITEM_CLASS_UI[c as ItemClass].label}`, () => setSelected(new Set()))
              }
            >
              <SelectTrigger className="w-44 bg-card" aria-label="تغيير النوع إلى" disabled={pending}>
                <SelectValue placeholder="تغيير النوع إلى…" />
              </SelectTrigger>
              <SelectContent>
                {CLASSES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {ITEM_CLASS_UI[c].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value="" onValueChange={(g) => run(() => setItemsGroupAction(ids, g), (n) => `تم تغيير مجموعة ${n} مادة إلى ${g}`, () => setSelected(new Set()))}>
              <SelectTrigger className="w-44 bg-card" aria-label="تغيير المجموعة إلى" disabled={pending}>
                <SelectValue placeholder="تغيير المجموعة إلى…" />
              </SelectTrigger>
              <SelectContent>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.name}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {active === "inactive" ? (
              <Button
                variant="success"
                disabled={pending}
                onClick={() => run(() => setItemsActiveAction(ids, true), (n) => `تم تفعيل ${n} مادة`, () => setSelected(new Set()))}
              >
                تفعيل
              </Button>
            ) : (
              <Button variant="destructive" disabled={pending} onClick={() => setConfirmOff(true)}>
                إيقاف
              </Button>
            )}
            <Button variant="ghost" onClick={() => setSelected(new Set())}>
              <X />
              إلغاء التحديد
            </Button>
          </div>
        )}

        {filtered.length === 0 ? (
          <EmptyState
            icon={PackageOpen}
            title={items.length ? "لا توجد مواد تطابق البحث" : "لا توجد مواد بعد"}
            description={items.length ? undefined : "أضف مادة، أو استورد قالب Excel، أو استورد الرصيد الافتتاحي."}
          >
            {hasFilters && (
              <Button
                variant="outline"
                onClick={() => {
                  setQ("");
                  setCls(ALL);
                  setCat(ALL);
                  setUnit(ALL);
                  setActive("active");
                }}
              >
                مسح الفلاتر
              </Button>
            )}
          </EmptyState>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{filtered.length} مادة</p>
            <div className="hidden rounded-lg border bg-card md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canEdit && (
                      <TableHead className="w-12">
                        <Checkbox
                          aria-label="تحديد الكل"
                          checked={allChecked}
                          onCheckedChange={(v) => setSelected(v ? new Set(filtered.map((i) => i.id)) : new Set())}
                        />
                      </TableHead>
                    )}
                    <TableHead>الرمز</TableHead>
                    <TableHead>الاسم</TableHead>
                    <TableHead>النوع</TableHead>
                    <TableHead>المجموعة</TableHead>
                    <TableHead>الوحدة</TableHead>
                    <TableHead>الرصيد</TableHead>
                    <TableHead>الحالة</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((i) => (
                    <TableRow key={i.id} className="cursor-pointer" onClick={() => setSheet(i)}>
                      {canEdit && (
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <Checkbox aria-label={`تحديد ${i.name}`} checked={selected.has(i.id)} onCheckedChange={(v) => toggle(i.id, !!v)} />
                        </TableCell>
                      )}
                      <TableCell className="text-sm text-muted-foreground tabular-nums" dir="ltr">
                        {i.code}
                      </TableCell>
                      <TableCell className="max-w-80 font-medium whitespace-normal">{i.name}</TableCell>
                      <TableCell>
                        <StatusBadge tone={ITEM_CLASS_UI[i.itemClass].tone}>{ITEM_CLASS_UI[i.itemClass].label}</StatusBadge>
                      </TableCell>
                      <TableCell>{i.category ?? "—"}</TableCell>
                      <TableCell>{i.unitName}</TableCell>
                      <TableCell className="font-bold tabular-nums">{formatNumber(i.balance)}</TableCell>
                      <TableCell>
                        <StatusBadge tone={i.active ? "success" : "neutral"}>{i.active ? "نشطة" : "موقوفة"}</StatusBadge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="space-y-2 md:hidden">
              {filtered.map((i) => (
                <li key={i.id} className="flex items-stretch gap-1 rounded-lg border bg-card">
                  {canEdit && (
                    <label className="flex w-12 shrink-0 items-center justify-center">
                      <Checkbox aria-label={`تحديد ${i.name}`} checked={selected.has(i.id)} onCheckedChange={(v) => toggle(i.id, !!v)} />
                    </label>
                  )}
                  <button type="button" onClick={() => setSheet(i)} className="min-w-0 flex-1 p-3 text-start">
                    <p className="font-medium">{i.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      <StatusBadge tone={ITEM_CLASS_UI[i.itemClass].tone}>{ITEM_CLASS_UI[i.itemClass].label}</StatusBadge>
                      <span className="font-bold text-foreground tabular-nums">
                        {formatNumber(i.balance)} {i.unitName}
                      </span>
                      {!i.active && <StatusBadge tone="neutral">موقوفة</StatusBadge>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </TabsContent>

      <TabsContent value="groups">
        <GroupsTab groups={groups} canEdit={canEdit} />
      </TabsContent>
      <TabsContent value="kits">
        <KitsTab kits={kits} items={items} isAdmin={isAdmin} />
      </TabsContent>
      <TabsContent value="review">
        <ReviewTab pendingItems={pendingItems} items={items} canEdit={canEdit} />
      </TabsContent>
      <TabsContent value="units">
        <UnitsTab units={units} canEdit={canEdit} />
      </TabsContent>

      {sheet && (
        <ItemSheet
          item={sheet === "new" ? null : sheet}
          units={units}
          categories={categories}
          canEdit={canEdit}
          prices={prices}
          onClose={() => setSheet(null)}
        />
      )}
      <ConfirmDialog
        open={confirmOff}
        onOpenChange={setConfirmOff}
        title={`إيقاف ${ids.length} مادة؟`}
        description="المادة الموقوفة لا تظهر عند التسليم والطلب، وتبقى أرصدتها وحركاتها كما هي."
        confirmLabel="إيقاف المواد"
        pending={pending}
        onConfirm={() =>
          run(() => setItemsActiveAction(ids, false), (n) => `تم إيقاف ${n} مادة`, () => {
            setSelected(new Set());
            setConfirmOff(false);
          })
        }
      />
    </Tabs>
  );
}

function Filter({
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
      <SelectTrigger className="w-full lg:w-36" aria-label={label}>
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
