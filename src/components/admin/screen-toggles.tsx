"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { GROUPS, SCREENS, screensOf, type GroupKey } from "@/lib/nav";
import { canHoldScreen, type Kind } from "@/lib/permissions";
import { GroupCard, SourceTag, ToggleRow, TriState, groupStateOf } from "./toggle-ui";

export type ScreenOverrideMap = Record<string, { visible: boolean | null; sort: number | null }>;

const BASE_SORT = new Map<string, number>(SCREENS.map((s, i) => [s.key, i * 10]));

function adminOnlyHint(kind: Kind, key: string) {
  return canHoldScreen(kind, key) ? undefined : "للأدمن فقط";
}

/** Per-user screens: role default + personal override, with menu order. */
export function UserScreenToggles({
  kind,
  roleScreens,
  value,
  onChange,
}: {
  kind: Kind;
  roleScreens: Record<string, boolean>;
  value: ScreenOverrideMap;
  onChange: (next: ScreenOverrideMap) => void;
}) {
  const roleOn = (key: string) => roleScreens[key] === true;
  const effective = (key: string) => value[key]?.visible ?? roleOn(key);

  function setVisible(next: ScreenOverrideMap, key: string, v: boolean | null) {
    const prev = next[key] ?? { visible: null, sort: null };
    // Same as the role → no override needed.
    const visible = v === null || v === roleOn(key) ? null : v;
    next[key] = { ...prev, visible };
  }

  function toggle(key: string, v: boolean) {
    const next = { ...value };
    setVisible(next, key, v);
    onChange(next);
  }

  function toggleGroup(group: GroupKey, v: boolean) {
    const next = { ...value };
    for (const s of screensOf(group)) if (canHoldScreen(kind, s.key)) setVisible(next, s.key, v);
    onChange(next);
  }

  function ordered(group: GroupKey) {
    return [...screensOf(group)].sort(
      (a, b) => (value[a.key]?.sort ?? BASE_SORT.get(a.key)!) - (value[b.key]?.sort ?? BASE_SORT.get(b.key)!),
    );
  }

  function move(group: GroupKey, key: string, dir: -1 | 1) {
    const list = ordered(group);
    const i = list.findIndex((s) => s.key === key);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const first = Math.min(...screensOf(group).map((s) => BASE_SORT.get(s.key)!));
    const next = { ...value };
    list.forEach((s, idx) => {
      next[s.key] = { visible: next[s.key]?.visible ?? null, sort: first + idx * 10 };
    });
    onChange(next);
  }

  return (
    <div className="space-y-3">
      {GROUPS.map((g, gi) => {
        const list = ordered(g.key);
        const holdable = list.filter((s) => canHoldScreen(kind, s.key));
        const values = holdable.map((s) => effective(s.key));
        return (
          <GroupCard
            key={g.key}
            label={g.label}
            state={groupStateOf(values)}
            onCount={values.filter(Boolean).length}
            total={holdable.length}
            onToggle={holdable.length ? (v) => toggleGroup(g.key, v) : undefined}
            defaultOpen={gi === 0}
          >
            {list.map((s, i) => {
              const custom = value[s.key]?.visible !== null && value[s.key]?.visible !== undefined;
              const disabled = !canHoldScreen(kind, s.key);
              return (
                <ToggleRow
                  key={s.key}
                  label={s.label}
                  hint={adminOnlyHint(kind, s.key)}
                  checked={!disabled && effective(s.key)}
                  disabled={disabled}
                  onChange={(v) => toggle(s.key, v)}
                  tag={disabled ? undefined : <SourceTag custom={custom} />}
                  onReset={custom ? () => toggle(s.key, roleOn(s.key)) : undefined}
                  extra={
                    <span className="flex">
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => move(g.key, s.key, -1)}
                        aria-label={`تحريك ${s.label} للأعلى`}
                        className="flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30"
                      >
                        <ArrowUp className="size-4" />
                      </button>
                      <button
                        type="button"
                        disabled={i === list.length - 1}
                        onClick={() => move(g.key, s.key, 1)}
                        aria-label={`تحريك ${s.label} للأسفل`}
                        className="flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30"
                      >
                        <ArrowDown className="size-4" />
                      </button>
                    </span>
                  }
                />
              );
            })}
          </GroupCard>
        );
      })}
    </div>
  );
}

/** Role defaults: a plain set of visible screens. */
export function RoleScreenToggles({
  kind,
  value,
  onChange,
}: {
  kind: Kind;
  value: Set<string>;
  onChange: (next: Set<string>) => void;
}) {
  function set(keys: string[], v: boolean) {
    const next = new Set(value);
    keys.forEach((k) => (v ? next.add(k) : next.delete(k)));
    onChange(next);
  }
  return (
    <div className="space-y-3">
      {GROUPS.map((g, gi) => {
        const list = screensOf(g.key);
        const holdable = list.filter((s) => canHoldScreen(kind, s.key));
        const values = holdable.map((s) => value.has(s.key));
        return (
          <GroupCard
            key={g.key}
            label={g.label}
            state={groupStateOf(values)}
            onCount={values.filter(Boolean).length}
            total={holdable.length}
            onToggle={holdable.length ? (v) => set(holdable.map((s) => s.key), v) : undefined}
            defaultOpen={gi === 0}
          >
            {list.map((s) => {
              const disabled = !canHoldScreen(kind, s.key);
              return (
                <ToggleRow
                  key={s.key}
                  label={s.label}
                  hint={adminOnlyHint(kind, s.key)}
                  checked={!disabled && value.has(s.key)}
                  disabled={disabled}
                  onChange={(v) => set([s.key], v)}
                />
              );
            })}
          </GroupCard>
        );
      })}
    </div>
  );
}

export type BulkChoice = "none" | "show" | "hide";

/** Bulk edit: per screen no change / show / hide; the group row sets all of its screens. */
export function BulkScreenToggles({
  value,
  onChange,
}: {
  value: Record<string, BulkChoice>;
  onChange: (next: Record<string, BulkChoice>) => void;
}) {
  const options: { value: BulkChoice; label: string; tone?: "success" | "danger" }[] = [
    { value: "none", label: "بدون تغيير" },
    { value: "show", label: "إظهار", tone: "success" },
    { value: "hide", label: "إخفاء", tone: "danger" },
  ];
  return (
    <div className="space-y-3">
      {GROUPS.map((g) => {
        const list = screensOf(g.key);
        const changed = list.filter((s) => (value[s.key] ?? "none") !== "none").length;
        const all = list.map((s) => value[s.key] ?? "none");
        const groupValue: BulkChoice = all.every((v) => v === all[0]) ? all[0] : "none";
        return (
          <GroupCard key={g.key} label={g.label} state={changed ? "mixed" : "off"} onCount={changed} total={list.length}>
            <div className="bg-muted/40">
              <TriState
                label="المجموعة كاملة"
                value={groupValue}
                options={options}
                onChange={(v) => onChange({ ...value, ...Object.fromEntries(list.map((s) => [s.key, v])) })}
              />
            </div>
            {list.map((s) => (
              <TriState
                key={s.key}
                label={s.label}
                value={value[s.key] ?? "none"}
                options={options}
                onChange={(v) => onChange({ ...value, [s.key]: v })}
              />
            ))}
          </GroupCard>
        );
      })}
    </div>
  );
}
