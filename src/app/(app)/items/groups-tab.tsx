"use client";

import { useState } from "react";
import { Check, GitMerge, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/custody/line-picker";
import type { GroupRow, ItemRow, PendingItem } from "@/lib/data/items";
import { formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { approveItemAction, deleteGroupAction, mergeItemsAction, saveGroupAction } from "./actions";

export function GroupsTab({ groups, canEdit }: { groups: GroupRow[]; canEdit: boolean }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [del, setDel] = useState<GroupRow | null>(null);
  const [pending, run] = useAction();
  return (
    <div className="space-y-3">
      <p className="text-muted-foreground">المجموعات تنظّم المواد في قائمة الاختيار (كهرباء، سباكة، دهان…). حذف مجموعة لا يحذف موادها.</p>
      {canEdit && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => saveGroupAction({ name }), "أُضيفت المجموعة ✓", () => setName("")); }}>
          <Input aria-label="اسم المجموعة الجديدة" placeholder="اسم مجموعة جديدة" value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" disabled={pending || !name.trim()}>
            <Plus />
            إضافة
          </Button>
        </form>
      )}
      {!groups.length ? (
        <EmptyState icon={Layers} title="لا توجد مجموعات" />
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {groups.map((g) => (
            <li key={g.id} className="flex items-center gap-2 rounded-lg border bg-card p-3">
              {editing?.id === g.id ? (
                <>
                  <Input aria-label="اسم المجموعة" value={editing.name} onChange={(e) => setEditing({ id: g.id, name: e.target.value })} />
                  <Button size="icon" aria-label="حفظ" disabled={pending} onClick={() => run(() => saveGroupAction(editing), "تم التعديل ✓", () => setEditing(null))}>
                    <Check />
                  </Button>
                </>
              ) : (
                <>
                  <p className="flex-1 font-bold">{g.name}<span className="block text-sm font-normal text-muted-foreground">{formatNumber(g.count)} مادة</span></p>
                  {canEdit && (
                    <>
                      <Button variant="outline" size="icon" aria-label={`تعديل ${g.name}`} onClick={() => setEditing({ id: g.id, name: g.name })}>
                        <Pencil />
                      </Button>
                      <Button variant="outline" size="icon" aria-label={`حذف ${g.name}`} onClick={() => setDel(g)}>
                        <Trash2 className="text-danger" />
                      </Button>
                    </>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title={`حذف مجموعة ${del?.name ?? ""}؟`} description="تبقى موادها بلا مجموعة." confirmLabel="حذف" tone="danger" onConfirm={() => run(() => deleteGroupAction(del!.id), "تم حذف المجموعة ✓", () => setDel(null))} />
    </div>
  );
}

/** مواد جديدة بانتظار مراجعة الأدمن: اعتماد، تغيير الاسم، أو دمج في مادة موجودة (الأرصدة والسجل تنتقل معها). */
export function ReviewTab({ pendingItems, items, canEdit }: { pendingItems: PendingItem[]; items: ItemRow[]; canEdit: boolean }) {
  const [names, setNames] = useState<Record<string, string>>({});
  const [target, setTarget] = useState<Record<string, string>>({});
  const [pending, run] = useAction();
  if (!pendingItems.length) return <EmptyState icon={Check} title="لا توجد مواد بانتظار المراجعة" description="المواد التي يكتبها الموظف في الموقع تظهر هنا." />;
  return (
    <ul className="space-y-3">
      {pendingItems.map((p) => {
        const same = items.filter((i) => i.id !== p.id && i.unitId === p.unitId && i.active);
        return (
          <li key={p.id} className="space-y-3 rounded-lg border border-warning/50 bg-card p-4">
            <p className="font-bold">
              {p.name} <span className="font-normal text-muted-foreground">({p.unitName})</span>
              <span className="block text-sm font-normal text-muted-foreground">أضافها {p.by ?? "—"} · رصيدها الآن {formatNumber(p.balance)}</span>
            </p>
            {canEdit && (
              <div className="grid gap-2 md:grid-cols-[1fr_auto_1fr_auto] md:items-end">
                <Input aria-label="الاسم المعتمد" placeholder="الاسم المعتمد (اختياري)" value={names[p.id] ?? ""} onChange={(e) => setNames((s) => ({ ...s, [p.id]: e.target.value }))} />
                <Button disabled={pending} variant="success" onClick={() => run(() => approveItemAction(p.id, names[p.id] ?? ""), "تم اعتماد المادة ✓")}>
                  <Check />
                  اعتماد
                </Button>
                <select className={selectClass} aria-label="دمج في مادة" value={target[p.id] ?? ""} onChange={(e) => setTarget((s) => ({ ...s, [p.id]: e.target.value }))}>
                  <option value="">دمج في مادة موجودة…</option>
                  {same.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
                <Button disabled={pending || !target[p.id]} variant="outline" onClick={() => run(() => mergeItemsAction(p.id, target[p.id]), "تم الدمج ونُقلت الأرصدة والسجل ✓")}>
                  <GitMerge />
                  دمج
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
