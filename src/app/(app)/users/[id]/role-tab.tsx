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
import { setUserProjectsAction } from "../../projects/actions";
import { updateRoleLineAction } from "../actions";
import type { ListUser } from "../users-list";
import type { TeamMember } from "./user-profile";

export function RoleTab({
  user,
  roles,
  departments,
  managers,
  team,
  projects,
  userProjectIds,
}: {
  user: ListUser;
  roles: RoleRow[];
  departments: DepartmentRow[];
  managers: PickUser[];
  team: TeamMember[];
  projects: { id: string; name: string }[];
  userProjectIds: string[];
}) {
  const [linked, setLinked] = useState<Set<string>>(new Set(userProjectIds));
  const [projPending, runProj] = useAction();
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
            <Button type="submit" disabled={pending} className="max-md:w-full">
              حفظ
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>المشاريع المرتبطة</CardTitle>
          <p className="text-muted-foreground">يرى عهدة هذه المشاريع حسب صلاحياته، ويُربط بأعمدتها تلقائياً عند استيراد الرصيد الافتتاحي.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {projects.length === 0 ? (
            <p className="text-muted-foreground">لا توجد مشاريع بعد. أضفها من صفحة المشاريع.</p>
          ) : (
            <div role="group" aria-label="المشاريع المرتبطة" className="flex flex-wrap gap-2">
              {projects.map((p) => {
                const on = linked.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setLinked((s) => {
                        const n = new Set(s);
                        if (on) n.delete(p.id);
                        else n.add(p.id);
                        return n;
                      })
                    }
                    className={
                      "h-11 rounded-full border px-4 font-medium " +
                      (on ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")
                    }
                  >
                    {on ? "✓ " : ""}
                    {p.name}
                  </button>
                );
              })}
            </div>
          )}
          <Button
            disabled={projPending || projects.length === 0}
            className="max-md:w-full"
            onClick={() => runProj(() => setUserProjectsAction(user.id, [...linked]), "تم حفظ المشاريع المرتبطة ✓")}
          >
            {projPending ? "جارٍ الحفظ…" : "حفظ المشاريع"}
          </Button>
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
