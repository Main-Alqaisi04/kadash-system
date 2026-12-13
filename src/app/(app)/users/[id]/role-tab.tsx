"use client";

import { useState } from "react";
import Link from "next/link";
import { UserSelect, type PickUser } from "@/components/admin/user-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DepartmentRow, RoleRow } from "@/lib/data/admin";
import { useAction } from "@/lib/use-action";
import { updateRoleLineAction } from "../actions";
import type { ListUser } from "../users-list";
import type { TeamMember } from "./user-profile";

export function RoleTab({
  user,
  roles,
  departments,
  managers,
  team,
}: {
  user: ListUser;
  roles: RoleRow[];
  departments: DepartmentRow[];
  managers: PickUser[];
  team: TeamMember[];
}) {
  const [roleId, setRoleId] = useState(user.roleId);
  const [managerId, setManagerId] = useState<string | null>(user.managerId);
  const [departmentId, setDepartmentId] = useState(user.departmentId ?? "none");
  const [pending, run] = useAction();

  function save(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => updateRoleLineAction(user.id, { roleId, managerId, departmentId: departmentId === "none" ? null : departmentId }),
      "تم حفظ الدور والتسلسل ✓",
    );
  }

  const direct = team.filter((t) => t.direct);
  const indirect = team.filter((t) => !t.direct);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>الدور والتسلسل</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-2">
              <Label className="text-base">الدور</Label>
              <Select value={roleId} onValueChange={setRoleId}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name_ar}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[13px] text-muted-foreground">
                الواجهات والصلاحيات الافتراضية تتبع الدور، والاستثناءات الفردية تبقى.
              </p>
            </div>
            <div className="space-y-2">
              <Label className="text-base">المدير المباشر</Label>
              <UserSelect users={managers} value={managerId} onChange={setManagerId} none="بدون مدير" />
              <p className="text-[13px] text-muted-foreground">لا تظهر هنا أسماء فريقه، حتى لا يصير الموظف مديراً لمديره.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-base">القسم</Label>
              <Select value={departmentId} onValueChange={setDepartmentId}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">بدون قسم</SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-base text-muted-foreground">المشاريع المرتبطة</Label>
              <div className="flex h-12 items-center rounded-md border border-dashed px-3 text-muted-foreground md:h-10">
                يُفعَّل في المرحلة 2 (بعد إضافة المشاريع)
              </div>
            </div>
            <Button type="submit" disabled={pending} className="max-md:w-full">
              حفظ
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>فريقه ({team.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {team.length === 0 ? (
            <p className="text-muted-foreground">لا يوجد موظفون تحت إدارته.</p>
          ) : (
            <div className="space-y-4">
              {[
                { label: "مباشرون", list: direct },
                { label: "غير مباشرين", list: indirect },
              ]
                .filter((g) => g.list.length)
                .map((g) => (
                  <div key={g.label}>
                    <p className="mb-1 text-sm font-medium text-muted-foreground">
                      {g.label} ({g.list.length})
                    </p>
                    <ul className="divide-y rounded-md border">
                      {g.list.map((m) => (
                        <li key={m.id}>
                          <Link href={`/users/${m.id}`} className="flex min-h-12 items-center justify-between gap-2 px-3 hover:bg-muted">
                            <span>{m.fullName}</span>
                            <span className="text-sm text-muted-foreground">{m.roleName}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
