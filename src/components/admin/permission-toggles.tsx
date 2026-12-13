"use client";

import { GROUPS } from "@/lib/nav";
import { ACTION_HINTS, SECTION_ACTIONS, actionLabel } from "@/lib/permissions";
import { GroupCard, SourceTag, ToggleRow, TriState, groupStateOf } from "./toggle-ui";

const keysOf = (section: keyof typeof SECTION_ACTIONS) => SECTION_ACTIONS[section].map((a) => `${section}.${a}`);

/** Per-user permissions: role default + personal override (true = granted, false = withdrawn). */
export function UserPermissionToggles({
  rolePerms,
  value,
  onChange,
}: {
  rolePerms: string[];
  value: Record<string, boolean>;
  onChange: (next: Record<string, boolean>) => void;
}) {
  const roleHas = (k: string) => rolePerms.includes(k);
  const effective = (k: string) => value[k] ?? roleHas(k);

  function set(keys: string[], v: boolean) {
    const next = { ...value };
    for (const k of keys) {
      if (v === roleHas(k)) delete next[k];
      else next[k] = v;
    }
    onChange(next);
  }

  return (
    <div className="space-y-3">
      {GROUPS.map((g, gi) => {
        const keys = keysOf(g.key);
        const values = keys.map(effective);
        return (
          <GroupCard
            key={g.key}
            label={g.label}
            state={groupStateOf(values)}
            onCount={values.filter(Boolean).length}
            total={keys.length}
            onToggle={(v) => set(keys, v)}
            defaultOpen={gi === 0}
          >
            {keys.map((k) => {
              const custom = k in value;
              return (
                <ToggleRow
                  key={k}
                  label={actionLabel(k.split(".")[1])}
                  hint={ACTION_HINTS[k]}
                  checked={effective(k)}
                  onChange={(v) => set([k], v)}
                  tag={<SourceTag custom={custom} />}
                  onReset={custom ? () => set([k], roleHas(k)) : undefined}
                />
              );
            })}
          </GroupCard>
        );
      })}
    </div>
  );
}

/** Role defaults: a plain set of granted permissions. */
export function RolePermissionToggles({
  value,
  onChange,
}: {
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
        const keys = keysOf(g.key);
        const values = keys.map((k) => value.has(k));
        return (
          <GroupCard
            key={g.key}
            label={g.label}
            state={groupStateOf(values)}
            onCount={values.filter(Boolean).length}
            total={keys.length}
            onToggle={(v) => set(keys, v)}
            defaultOpen={gi === 0}
          >
            {keys.map((k) => (
              <ToggleRow
                key={k}
                label={actionLabel(k.split(".")[1])}
                hint={ACTION_HINTS[k]}
                checked={value.has(k)}
                onChange={(v) => set([k], v)}
              />
            ))}
          </GroupCard>
        );
      })}
    </div>
  );
}

export type BulkPermChoice = "none" | "grant" | "revoke";

export function BulkPermissionToggles({
  value,
  onChange,
}: {
  value: Record<string, BulkPermChoice>;
  onChange: (next: Record<string, BulkPermChoice>) => void;
}) {
  const options: { value: BulkPermChoice; label: string; tone?: "success" | "danger" }[] = [
    { value: "none", label: "بدون تغيير" },
    { value: "grant", label: "منح", tone: "success" },
    { value: "revoke", label: "سحب", tone: "danger" },
  ];
  return (
    <div className="space-y-3">
      {GROUPS.map((g) => {
        const keys = keysOf(g.key);
        const all = keys.map((k) => value[k] ?? "none");
        const changed = all.filter((v) => v !== "none").length;
        const groupValue: BulkPermChoice = all.every((v) => v === all[0]) ? all[0] : "none";
        return (
          <GroupCard key={g.key} label={g.label} state={changed ? "mixed" : "off"} onCount={changed} total={keys.length}>
            <div className="bg-muted/40">
              <TriState
                label="القسم كاملاً"
                value={groupValue}
                options={options}
                onChange={(v) => onChange({ ...value, ...Object.fromEntries(keys.map((k) => [k, v])) })}
              />
            </div>
            {keys.map((k) => (
              <TriState
                key={k}
                label={actionLabel(k.split(".")[1])}
                value={value[k] ?? "none"}
                options={options}
                onChange={(v) => onChange({ ...value, [k]: v })}
              />
            ))}
          </GroupCard>
        );
      })}
    </div>
  );
}
