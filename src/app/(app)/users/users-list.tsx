"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Users, X } from "lucide-react";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DepartmentRow, RoleRow, UserRow, UserStatus } from "@/lib/data/admin";
import { formatRelative } from "@/lib/format";
import { BulkEditSheet } from "./bulk-edit-sheet";

export type ListUser = UserRow & { status: UserStatus };

export const STATUS_UI: Record<UserStatus, { tone: "success" | "warning" | "danger"; label: string }> = {
  active: { tone: "success", label: "نشط" },
  locked: { tone: "warning", label: "مقفل" },
  inactive: { tone: "danger", label: "موقوف" },
};

const ALL = "all";

export function UsersList({
  users,
  roles,
  departments,
}: {
  users: ListUser[];
  roles: RoleRow[];
  departments: DepartmentRow[];
}) {
  const router = useRouter();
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
        (!s ||
          u.fullName.toLowerCase().includes(s) ||
          u.username.includes(s) ||
          (u.phone ?? "").includes(s)) &&
        (role === ALL || u.roleId === role) &&
        (dept === ALL || u.departmentId === dept) &&
        (status === ALL || u.status === status),
    );
  }, [users, q, role, dept, status]);

  const allChecked = filtered.length > 0 && filtered.every((u) => selected.has(u.id));
  const toggle = (id: string, v: boolean) =>
    setSelected((prev) => {
      const n = new Set(prev);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });
  const toggleAll = (v: boolean) => setSelected(v ? new Set(filtered.map((u) => u.id)) : new Set());
  const hasFilters = q || role !== ALL || dept !== ALL || status !== ALL;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto]">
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
        <div className="grid grid-cols-3 gap-2 md:contents">
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger className="w-full md:w-44" aria-label="الدور">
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
            <SelectTrigger className="w-full md:w-40" aria-label="القسم">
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
            <SelectTrigger className="w-full md:w-36" aria-label="الحالة">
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
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-lg border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox checked={allChecked} onCheckedChange={(v) => toggleAll(v === true)} aria-label="تحديد الكل" />
                  </TableHead>
                  <TableHead>الاسم</TableHead>
                  <TableHead>اسم المستخدم</TableHead>
                  <TableHead>الدور</TableHead>
                  <TableHead>المدير المباشر</TableHead>
                  <TableHead>القسم</TableHead>
                  <TableHead>الحالة</TableHead>
                  <TableHead>آخر دخول</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((u) => (
                  <TableRow
                    key={u.id}
                    className="cursor-pointer"
                    data-state={selected.has(u.id) ? "selected" : undefined}
                    onClick={() => router.push(`/users/${u.id}`)}
                  >
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selected.has(u.id)}
                        onCheckedChange={(v) => toggle(u.id, v === true)}
                        aria-label={`تحديد ${u.fullName}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      <Link href={`/users/${u.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">
                        {u.fullName}
                      </Link>
                    </TableCell>
                    <TableCell dir="ltr" className="text-end text-muted-foreground">
                      {u.username}
                    </TableCell>
                    <TableCell>{u.roleName}</TableCell>
                    <TableCell>{u.managerName ?? <span className="text-muted-foreground">—</span>}</TableCell>
                    <TableCell>{u.departmentName ?? <span className="text-muted-foreground">—</span>}</TableCell>
                    <TableCell>
                      <StatusBadge tone={STATUS_UI[u.status].tone}>{STATUS_UI[u.status].label}</StatusBadge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {u.lastLoginAt ? formatRelative(u.lastLoginAt) : "لم يدخل بعد"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-3 md:hidden">
            {filtered.map((u) => (
              <li key={u.id} className="flex items-stretch gap-1 rounded-lg border bg-card">
                <label className="flex w-12 shrink-0 items-center justify-center">
                  <Checkbox
                    checked={selected.has(u.id)}
                    onCheckedChange={(v) => toggle(u.id, v === true)}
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
        </>
      )}

      <BulkEditSheet
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        userIds={[...selected]}
        users={users}
        roles={roles}
        onDone={() => {
          setBulkOpen(false);
          setSelected(new Set());
        }}
      />
    </div>
  );
}
