"use client";

import { matchesQuery } from "@/lib/search";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { List, Network, Search, Users, X } from "lucide-react";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DepartmentRow, RoleRow, UserRow, UserStatus } from "@/lib/data/admin";
import { formatRelative } from "@/lib/format";
import type { Kind } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { BulkEditSheet } from "./bulk-edit-sheet";
import { UsersTree } from "./users-tree";

export type ListUser = UserRow & { status: UserStatus };

export const STATUS_UI: Record<UserStatus, { tone: "success" | "warning" | "danger"; label: string }> = {
  active: { tone: "success", label: "نشط" },
  locked: { tone: "warning", label: "مقفل" },
  inactive: { tone: "danger", label: "موقوف" },
};

const ALL = "all";

export type UsersView = "levels" | "tree";

/** حسب المستوى: three sections in this order. */
const LEVELS: { kind: Kind; label: string }[] = [
  { kind: "admin", label: "الإدارة" },
  { kind: "manager", label: "المدراء" },
  { kind: "employee", label: "الموظفون" },
];

export function UsersList({
  users,
  roles,
  departments,
  initialView = "levels",
}: {
  users: ListUser[];
  roles: RoleRow[];
  departments: DepartmentRow[];
  initialView?: UsersView;
}) {
  const [view, setViewState] = useState<UsersView>(initialView);
  function setView(v: UsersView) {
    setViewState(v);
    const url = new URL(window.location.href);
    if (v === "tree") url.searchParams.set("view", "tree");
    else url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
  }
  const [q, setQ] = useState("");
  const [role, setRole] = useState(ALL);
  const [dept, setDept] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return users.filter(
      (u) =>
        (!s || matchesQuery(`${u.fullName} ${u.username} ${u.phone ?? ""}`, s)) &&
        (role === ALL || u.roleIds.includes(role)) &&
        (dept === ALL || u.departmentIds.includes(dept)) &&
        (status === ALL || u.status === status),
    );
  }, [users, q, role, dept, status]);

  const matches = useMemo(() => new Set(filtered.map((u) => u.id)), [filtered]);
  const toggle = (id: string, v: boolean) =>
    setSelected((prev) => {
      const n = new Set(prev);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });
  const toggleMany = (ids: string[], v: boolean) =>
    setSelected((prev) => {
      const n = new Set(prev);
      ids.forEach((id) => (v ? n.add(id) : n.delete(id)));
      return n;
    });
  const hasFilters = q || role !== ALL || dept !== ALL || status !== ALL;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="grid gap-3 xl:grid-cols-[1fr_auto_auto_auto_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ابحث بالاسم أو اسم المستخدم أو الهاتف"
            aria-label="بحث"
            className="ps-10"
          />
        </div>
        <div className="grid grid-cols-3 gap-2 xl:contents">
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger className="w-full xl:w-44" aria-label="الدور">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>كل الأدوار</SelectItem>
              {roles.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name_ar}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={dept} onValueChange={setDept}>
            <SelectTrigger className="w-full xl:w-40" aria-label="القسم">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>كل الأقسام</SelectItem>
              {departments.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-full xl:w-36" aria-label="الحالة">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>كل الحالات</SelectItem>
              <SelectItem value="active">نشط</SelectItem>
              <SelectItem value="inactive">موقوف</SelectItem>
              <SelectItem value="locked">مقفل</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div role="radiogroup" aria-label="طريقة العرض" className="flex rounded-md border bg-card p-0.5">
          {(
            [
              ["levels", "حسب المستوى", List],
              ["tree", "شجرة", Network],
            ] as const
          ).map(([v, label, Icon]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={view === v}
              onClick={() => setView(v)}
              className={cn(
                "flex h-11 flex-1 items-center justify-center gap-2 rounded-[8px] px-3 text-sm font-medium md:h-[38px]",
                view === v ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted",
              )}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Selection bar */}
      {selected.size > 0 && (
        <div className="sticky top-14 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary-soft p-2 md:top-16">
          <span className="px-2 font-medium text-primary">تم تحديد {selected.size}</span>
          <Button onClick={() => setBulkOpen(true)}>تعديل جماعي ({selected.size})</Button>
          <Button variant="outline" onClick={() => setSelected(new Set())}>
            <X className="size-4" />
            إلغاء التحديد
          </Button>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={hasFilters ? "لا يوجد مستخدم بهذه الشروط" : "لا يوجد مستخدمون بعد"}
          description={hasFilters ? "غيّر البحث أو الفلاتر." : "أضف أول مستخدم من زر إضافة مستخدم."}
        />
      ) : view === "tree" ? (
        <UsersTree users={users} matches={matches} filtering={!!hasFilters} selected={selected} onToggle={toggle} />
      ) : (
        LEVELS.map(({ kind, label }) => {
          const list = filtered.filter((u) => u.kind === kind);
          if (!list.length) return null;
          return (
            <section key={kind} aria-labelledby={`level-${kind}`} className="space-y-2">
              <h2 id={`level-${kind}`} className="flex items-center gap-2 text-lg font-bold">
                {label}
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-sm font-medium text-muted-foreground">
                  {list.length}
                </span>
              </h2>
              <UsersTable users={list} selected={selected} onToggle={toggle} onToggleMany={toggleMany} label={label} />
              <UserCards users={list} selected={selected} onToggle={toggle} />
            </section>
          );
        })
      )}

      <BulkEditSheet
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        userIds={[...selected]}
        users={users}
        roles={roles}
        departments={departments}
        onDone={() => {
          setBulkOpen(false);
          setSelected(new Set());
        }}
      />
    </div>
  );
}

type RowsProps = {
  users: ListUser[];
  selected: Set<string>;
  onToggle: (id: string, v: boolean) => void;
};

/** Desktop table for one section. */
function UsersTable({
  users,
  selected,
  onToggle,
  onToggleMany,
  label,
}: RowsProps & { onToggleMany: (ids: string[], v: boolean) => void; label: string }) {
  const router = useRouter();
  const allChecked = users.every((u) => selected.has(u.id));
  return (
    <div className="hidden overflow-hidden rounded-lg border bg-card md:block">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">
              <Checkbox
                checked={allChecked}
                onCheckedChange={(v) => onToggleMany(users.map((u) => u.id), v === true)}
                aria-label={`تحديد كل ${label}`}
              />
            </TableHead>
            <TableHead className="w-[18%]">الاسم</TableHead>
            <TableHead className="w-[13%]">اسم المستخدم</TableHead>
            <TableHead className="w-[13%]">الدور</TableHead>
            <TableHead className="w-[15%]">المدراء المباشرون</TableHead>
            <TableHead className="w-[12%]">القسم</TableHead>
            <TableHead className="w-[10%]">الحالة</TableHead>
            <TableHead>آخر دخول</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((u) => (
            <TableRow
              key={u.id}
              className="cursor-pointer"
              data-state={selected.has(u.id) ? "selected" : undefined}
              onClick={() => router.push(`/users/${u.id}`)}
            >
              <TableCell onClick={(e) => e.stopPropagation()}>
                <Checkbox
                  checked={selected.has(u.id)}
                  onCheckedChange={(v) => onToggle(u.id, v === true)}
                  aria-label={`تحديد ${u.fullName}`}
                />
              </TableCell>
              <TableCell className="truncate font-medium">
                <Link href={`/users/${u.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">
                  {u.fullName}
                </Link>
              </TableCell>
              <TableCell dir="ltr" className="truncate text-end text-muted-foreground">
                {u.username}
              </TableCell>
              <TableCell className="truncate">{u.roleName}</TableCell>
              <TableCell className="truncate">{u.managerName ?? <span className="text-muted-foreground">—</span>}</TableCell>
              <TableCell className="truncate">{u.departmentName ?? <span className="text-muted-foreground">—</span>}</TableCell>
              <TableCell>
                <StatusBadge tone={STATUS_UI[u.status].tone}>{STATUS_UI[u.status].label}</StatusBadge>
              </TableCell>
              <TableCell className="truncate text-muted-foreground">
                {u.lastLoginAt ? formatRelative(u.lastLoginAt) : "لم يدخل بعد"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Mobile cards for one section. */
function UserCards({ users, selected, onToggle }: RowsProps) {
  return (
    <ul className="space-y-3 md:hidden">
      {users.map((u) => (
        <li key={u.id} className="flex items-stretch gap-1 rounded-lg border bg-card">
          <label className="flex w-12 shrink-0 items-center justify-center">
            <Checkbox
              checked={selected.has(u.id)}
              onCheckedChange={(v) => onToggle(u.id, v === true)}
              aria-label={`تحديد ${u.fullName}`}
            />
          </label>
          <Link href={`/users/${u.id}`} className="block min-w-0 flex-1 py-3 pe-3">
            <div className="flex items-start justify-between gap-2">
              <p className="truncate text-lg font-bold">{u.fullName}</p>
              <StatusBadge tone={STATUS_UI[u.status].tone}>{STATUS_UI[u.status].label}</StatusBadge>
            </div>
            <p className="text-sm text-muted-foreground">
              {u.roleName}
              {u.departmentName ? ` · ${u.departmentName}` : ""}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              <span dir="ltr">{u.username}</span>
              {u.managerName ? ` · المدير: ${u.managerName}` : ""}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
