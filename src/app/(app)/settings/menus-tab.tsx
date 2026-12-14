"use client";

import { useMemo, useState } from "react";
import { GripVertical, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SCREENS, screenByKey } from "@/lib/nav";
import { canHoldScreen, resolveScreens, type Kind, type Placement, type UserScreenRow } from "@/lib/permissions";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { resetUserMenuAction, saveMenuAction, type MenuItem } from "./actions";

export type MenuRole = { id: string; key: string; name: string; kind: Kind };
export type MenuUser = { id: string; name: string; roleId: string };
type RoleScreenRow = { role_id: string; screen_key: string; visible: boolean; placement: Placement; sort_order: number | null };
type UserScreenDb = { user_id: string; screen_key: string; visible: boolean | null; placement: Placement | null; sort_order: number | null };

const STATES: { key: MenuItem["state"]; label: string }[] = [
  { key: "main", label: "القائمة" },
  { key: "more", label: "المزيد" },
  { key: "hidden", label: "مخفي" },
];

/** القوائم (V2 A3): show/hide, drag to order, and place (القائمة / المزيد / مخفي) every screen, for a role, a user, or the admin himself. */
export function MenusTab({ roles, users, roleScreens, userScreens, meId }: { roles: MenuRole[]; users: MenuUser[]; roleScreens: RoleScreenRow[]; userScreens: UserScreenDb[]; meId: string }) {
  const [scope, setScope] = useState<"role" | "user">("role");
  const [roleId, setRoleId] = useState(roles[0]?.id ?? "");
  const [userId, setUserId] = useState(meId);
  const [edits, setEdits] = useState<Record<string, MenuItem[]>>({});
  const [dragging, setDragging] = useState<string | null>(null);
  const [pending, run] = useAction();

  const subjectKey = scope === "role" ? `role:${roleId}` : `user:${userId}`;
  const user = users.find((u) => u.id === userId);
  const effRoleId = scope === "role" ? roleId : (user?.roleId ?? "");
  const role = roles.find((r) => r.id === effRoleId);

  const computed = useMemo<MenuItem[]>(() => {
    if (!role) return [];
    const mine = roleScreens.filter((r) => r.role_id === role.id);
    const roleVisible = Object.fromEntries(mine.map((r) => [r.screen_key, r.visible]));
    const rolePlacement = Object.fromEntries(mine.map((r) => [r.screen_key, r.placement])) as Record<string, Placement>;
    const roleOrder = Object.fromEntries(mine.filter((r) => r.sort_order != null).map((r) => [r.screen_key, r.sort_order as number]));
    const own: UserScreenRow[] = scope === "user" ? userScreens.filter((u) => u.user_id === userId).map((u) => ({ key: u.screen_key, visible: u.visible, sort: u.sort_order, placement: u.placement })) : [];
    const r = resolveScreens(role.kind, roleVisible, own, rolePlacement, roleOrder);
    const hidden = SCREENS.filter((s) => canHoldScreen(role.kind, s.key) && !r.menu.includes(s.key)).map((s) => s.key);
    return [
      ...r.menu.map((key): MenuItem => ({ key, state: r.more.includes(key) ? "more" : "main" })),
      ...hidden.map((key): MenuItem => ({ key, state: "hidden" })),
    ];
  }, [role, roleScreens, userScreens, scope, userId]);

  const items = edits[subjectKey] ?? computed;
  const dirty = !!edits[subjectKey];
  const setItems = (next: MenuItem[]) => setEdits((e) => ({ ...e, [subjectKey]: next }));
  const hasOverride = scope === "user" && userScreens.some((u) => u.user_id === userId);

  function drop(onto: string) {
    if (!dragging || dragging === onto) return;
    const moved = items.find((i) => i.key === dragging)!;
    const rest = items.filter((i) => i.key !== dragging);
    rest.splice(rest.findIndex((i) => i.key === onto), 0, moved);
    setItems(rest);
    setDragging(null);
  }
  const move = (key: string, dir: -1 | 1) => {
    const i = items.findIndex((x) => x.key === key);
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>التحكم بالقوائم</CardTitle>
        <p className="text-sm text-muted-foreground">اسحب لترتيب الشاشات، واختر لكل شاشة: في القائمة الرئيسية أو داخل «المزيد» أو مخفية. لقائمة دور كامل أو لمستخدم واحد أو لقائمتك أنت.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-[auto_1fr] md:items-end">
          <div role="tablist" className="flex gap-2">
            {([["role", "لدور"], ["user", "لمستخدم"]] as const).map(([k, l]) => (
              <Button key={k} role="tab" aria-selected={scope === k} variant={scope === k ? "default" : "outline"} onClick={() => setScope(k)}>
                {l}
              </Button>
            ))}
            <Button variant="outline" onClick={() => { setScope("user"); setUserId(meId); }}>
              قائمتي أنا
            </Button>
          </div>
          {scope === "role" ? (
            <select aria-label="الدور" className="h-12 rounded-md border bg-card px-3 text-base md:h-10 md:max-w-xs" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          ) : (
            <select aria-label="المستخدم" className="h-12 rounded-md border bg-card px-3 text-base md:h-10 md:max-w-xs" value={userId} onChange={(e) => setUserId(e.target.value)}>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}{u.id === meId ? " (أنا)" : ""}</option>
              ))}
            </select>
          )}
        </div>

        <ul className="divide-y rounded-lg border" aria-label="شاشات القائمة">
          {items.map((it) => {
            const s = screenByKey(it.key);
            if (!s) return null;
            const Icon = s.icon;
            return (
              <li
                key={it.key}
                draggable
                onDragStart={() => setDragging(it.key)}
                onDragEnd={() => setDragging(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => drop(it.key)}
                className={cn("flex flex-wrap items-center gap-2 p-2", dragging === it.key && "opacity-40", it.state === "hidden" && "bg-muted/40 text-muted-foreground")}
                data-screen={it.key}
              >
                <GripVertical className="size-5 shrink-0 cursor-grab text-muted-foreground" aria-hidden />
                <Icon className="size-5 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-medium">{s.label}</span>
                <div className="flex gap-1" role="radiogroup" aria-label={`مكان ${s.label}`}>
                  {STATES.map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      role="radio"
                      aria-checked={it.state === st.key}
                      onClick={() => setItems(items.map((x) => (x.key === it.key ? { ...x, state: st.key } : x)))}
                      className={cn("h-10 rounded-md border px-3 text-sm font-medium", it.state === st.key ? (st.key === "hidden" ? "border-danger bg-danger/10 text-danger" : "border-primary bg-primary-soft text-primary") : "hover:bg-muted")}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  <button type="button" aria-label={`رفع ${s.label}`} className="inline-flex size-10 items-center justify-center rounded-md border hover:bg-muted" onClick={() => move(it.key, -1)}>↑</button>
                  <button type="button" aria-label={`خفض ${s.label}`} className="inline-flex size-10 items-center justify-center rounded-md border hover:bg-muted" onClick={() => move(it.key, 1)}>↓</button>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="flex flex-wrap gap-2">
          <Button
            disabled={pending || !dirty}
            className="max-md:w-full"
            onClick={() =>
              run(() => saveMenuAction(scope, scope === "role" ? roleId : userId, items), "تم حفظ القائمة ✓", () =>
                setEdits((e) => {
                  const { [subjectKey]: _drop, ...rest } = e;
                  void _drop;
                  return rest;
                }),
              )
            }
          >
            {pending ? "جارٍ الحفظ…" : "حفظ القائمة"}
          </Button>
          {dirty && (
            <Button variant="outline" onClick={() => setEdits((e) => { const { [subjectKey]: _d, ...rest } = e; void _d; return rest; })}>
              تراجع عن التعديلات
            </Button>
          )}
          {hasOverride && (
            <Button variant="outline" disabled={pending} onClick={() => run(() => resetUserMenuAction(userId), "عاد المستخدم إلى قائمة دوره ✓")}>
              <RotateCcw className="size-4" />
              العودة لقائمة الدور
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
