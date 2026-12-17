"use client";

import { useEffect, useState } from "react";
import { globalSearchAction, type SearchHit } from "@/app/(app)/search-actions";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { MicButton } from "@/components/common/mic-button";
import type { NavItem } from "@/lib/nav";

/**
 * Global search (Ctrl+K): screens, plus items, people (admin), apartments and document / ticket numbers.
 */
export function SearchDialog({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);

  // data search (items, people, apartments, document and ticket numbers), after a short pause in typing
  useEffect(() => {
    if (query.trim().length < 2) {
      const clear = setTimeout(() => setHits([]), 0);
      return () => clearTimeout(clear);
    }
    let live = true;
    const t = setTimeout(() => globalSearchAction(query).then((h) => live && setHits(h)).catch(() => {}), 250);
    return () => { live = false; clearTimeout(t); };
  }, [query]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 w-full max-w-md items-center gap-2 rounded-md border bg-background px-3 text-start text-muted-foreground hover:border-primary/40"
      >
        <Search className="size-5" />
        <span className="flex-1">بحث شامل…</span>
        <kbd dir="ltr" className="rounded border bg-muted px-1.5 text-xs">
          Ctrl K
        </kbd>
      </button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <div className="relative">
          <CommandInput placeholder="شاشة، مادة، شخص، شقة، رقم سند أو تذكرة…" value={query} onValueChange={setQuery} />
          <MicButton onText={setQuery} className="absolute end-10 top-1/2 -translate-y-1/2" />
        </div>
        <CommandList>
          <CommandEmpty>لا توجد نتائج</CommandEmpty>
          {[...new Set(hits.map((h) => h.group))].map((g) => (
            <CommandGroup key={g} heading={g}>
              {hits.filter((h) => h.group === g).map((h) => (
                <CommandItem key={h.group + h.id} value={`${query} ${h.label} ${h.id}`} onSelect={() => { setOpen(false); router.push(h.href); }} className="h-11 text-base">
                  {h.label}{h.sub && <span className="ms-2 text-sm text-muted-foreground">{h.sub}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          <CommandGroup heading="الشاشات">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <CommandItem
                  key={item.key}
                  value={item.label}
                  onSelect={() => {
                    setOpen(false);
                    router.push(item.href);
                  }}
                  className="h-11 text-base"
                >
                  <Icon className="size-5" />
                  {item.label}
                </CommandItem>
              );
            })}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
