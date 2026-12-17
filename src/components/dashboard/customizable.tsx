"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Eye, EyeOff, GripVertical, PanelBottom, RotateCcw, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { saveDashboardDefaultAction, saveMyDashboardAction } from "@/app/(app)/dashboard/actions";
import { Button } from "@/components/ui/button";
import { useLabels } from "@/components/shell/labels";
import type { DashboardLayout } from "@/lib/auth";
import { NumberTiles, TilePicker } from "./number-tiles";
import type { DashNumbers } from "@/lib/data/dashboard-v3";
import { cn } from "@/lib/utils";

export type Block = { key: string; title: string; span: "full" | "half" | "third"; node: React.ReactNode };

type Props = {
  blocks: Block[];
  /** the saved layout: the user's own, or the role default */
  initial: DashboardLayout;
  /** the user has his own saved layout (not just the role default) */
  hasOwn: boolean;
  /** admin only: set the default for a role */
  roles?: { key: string; name: string }[];
  /** the counters behind the number tiles (one database call on the server) */
  numbers: DashNumbers;
};

/**
 * V2 A4: per-user dashboard. Show/hide, drag to reorder, collapse, move rarely-used blocks to the bottom.
 * Saved per user; the admin can save the layout as the default of a role (or of everyone).
 */
export function CustomizableDashboard({ blocks, initial, hasOwn, roles, numbers }: Props) {
  const labels = useLabels();
  const defaultOrder = blocks.map((b) => b.key);
  const [layout, setLayout] = useState<Required<DashboardLayout>>({
    order: initial.order ?? [],
    hidden: initial.hidden ?? [],
    collapsed: initial.collapsed ?? [],
    bottom: initial.bottom ?? [],
    tiles: initial.tiles ?? [],
  });
  const [editing, setEditing] = useState(false);
  const [own, setOwn] = useState(hasOwn);
  const [role, setRole] = useState("*");
  const [dragging, setDragging] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const byKey = new Map(blocks.map((b) => [b.key, b]));
  // saved order first, then blocks the layout does not know yet (new cards), in default order
  const order = [...layout.order.filter((k) => byKey.has(k)), ...defaultOrder.filter((k) => !layout.order.includes(k))];
  const top = order.filter((k) => !layout.bottom.includes(k));
  const bottom = order.filter((k) => layout.bottom.includes(k));
  const title = (b: Block) => labels[`card.${b.key}`]?.trim() || b.title;

  function commit(next: Required<DashboardLayout>) {
    setLayout(next);
    setOwn(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const res = await saveMyDashboardAction(next);
      if (!res.ok) toast.error(res.error);
    }, 600);
  }
  const toggle = (list: "hidden" | "collapsed" | "bottom", key: string) =>
    commit({ ...layout, order, [list]: layout[list].includes(key) ? layout[list].filter((k) => k !== key) : [...layout[list], key] });
  function move(key: string, dir: -1 | 1) {
    const group = layout.bottom.includes(key) ? bottom : top;
    const i = group.indexOf(key);
    const j = i + dir;
    if (j < 0 || j >= group.length) return;
    const g = [...group];
    [g[i], g[j]] = [g[j], g[i]];
    commit({ ...layout, order: layout.bottom.includes(key) ? [...top, ...g] : [...g, ...bottom] });
  }
  function drop(onto: string) {
    if (!dragging || dragging === onto) return;
    const next = order.filter((k) => k !== dragging);
    next.splice(next.indexOf(onto), 0, dragging);
    // dropping next to a block adopts its group (top / bottom)
    const bottomSet = new Set(layout.bottom);
    if (layout.bottom.includes(onto)) bottomSet.add(dragging);
    else bottomSet.delete(dragging);
    commit({ ...layout, order: next, bottom: [...bottomSet] });
    setDragging(null);
  }
  async function reset() {
    if (timer.current) clearTimeout(timer.current);
    const res = await saveMyDashboardAction(null);
    if (!res.ok) return toast.error(res.error);
    setLayout({ order: [], hidden: [], collapsed: [], bottom: [], tiles: [] });
    setOwn(false);
    toast.success("رجعت اللوحة إلى الترتيب الافتراضي ✓");
  }
  async function saveDefault() {
    const res = await saveDashboardDefaultAction(role, { ...layout, order });
    if (res.ok) toast.success(role === "*" ? "حُفظ كافتراضي لكل الأدوار ✓" : "حُفظ كافتراضي لهذا الدور ✓");
    else toast.error(res.error);
  }

  function renderBlock(key: string) {
    const b = byKey.get(key)!;
    const hidden = layout.hidden.includes(key);
    const collapsed = layout.collapsed.includes(key);
    if (hidden && !editing) return null;
    return (
      <div
        key={key}
        data-block={key}
        className={cn("relative min-w-0", b.span === "full" ? "md:col-span-2 xl:col-span-6" : b.span === "half" ? "xl:col-span-3" : "xl:col-span-2", hidden && "opacity-45", dragging === key && "opacity-30")}
        draggable={editing}
        onDragStart={() => setDragging(key)}
        onDragEnd={() => setDragging(null)}
        onDragOver={(e) => editing && e.preventDefault()}
        onDrop={() => drop(key)}
      >
        {editing && (
          <div className="mb-1 flex items-center gap-1 rounded-lg border border-dashed bg-muted/50 px-2 py-1 text-sm">
            <GripVertical className="size-5 cursor-grab text-muted-foreground" aria-hidden />
            <span className="flex-1 truncate font-medium">{title(b)}</span>
            <button type="button" aria-label="رفع" className="inline-flex size-9 items-center justify-center rounded-md hover:bg-muted" onClick={() => move(key, -1)}>
              <ArrowUp className="size-4" />
            </button>
            <button type="button" aria-label="خفض" className="inline-flex size-9 items-center justify-center rounded-md hover:bg-muted" onClick={() => move(key, 1)}>
              <ArrowDown className="size-4" />
            </button>
            <button type="button" aria-label={layout.bottom.includes(key) ? "إعادة للأعلى" : "نقل للأسفل"} title="قليل الاستخدام: انقله للأسفل" className={cn("inline-flex size-9 items-center justify-center rounded-md hover:bg-muted", layout.bottom.includes(key) && "bg-primary-soft text-primary")} onClick={() => toggle("bottom", key)}>
              <PanelBottom className="size-4" />
            </button>
            <button type="button" aria-label={hidden ? "إظهار" : "إخفاء"} className="inline-flex size-9 items-center justify-center rounded-md hover:bg-muted" onClick={() => toggle("hidden", key)}>
              {hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            </button>
          </div>
        )}
        {collapsed ? (
          <button type="button" onClick={() => toggle("collapsed", key)} className="flex h-12 w-full items-center justify-between rounded-xl border bg-card px-4 font-bold shadow-card" aria-expanded={false}>
            {title(b)}
            <ChevronDown className="size-5 text-muted-foreground" />
          </button>
        ) : (
          <>
            {!editing && (
              <button type="button" aria-label={`طي ${title(b)}`} aria-expanded onClick={() => toggle("collapsed", key)} className="absolute end-1 top-1 z-10 inline-flex size-11 md:size-8 items-center justify-center rounded-md text-muted-foreground opacity-60 hover:bg-muted hover:opacity-100">
                <ChevronUp className="size-4" />
              </button>
            )}
            {key === "v3.numbers" ? (
              <div className="space-y-2">
                {editing && <TilePicker tiles={layout.tiles} onChange={(tiles) => commit({ ...layout, order, tiles })} />}
                <NumberTiles numbers={numbers} tiles={layout.tiles} />
              </div>
            ) : (
              b.node
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
        {editing && own && (
          <Button variant="outline" onClick={reset}>
            <RotateCcw className="size-4" />
            استعادة الافتراضي
          </Button>
        )}
        {editing && roles && (
          <div className="flex items-center gap-2">
            <select aria-label="الدور" className="h-10 rounded-md border bg-card px-2 text-sm" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="*">كل الأدوار</option>
              {roles.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.name}
                </option>
              ))}
            </select>
            <Button variant="outline" onClick={saveDefault}>
              حفظ كافتراضي
            </Button>
          </div>
        )}
        <Button variant={editing ? "default" : "outline"} onClick={() => setEditing((v) => !v)}>
          <Settings2 className="size-4" />
          {editing ? "تم" : "تخصيص اللوحة"}
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">{top.map(renderBlock)}</div>
      {bottom.length > 0 && (
        <>
          <p className="mt-6 mb-3 border-t pt-3 text-sm font-medium text-muted-foreground">أقل استخداماً</p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">{bottom.map(renderBlock)}</div>
        </>
      )}
    </div>
  );
}
