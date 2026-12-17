"use client";

import { cn } from "@/lib/utils";

export type ChipOption = { id: string; label: string };

/** Pick any number of options as toggle chips (roles, departments, projects): the selection is a list of ids. */
export function ChipMulti({
  options,
  value,
  onChange,
  label,
  invalid,
}: {
  options: ChipOption[];
  value: string[];
  onChange: (ids: string[]) => void;
  label: string;
  invalid?: boolean;
}) {
  const on = new Set(value);
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", invalid && "rounded-md ring-1 ring-destructive p-1")}>
      {options.map((o) => {
        const sel = on.has(o.id);
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={sel}
            onClick={() => onChange(sel ? value.filter((v) => v !== o.id) : [...value, o.id])}
            className={cn(
              "h-11 max-w-full truncate rounded-full border px-4 font-medium",
              sel ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted",
            )}
          >
            {sel ? "✓ " : ""}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
