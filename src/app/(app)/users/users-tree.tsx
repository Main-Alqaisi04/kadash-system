"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, ChevronDown, ChevronsDownUp, ChevronsUpDown, GripVertical } from "lucide-react";
import { UserSelect } from "@/components/admin/user-picker";
import { FormSheet, Field } from "@/components/common/form-sheet";
import { useAction } from "@/lib/use-action";
import { moveUnderManagerAction } from "./actions";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { buildTree, withAncestors, type TreeNode } from "@/lib/users-tree";
import { cn } from "@/lib/utils";
import { STATUS_UI, type ListUser } from "./users-list";

type Node = TreeNode<ListUser>;
type Drag = { id: string; from: string | null };

export function UsersTree({
  users,
  matches,
  filtering,
  selected,
  onToggle,
}: {
  /** everyone (the tree is built from all users so managers above a match still show) */
  users: ListUser[];
  /** ids that pass the search and filters */
  matches: Set<string>;
  filtering: boolean;
  selected: Set<string>;
  onToggle: (id: string, v: boolean) => void;
}) {
  const { roots, unassigned } = useMemo(() => buildTree(users), [users]);
  const shown = useMemo(() => (filtering ? withAncestors(users, matches) : null), [filtering, users, matches]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [drag, setDrag] = useState<Drag | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [moving, setMoving] = useState<{ user: ListUser; from: string | null } | null>(null);
  const [pending, run] = useAction();

  const nameOf = (id: string) => users.find((u) => u.id === id)?.fullName ?? "";
  // dropping a person on a manager moves him there (from the branch he was dragged out of)
  function drop(toId: string | null) {
    const d = drag;
    setDrag(null);
    setOver(null);
    if (!d || d.id === toId || d.from === toId) return;
    run(() => moveUnderManagerAction(d.id, d.from, toId), toId ? `نُقل ${nameOf(d.id)} إلى فريق ${nameOf(toId)} ✓` : `${nameOf(d.id)} بدون مدير مباشر الآن ✓`);
  }

  const parents = useMemo(() => {
    const out: string[] = [];
    const walk = (n: Node) => {
      if (n.children.length) out.push(n.user.id);
      n.children.forEach(walk);
    };
    [...roots, ...unassigned].forEach(walk);
    return out;
  }, [roots, unassigned]);

  const toggleNode = (id: string) =>
    setCollapsed((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  function renderNodes(nodes: Node[], depth: number) {
    const list = shown ? nodes.filter((n) => shown.has(n.user.id)) : nodes;
    if (!list.length) return null;
    return (
      <ul className={cn(depth > 0 && "ms-5 border-s ps-1 md:ms-7", depth >= 3 && "max-md:ms-0 max-md:border-s-0 max-md:ps-0")}>
        {list.map((n) => {
          const u = n.user;
          // While searching, every branch on the path to a match is open.
          const open = filtering || !collapsed.has(u.id);
          const dim = filtering && !matches.has(u.id);
          return (
            <li key={u.id}>
              <div
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", u.id);
                  setDrag({ id: u.id, from: n.parentId });
                }}
                onDragEnd={() => {
                  setDrag(null);
                  setOver(null);
                }}
                onDragOver={(e) => {
                  if (!drag || drag.id === u.id) return;
                  e.preventDefault();
                  setOver(u.id);
                }}
                onDragLeave={() => setOver((o) => (o === u.id ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  drop(u.id);
                }}
                className={cn(
                  "flex min-h-14 items-center gap-1 rounded-md pe-2 hover:bg-muted/50",
                  selected.has(u.id) && "bg-primary-soft",
                  dim && "opacity-55",
                  over === u.id && "bg-success/15 ring-2 ring-success",
                )}
              >
                <GripVertical className="hidden size-4 shrink-0 cursor-grab text-muted-foreground md:block" aria-hidden />
                {n.children.length ? (
                  <button
                    type="button"
                    onClick={() => toggleNode(u.id)}
                    disabled={filtering}
                    aria-expanded={open}
                    aria-label={`${open ? "طي" : "فتح"} فريق ${u.fullName}`}
                    className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-50"
                  >
                    <ChevronDown className={cn("size-5 transition-transform", !open && "rtl:rotate-90")} />
                  </button>
                ) : (
                  <span className="size-11 shrink-0" aria-hidden />
                )}
                <label className="flex size-11 shrink-0 items-center justify-center">
                  <Checkbox
                    checked={selected.has(u.id)}
                    onCheckedChange={(v) => onToggle(u.id, v === true)}
                    aria-label={`تحديد ${u.fullName}`}
                  />
                </label>
                <Link href={`/users/${u.id}`} className="min-w-0 flex-1 py-2">
                  <span className={cn("block truncate text-base hover:underline", u.kind !== "employee" && "font-bold")}>
                    {u.fullName}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {u.roleName}
                    {n.teamSize > 0 && ` · فريقه: ${n.teamSize}`}
                  </span>
                </Link>
                <StatusBadge tone={STATUS_UI[u.status].tone}>{STATUS_UI[u.status].label}</StatusBadge>
                <button
                  type="button"
                  onClick={() => setMoving({ user: u, from: n.parentId })}
                  aria-label={`نقل ${u.fullName} إلى مدير آخر`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
                >
                  <ArrowLeftRight className="size-5" />
                </button>
              </div>
              {open && renderNodes(n.children, depth + 1)}
            </li>
          );
        })}
      </ul>
    );
  }

  const unassignedShown = shown ? unassigned.filter((n) => shown.has(n.user.id)) : unassigned;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {filtering && <span className="font-medium">{matches.size} نتيجة</span>}
        <div className="ms-auto flex gap-2">
          <Button variant="outline" disabled={filtering} onClick={() => setCollapsed(new Set())}>
            <ChevronsUpDown className="size-4" />
            فتح الكل
          </Button>
          <Button variant="outline" disabled={filtering} onClick={() => setCollapsed(new Set(parents))}>
            <ChevronsDownUp className="size-4" />
            طي الكل
          </Button>
        </div>
      </div>
      <div className="rounded-lg border bg-card p-2">{renderNodes(roots, 0)}</div>
      {unassignedShown.length > 0 && (
        <section
          className={cn("rounded-lg border bg-card p-2", over === "none" && "ring-2 ring-success")}
          aria-labelledby="no-manager"
          onDragOver={(e) => {
            if (!drag) return;
            e.preventDefault();
            setOver("none");
          }}
          onDragLeave={() => setOver((o) => (o === "none" ? null : o))}
          onDrop={(e) => {
            e.preventDefault();
            drop(null);
          }}
        >
          <h3 id="no-manager" className="px-2 py-2 font-bold text-muted-foreground">
            بدون مدير مباشر · {unassignedShown.length}
          </h3>
          {renderNodes(unassigned, 0)}
        </section>
      )}
      <MoveSheet
        key={moving?.user.id ?? "none"}
        moving={moving}
        users={users}
        pending={pending}
        onClose={() => setMoving(null)}
        onMove={(toId, mode) => {
          const m = moving;
          if (!m) return;
          run(() => moveUnderManagerAction(m.user.id, mode === "move" ? m.from : null, toId), `تم نقل ${m.user.fullName} ✓`, () => setMoving(null));
        }}
      />
    </div>
  );
}

/** Phone-friendly alternative to dragging: pick the manager from a list. */
function MoveSheet({
  moving,
  users,
  pending,
  onClose,
  onMove,
}: {
  moving: { user: ListUser; from: string | null } | null;
  users: ListUser[];
  pending: boolean;
  onClose: () => void;
  onMove: (toId: string | null, mode: "move" | "add") => void;
}) {
  const [to, setTo] = useState<string | null>(null);
  const [mode, setMode] = useState<"move" | "add">("move");
  const u = moving?.user;
  const pickable = users
    .filter((x) => x.isActive && x.id !== u?.id)
    .map((x) => ({ id: x.id, fullName: x.fullName, username: x.username, roleName: x.roleName }));
  return (
    <FormSheet
      open={!!moving}
      onOpenChange={(o) => !o && onClose()}
      title={u ? `نقل ${u.fullName}` : "نقل"}
      description="اختر المدير الذي سيصبح هذا الشخص من فريقه."
      onSubmit={() => onMove(to, mode)}
      pending={pending}
      submitLabel="نقل"
    >
      <Field label="إلى فريق">
        <UserSelect users={pickable} value={to} onChange={setTo} none="بدون مدير مباشر" />
      </Field>
      <div role="radiogroup" aria-label="طريقة النقل" className="grid grid-cols-2 gap-2">
        {(
          [
            ["move", "نقل (يترك مديره الحالي)"],
            ["add", "إضافة مديراً ثانياً"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cn("min-h-12 rounded-md border px-2 text-sm font-medium", mode === m ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}
          >
            {label}
          </button>
        ))}
      </div>
    </FormSheet>
  );
}
