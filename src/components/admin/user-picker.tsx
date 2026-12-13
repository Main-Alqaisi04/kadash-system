"use client";

import { useState } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type PickUser = { id: string; fullName: string; username: string; roleName: string };

function Trigger({ label, muted, invalid }: { label: string; muted?: boolean; invalid?: boolean }) {
  return (
    <PopoverTrigger
      aria-invalid={invalid}
      className={cn(
        "flex h-12 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-start text-base md:h-10 dark:bg-input/30",
        muted && "text-muted-foreground",
        invalid && "border-destructive",
      )}
    >
      <span className="truncate">{label}</span>
      <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
    </PopoverTrigger>
  );
}

function List({
  users,
  isSelected,
  onPick,
  none,
}: {
  users: PickUser[];
  isSelected: (id: string) => boolean;
  onPick: (id: string | null) => void;
  none?: string;
}) {
  return (
    <Command
      filter={(value, search) => (value.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0)}
    >
      <CommandInput placeholder="ابحث بالاسم أو اسم المستخدم…" className="h-11 text-base" />
      <CommandList className="max-h-72">
        <CommandEmpty>لا توجد نتائج</CommandEmpty>
        <CommandGroup>
          {none && (
            <CommandItem value={`__none ${none}`} onSelect={() => onPick(null)} className="h-11 text-base">
              <span className="flex-1 text-muted-foreground">{none}</span>
            </CommandItem>
          )}
          {users.map((u) => (
            <CommandItem
              key={u.id}
              value={`${u.fullName} ${u.username} ${u.roleName}`}
              onSelect={() => onPick(u.id)}
              className="h-12 text-base"
            >
              <Check className={cn("size-4", isSelected(u.id) ? "opacity-100" : "opacity-0")} />
              <span className="flex-1 truncate">
                {u.fullName}
                <span className="ms-2 text-sm text-muted-foreground">{u.roleName}</span>
              </span>
              <span dir="ltr" className="text-sm text-muted-foreground">
                {u.username}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

/** Searchable single choice (e.g. direct manager), with an optional "none" row. */
export function UserSelect({
  users,
  value,
  onChange,
  placeholder = "اختر…",
  none,
  invalid,
}: {
  users: PickUser[];
  value: string | null;
  onChange: (id: string | null) => void;
  placeholder?: string;
  none?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = users.find((u) => u.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Trigger label={current ? current.fullName : (none ?? placeholder)} muted={!current} invalid={invalid} />
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
        <List
          users={users}
          none={none}
          isSelected={(id) => id === value}
          onPick={(id) => {
            onChange(id);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Searchable multi choice with removable chips. */
export function UserMultiSelect({
  users,
  value,
  onChange,
  placeholder = "إضافة أشخاص…",
}: {
  users: PickUser[];
  value: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = new Set(value);
  const byId = new Map(users.map((u) => [u.id, u]));
  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <Trigger label={value.length ? `${placeholder} (${value.length} مختار)` : placeholder} muted />
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
          <List
            users={users}
            isSelected={(id) => selected.has(id)}
            onPick={(id) => {
              if (!id) return;
              onChange(selected.has(id) ? value.filter((v) => v !== id) : [...value, id]);
            }}
          />
        </PopoverContent>
      </Popover>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((id) => {
            const u = byId.get(id);
            if (!u) return null;
            return (
              <li key={id} className="flex h-10 items-center gap-1 rounded-full border bg-muted/50 ps-3 text-sm">
                {u.fullName}
                <button
                  type="button"
                  onClick={() => onChange(value.filter((v) => v !== id))}
                  aria-label={`إزالة ${u.fullName}`}
                  className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:text-danger"
                >
                  <X className="size-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
