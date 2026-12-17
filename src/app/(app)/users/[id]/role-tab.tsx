"use client";

import { useState } from "react";
import Link from "next/link";
import { ChipMulti } from "@/components/admin/chip-multi";
import { UserMultiSelect, type PickUser } from "@/components/admin/user-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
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
  const [roleIds, setRoleIds] = useState(user.roleIds);
  const [managerIds, setManagerIds] = useState(user.managerIds);
  const [departmentIds, setDepartmentIds] = useState(user.departmentIds);
  const [pending, run] = useAction();

  function save(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => updateRoleLineAction(user.id, { roleIds, managerIds, departmentIds }),
      "تم حفظ الأدوار والتسلسل ✓",
    );
  }

  const direct = team.filter((t) => t.direct);
  const indirect = team.filter((t) => !t.direct);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>الأدوار والتسلسل</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-2">
              <Label className="text-base">الأدوار</Label>
              <ChipMulti label="الأدوار" options={roles.map((r) => ({ id: r.id, label: r.name_ar }))} value={roleIds} onChange={setRoleIds} />
              <p className="text-[13px] text-muted-foreground">
                الواجهات والصلاحيات = مجموع أدوار الشخص. الاستثناءات الفردية تبقى وتتغلب على الأدوار.
              </p>
            </div>
            <div className="space-y-2">
              <Label className="text-base">المدراء المباشرون</Label>
              <UserMultiSelect users={managers} value={managerIds} onChange={setManagerIds} placeholder="اختر مديراً أو أكثر" />
              <p className="text-[13px] text-muted-foreground">أي مدير منهم يستطيع تقييمه. لا تظهر هنا أسماء فريقه حتى لا يصير مديراً لمديره.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-base">الأقسام</Label>
              <ChipMulti label="الأقسام" options={departments.map((d) => ({ id: d.id, label: d.name }))} value={departmentIds} onChange={setDepartmentIds} />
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
