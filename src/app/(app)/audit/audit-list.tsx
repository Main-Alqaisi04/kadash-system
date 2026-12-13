"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FileClock, Undo2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ACTION_LABELS, TABLE_LABELS, type Change } from "@/lib/audit-format";
import { formatDateTime } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { revertAuditAction } from "./actions";

export type AuditItem = {
  id: string;
  at: string;
  action: string;
  table: string;
  tableLabel: string;
  actor: string;
  text: string;
  reason: string | null;
  reverted: boolean;
  changes: Change[];
  blocked: string | null;
};

type Filters = { actor?: string; action?: string; table?: string; from?: string; to?: string; system: boolean };

const ALL = "all";

const actionTone: Record<string, string> = {
  insert: "bg-info/12 text-info",
  update: "bg-warning/14 text-[color-mix(in_oklch,var(--warning),black_25%)] dark:text-warning",
  delete: "bg-danger/12 text-danger",
  revert: "bg-muted text-foreground",
  lock: "bg-danger/12 text-danger",
};

function ActionBadge({ action }: { action: string }) {
  return (
    <span className={cn("inline-flex h-7 items-center rounded-full px-2.5 text-[13px] font-medium whitespace-nowrap", actionTone[action] ?? "bg-muted text-muted-foreground")}>
      {ACTION_LABELS[action] ?? action}
    </span>
  );
}

export function AuditList({
  items,
  filters,
  users,
}: {
  items: AuditItem[];
  filters: Filters;
  users: { id: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [navPending, startNav] = useTransition();
  const [open, setOpen] = useState<AuditItem | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, run] = useAction();

  function setFilter(patch: Partial<Record<keyof Filters, string | undefined>>) {
    const next = new URLSearchParams();
    const merged = { ...filters, system: filters.system ? "1" : undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v && v !== ALL && typeof v === "string") next.set(k, v);
    startNav(() => router.replace(`${pathname}?${next.toString()}`));
  }

  return (
    <div className="space-y-4" aria-busy={navPending}>
      <div className="grid gap-3 rounded-lg border bg-card p-3 md:grid-cols-3 xl:grid-cols-6">
        <div className="space-y-1">
          <Label className="text-sm text-muted-foreground">المستخدم</Label>
          <Select value={filters.actor ?? ALL} onValueChange={(v) => setFilter({ actor: v })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>الكل</SelectItem>
              <SelectItem value="system">النظام</SelectItem>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-sm text-muted-foreground">الفعل</Label>
          <Select value={filters.action ?? ALL} onValueChange={(v) => setFilter({ action: v })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>الكل</SelectItem>
              {Object.entries(ACTION_LABELS).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-sm text-muted-foreground">القسم</Label>
          <Select value={filters.table ?? ALL} onValueChange={(v) => setFilter({ table: v })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>الكل</SelectItem>
              {Object.entries(TABLE_LABELS).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="from" className="text-sm text-muted-foreground">
            من تاريخ
          </Label>
          <Input id="from" type="date" dir="ltr" defaultValue={filters.from} onChange={(e) => setFilter({ from: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="to" className="text-sm text-muted-foreground">
            إلى تاريخ
          </Label>
          <Input id="to" type="date" dir="ltr" defaultValue={filters.to} onChange={(e) => setFilter({ to: e.target.value })} />
        </div>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 self-end">
          <Switch checked={filters.system} onCheckedChange={(v) => setFilter({ system: v ? "1" : undefined })} />
          <span className="text-sm">إظهار تغييرات النظام</span>
        </label>
      </div>

      {items.length === 0 ? (
        <EmptyState icon={FileClock} title="لا توجد تعديلات بهذه الشروط" description="غيّر الفلاتر أو التاريخ." />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-lg border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-40">الوقت</TableHead>
                  <TableHead className="w-36">المستخدم</TableHead>
                  <TableHead className="w-32">الفعل</TableHead>
                  <TableHead className="w-40">القسم</TableHead>
                  <TableHead>ملخص</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((it) => (
                  <TableRow key={it.id} className="cursor-pointer" onClick={() => setOpen(it)}>
                    <TableCell className="text-muted-foreground">{formatDateTime(it.at)}</TableCell>
                    <TableCell>{it.actor}</TableCell>
                    <TableCell>
                      <ActionBadge action={it.action} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">{it.tableLabel}</TableCell>
                    <TableCell className={cn("whitespace-normal", it.reverted && "text-muted-foreground line-through")}>
                      {it.text}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="space-y-2 md:hidden">
            {items.map((it) => (
              <li key={it.id}>
                <button type="button" onClick={() => setOpen(it)} className="block w-full rounded-lg border bg-card p-3 text-start">
                  <div className="flex items-center justify-between gap-2">
                    <ActionBadge action={it.action} />
                    <span className="text-sm text-muted-foreground">{formatDateTime(it.at)}</span>
                  </div>
                  <p className={cn("mt-2", it.reverted && "text-muted-foreground line-through")}>{it.text}</p>
                  <p className="text-sm text-muted-foreground">{it.actor}</p>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">يعرض آخر 200 تعديل. ضيّق الفلاتر للوصول لتعديلات أقدم.</p>
        </>
      )}

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent side="left" className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
          {open && (
            <>
              <SheetHeader className="border-b p-4">
                <SheetTitle className="text-lg">{open.text}</SheetTitle>
                <SheetDescription>
                  {open.actor} · {formatDateTime(open.at)} · {open.tableLabel}
                </SheetDescription>
              </SheetHeader>
              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {open.reason && (
                  <p className="rounded-md border bg-muted/40 p-3">
                    <span className="text-muted-foreground">السبب: </span>
                    {open.reason}
                  </p>
                )}
                {open.changes.length === 0 ? (
                  <p className="text-muted-foreground">لا توجد حقول للعرض.</p>
                ) : (
                  <table className="w-full text-base">
                    <thead>
                      <tr className="border-b text-sm text-muted-foreground">
                        <th className="py-2 text-start font-medium">الحقل</th>
                        <th className="py-2 text-start font-medium">قبل</th>
                        <th className="py-2 text-start font-medium">بعد</th>
                      </tr>
                    </thead>
                    <tbody>
                      {open.changes.map((c) => (
                        <tr key={c.field} className="border-b align-top">
                          <td className="py-2 pe-2 text-muted-foreground">{c.label}</td>
                          <td className="py-2 pe-2 break-all text-danger">{c.before}</td>
                          <td className="py-2 break-all text-success">{c.after}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              <div className="space-y-2 border-t p-4">
                <Button variant="outline" size="block" disabled={!!open.blocked || pending} onClick={() => setConfirm(true)}>
                  <Undo2 className="size-5" />
                  تراجع
                </Button>
                {open.blocked && <p className="text-center text-sm text-muted-foreground">{open.blocked}</p>}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="التراجع عن هذا التعديل؟"
        description={open?.text}
        confirmLabel="تراجع عن التعديل"
        reason={{ label: "سبب التراجع" }}
        pending={pending}
        onConfirm={(reason) =>
          open &&
          run(() => revertAuditAction(open.id, reason), "تم التراجع عن التعديل ✓", () => {
            setConfirm(false);
            setOpen(null);
          })
        }
      />
    </div>
  );
}
