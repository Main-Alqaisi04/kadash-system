"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { GROUPS, SCREENS, screensOf, type GroupKey } from "@/lib/nav";
import { canHoldScreen, type Kind, type Placement } from "@/lib/permissions";
import {
  GroupCard,
  GroupPlacementMenu,
  PlacementToggle,
  SourceTag,
  ToggleRow,
  TriState,
  groupStateOf,
} from "./toggle-ui";

export type ScreenOverride = { visible: boolean | null; sort: number | null; placement: Placement | null };
export type ScreenOverrideMap = Record<string, ScreenOverride>;

const BASE_SORT = new Map<string, number>(SCREENS.map((s, i) => [s.key, i * 10]));
const EMPTY: ScreenOverride = { visible: null, sort: null, placement: null };

function adminOnlyHint(kind: Kind, key: string) {
  return canHoldScreen(kind, key) ? undefined : "للأدمن فقط";
}

const arrowBtn =
  "flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30";

/** Per-user screens: role default + personal override (visible, placement), with menu order. */
export function UserScreenToggles({
  kind,
  roleScreens,
  rolePlacement,
  value,
  onChange,
}: {
  kind: Kind;
  roleScreens: Record<string, boolean>;
  rolePlacement: Record<string, Placement>;
  value: ScreenOverrideMap;
  onChange: (next: ScreenOverrideMap) => void;
}) {
  const roleOn = (key: string) => roleScreens[key] === true;
  const rolePlace = (key: string): Placement => rolePlacement[key] ?? "main";
  const effective = (key: string) => value[key]?.visible ?? roleOn(key);
  const placeOf = (key: string): Placement => value[key]?.placement ?? rolePlace(key);

  // Same as the role → no override needed.
  function patch(next: ScreenOverrideMap, key: string, p: Partial<Pick<ScreenOverride, "visible" | "placement">>) {
    const prev = next[key] ?? EMPTY;
    const row = { ...prev };
    if ("visible" in p) row.visible = p.visible === null || p.visible === roleOn(key) ? null : p.visible!;
    if ("placement" in p) row.placement = p.placement === null || p.placement === rolePlace(key) ? null : p.placement!;
    next[key] = row;
  }

  function set(keys: string[], p: Partial<Pick<ScreenOverride, "visible" | "placement">>) {
    const next = { ...value };
    for (const k of keys) patch(next, k, p);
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
      next[s.key] = { ...(next[s.key] ?? EMPTY), sort: first + idx * 10 };
    });
    onChange(next);
  }

  return (
    <div className="space-y-3">
      {GROUPS.map((g, gi) => {
        const list = ordered(g.key);
        const holdable = list.filter((s) => canHoldScreen(kind, s.key));
        const values = holdable.map((s) => effective(s.key));
        const keys = holdable.map((s) => s.key);
        return (
          <GroupCard
            key={g.key}
            label={g.label}
            state={groupStateOf(values)}
            onCount={values.filter(Boolean).length}
            total={holdable.length}
            onToggle={holdable.length ? (v) => set(keys, { visible: v }) : undefined}
            actions={holdable.length ? <GroupPlacementMenu label={g.label} onPick={(p) => set(keys, { placement: p })} /> : undefined}
            defaultOpen={gi === 0}
          >
            {list.map((s, i) => {
              const o = value[s.key];
              const custom = (o?.visible ?? null) !== null || (o?.placement ?? null) !== null;
              const disabled = !canHoldScreen(kind, s.key);
              const on = !disabled && effective(s.key);
              return (
                <ToggleRow
                  key={s.key}
                  label={s.label}
                  hint={adminOnlyHint(kind, s.key)}
                  checked={on}
                  disabled={disabled}
                  onChange={(v) => set([s.key], { visible: v })}
                  tag={disabled ? undefined : <SourceTag custom={custom} />}
                  onReset={custom ? () => set([s.key], { visible: null, placement: null }) : undefined}
                  secondary={
                    disabled ? undefined : (
                      <>
                        <PlacementToggle
                          label={s.label}
                          value={placeOf(s.key)}
                          disabled={!on}
                          onChange={(p) => set([s.key], { placement: p })}
                        />
                        <button
                          type="button"
                          disabled={i === 0}
                          onClick={() => move(g.key, s.key, -1)}
                          aria-label={`تحريك ${s.label} للأعلى`}
                          className={arrowBtn}
                        >
                          <ArrowUp className="size-4" />
                        </button>
                        <button
                          type="button"
                          disabled={i === list.length - 1}
                          onClick={() => move(g.key, s.key, 1)}
                          aria-label={`تحريك ${s.label} للأسفل`}
                          className={arrowBtn}
                        >
                          <ArrowDown className="size-4" />
                        </button>
                      </>
                    )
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

/** Role defaults: visible screens, each with its placement. A key missing from the map is hidden. */
export function RoleScreenToggles({
  kind,
  value,
  onChange,
}: {
  kind: Kind;
  value: Record<string, Placement>;
  onChange: (next: Record<string, Placement>) => void;
}) {
  function setVisible(keys: string[], v: boolean) {
    const next = { ...value };
    keys.forEach((k) => (v ? (next[k] ??= "main") : delete next[k]));
    onChange(next);
  }
  function setPlacement(keys: string[], p: Placement) {
    const next = { ...value };
    keys.forEach((k) => {
      if (k in next) next[k] = p;
    });
    onChange(next);
  }
  return (
    <div className="space-y-3">
      {GROUPS.map((g, gi) => {
        const list = screensOf(g.key);
        const holdable = list.filter((s) => canHoldScreen(kind, s.key));
        const values = holdable.map((s) => s.key in value);
        const keys = holdable.map((s) => s.key);
        return (
          <GroupCard
            key={g.key}
            label={g.label}
            state={groupStateOf(values)}
            onCount={values.filter(Boolean).length}
            total={holdable.length}
            onToggle={holdable.length ? (v) => setVisible(keys, v) : undefined}
            actions={holdable.length ? <GroupPlacementMenu label={g.label} onPick={(p) => setPlacement(keys, p)} /> : undefined}
            defaultOpen={gi === 0}
          >
            {list.map((s) => {
              const disabled = !canHoldScreen(kind, s.key);
              const on = !disabled && s.key in value;
              return (
                <ToggleRow
                  key={s.key}
                  label={s.label}
                  hint={adminOnlyHint(kind, s.key)}
                  checked={on}
                  disabled={disabled}
                  onChange={(v) => setVisible([s.key], v)}
                  secondary={
                    disabled ? undefined : (
                      <PlacementToggle
                        label={s.label}
                        value={value[s.key] ?? "main"}
                        disabled={!on}
                        onChange={(p) => setPlacement([s.key], p)}
                      />
                    )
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

export type BulkChoice = "none" | "main" | "more" | "hide";

/** Bulk edit: per screen no change / main menu / المزيد / hide; the group row sets all of its screens. */
export function BulkScreenToggles({
  value,
  onChange,
}: {
  value: Record<string, BulkChoice>;
  onChange: (next: Record<string, BulkChoice>) => void;
}) {
  const options: { value: BulkChoice; label: string; tone?: "success" | "danger" | "info" }[] = [
    { value: "none", label: "بدون تغيير" },
    { value: "main", label: "القائمة", tone: "success" },
    { value: "more", label: "المزيد", tone: "info" },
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
