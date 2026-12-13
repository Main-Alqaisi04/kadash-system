"use client";

import { useState } from "react";
import { UserMultiSelect } from "@/components/admin/user-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { RoleRow } from "@/lib/data/admin";
import { useAction } from "@/lib/use-action";
import { saveRecipientsAction } from "../actions";
import type { Person, TeamMember } from "./user-profile";

type Lists = { deliver: string[]; assign: string[] };

const BOXES: { key: keyof Lists; title: string; hint: string }[] = [
  { key: "deliver", title: "يظهر له عند التسليم", hint: "من يختار عندما يضغط «سلّمت»." },
  { key: "assign", title: "يظهر له عند الإسناد", hint: "لمن يستطيع إسناد مهمة أو تذكرة صيانة." },
];

export function ListsTab({
  userId,
  people,
  roles,
  team,
  initial,
}: {
  userId: string;
  people: Person[];
  roles: RoleRow[];
  team: TeamMember[];
  initial: Lists;
}) {
  const [lists, setLists] = useState<Lists>(initial);
  const [pending, run] = useAction();
  const activeIds = new Set(people.map((p) => p.id));

  const set = (k: keyof Lists, ids: string[]) => setLists((l) => ({ ...l, [k]: [...new Set(ids)] }));

  return (
    <div className="space-y-4">
      <p className="rounded-md border bg-muted/40 p-3 text-base">إذا كانت القائمة فارغة يظهر له كل المستخدمين النشطين.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {BOXES.map((b) => (
          <Card key={b.key}>
            <CardHeader>
              <CardTitle>{b.title}</CardTitle>
              <p className="text-sm text-muted-foreground">{b.hint}</p>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={team.length === 0}
                  onClick={() => set(b.key, [...lists[b.key], ...team.map((t) => t.id).filter((id) => activeIds.has(id))])}
                >
                  إضافة فريقه
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm">
                      إضافة حسب الدور…
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
                    {roles.map((r) => (
                      <DropdownMenuItem
                        key={r.id}
                        className="h-10 text-base"
                        onSelect={() => set(b.key, [...lists[b.key], ...people.filter((p) => p.roleId === r.id).map((p) => p.id)])}
                      >
                        {r.name_ar}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button type="button" variant="ghost" size="sm" disabled={!lists[b.key].length} onClick={() => set(b.key, [])}>
                  مسح الكل
                </Button>
              </div>
              <UserMultiSelect users={people} value={lists[b.key]} onChange={(ids) => set(b.key, ids)} />
              {lists[b.key].length === 0 && <p className="text-sm text-muted-foreground">فارغة: يظهر له الجميع.</p>}
            </CardContent>
          </Card>
        ))}
      </div>
      <Button disabled={pending} onClick={() => run(() => saveRecipientsAction(userId, lists), "تم حفظ قوائم الاختيار ✓")} className="max-md:w-full">
        حفظ
      </Button>
    </div>
  );
}
