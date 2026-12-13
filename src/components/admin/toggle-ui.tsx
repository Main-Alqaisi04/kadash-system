"use client";

import { useId, useState } from "react";
import { ChevronDown, EllipsisVertical, RotateCcw } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { PLACEMENTS, type Placement } from "@/lib/permissions";
import { cn } from "@/lib/utils";

/** "من الدور" (follows the role) or "مخصص" (personal override) next to a switch. */
export function SourceTag({ custom }: { custom: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-full px-2 text-[13px] font-medium",
        custom ? "bg-info/12 text-info" : "bg-muted text-muted-foreground",
      )}
    >
      {custom ? "مخصص" : "من الدور"}
    </span>
  );
}

export type GroupState = "on" | "off" | "mixed";

export function groupStateOf(values: boolean[]): GroupState {
  if (values.length && values.every(Boolean)) return "on";
  if (values.some(Boolean)) return "mixed";
  return "off";
}

/** Collapsible card for one group: a switch that turns the whole group on/off, plus its items. */
export function GroupCard({
  label,
  state,
  onCount,
  total,
  onToggle,
  disabled,
  defaultOpen = false,
  actions,
  children,
}: {
  label: string;
  state: GroupState;
  onCount: number;
  total: number;
  onToggle?: (next: boolean) => void;
  disabled?: boolean;
  defaultOpen?: boolean;
  /** extra controls before the group switch (e.g. move the group to a menu) */
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className="rounded-lg border bg-card">
      <div className="flex min-h-14 items-center gap-3 px-3">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-14 flex-1 items-center gap-2 text-start"
        >
          <ChevronDown className={cn("size-5 shrink-0 transition-transform", !open && "rotate-90 rtl:-rotate-90")} />
          <span className="text-base font-bold">{label}</span>
          <span
            className={cn(
              "text-sm",
              state === "mixed" ? "text-warning" : state === "on" ? "text-success" : "text-muted-foreground",
            )}
          >
            {onCount} من {total}
          </span>
        </button>
        {actions}
        {onToggle && (
          <Switch
            aria-label={`${label}: تشغيل أو إيقاف المجموعة كاملة`}
            checked={state === "on"}
            disabled={disabled}
            onCheckedChange={(v) => onToggle(v)}
            className={cn(state === "mixed" && "data-unchecked:bg-warning/60")}
          />
        )}
      </div>
      {open && (
        <div id={id} className="divide-y border-t">
          {children}
        </div>
      )}
    </section>
  );
}

/** One switch row, 52px high, the whole row is the label. */
export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
  tag,
  onReset,
  extra,
  secondary,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  tag?: React.ReactNode;
  onReset?: () => void;
  extra?: React.ReactNode;
  /** controls that move to their own line on phones (placement, order) */
  secondary?: React.ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn("flex min-h-[52px] flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5", disabled && "opacity-60")}>
      <label htmlFor={id} className="flex min-w-[8rem] flex-1 cursor-pointer flex-col justify-center py-1">
        <span className="text-base">{label}</span>
        {hint && <span className="text-[13px] text-muted-foreground">{hint}</span>}
      </label>
      {tag}
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          title="إرجاع لإعداد الدور"
          aria-label={`إرجاع ${label} لإعداد الدور`}
          className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <RotateCcw className="size-4" />
        </button>
      )}
      {extra}
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
      {secondary && (
        <div className="flex items-center gap-1 max-md:order-last max-md:w-full max-md:justify-end md:order-none">
          {secondary}
        </div>
      )}
    </div>
  );
}

/** القائمة | المزيد: where a visible screen appears. */
export function PlacementToggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: Placement;
  onChange: (p: Placement) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={`مكان ظهور ${label}`}
      className={cn("flex shrink-0 rounded-md border p-0.5", disabled && "pointer-events-none opacity-40")}
    >
      {PLACEMENTS.map((p) => {
        const active = p.key === value;
        return (
          <button
            key={p.key}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(p.key)}
            className={cn(
              "h-10 rounded-[8px] px-3 text-sm font-medium",
              active ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {p.label}
          </button>
        );
      })}
    </div>
  );
}

/** Group menu: move every screen of the group to the main menu or to المزيد. */
export function GroupPlacementMenu({ label, onPick }: { label: string; onPick: (p: Placement) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`نقل مجموعة ${label}`}
        className="flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <EllipsisVertical className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>نقل المجموعة إلى</DropdownMenuLabel>
        {PLACEMENTS.map((p) => (
          <DropdownMenuItem key={p.key} className="h-11 text-base" onSelect={() => onPick(p.key)}>
            {p.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Three-way choice for bulk edit: no change / on / off. */
export function TriState<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; tone?: "success" | "danger" | "info" }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2">
      <span className="min-w-32 flex-1 text-base">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex rounded-md border p-0.5">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={cn(
                "h-10 rounded-[8px] px-3 text-sm font-medium",
                active
                  ? o.tone === "success"
                    ? "bg-success text-white"
                    : o.tone === "danger"
                      ? "bg-danger text-white"
                      : o.tone === "info"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
