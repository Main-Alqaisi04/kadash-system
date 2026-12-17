"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, Search, UserRound } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MicButton } from "@/components/common/mic-button";
import { matchesQuery } from "@/lib/search";
import { rememberChoiceAction } from "@/lib/choice-actions";
import { cn } from "@/lib/utils";

export type PersonOption = { id: string; name: string; role: string; sub?: string };

/** initials from the name only: "حسن (حارس)" → "ح", never the bracket */
const initials = (name: string) => name.replace(/[(（\[].*$/, "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("");

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-base font-bold text-primary", className)}>
      {initials(name) || <UserRound className="size-5" />}
    </span>
  );
}

/**
 * V3 R1-F: ONE person picker for the whole system. A big button shows the chosen person (avatar, name, role); it opens a
 * search sheet with people grouped by role. `remember` saves the choice as this user's last chosen person.
 */
export function PersonPicker({
  people,
  value,
  onChange,
  label = "اختر الشخص",
  remember = false,
  disabled,
  quick = [],
}: {
  people: PersonOption[];
  value: string | null;
  onChange: (id: string) => void;
  label?: string;
  remember?: boolean;
  disabled?: boolean;
  /** ids shown as one-tap shortcuts under the button (the last people I delivered to) */
  quick?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const chosen = people.find((p) => p.id === value) ?? null;
  const groups = useMemo(() => {
    const t = q.trim();
    const list = t ? people.filter((p) => matchesQuery(`${p.name} ${p.role} ${p.sub ?? ""}`, t)) : people;
    const m = new Map<string, PersonOption[]>();
    for (const p of list) m.set(p.role, [...(m.get(p.role) ?? []), p]);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "ar"));
  }, [people, q]);

  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} aria-label={label}
        className="flex min-h-16 w-full items-center gap-3 rounded-xl border-2 bg-card p-3 text-start hover:bg-muted disabled:opacity-50">
        {chosen ? <Avatar name={chosen.name} /> : <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><UserRound className="size-5" aria-hidden /></span>}
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold">{chosen ? chosen.name : label}</span>
          <span className="block text-sm text-muted-foreground">{chosen ? [chosen.role, chosen.sub].filter(Boolean).join(" · ") : "اضغط للاختيار"}</span>
        </span>
        <ChevronLeft className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </button>
      {quick.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2" aria-label="الأخيرون">
          {quick.map((id) => people.find((p) => p.id === id)).filter((p): p is PersonOption => !!p).slice(0, 3).map((p) => (
            <button key={p.id} type="button" disabled={disabled} aria-pressed={p.id === value} onClick={() => { onChange(p.id); if (remember) void rememberChoiceAction("person", p.id); }}
              className={cn("inline-flex h-10 items-center gap-2 rounded-full border bg-card ps-1 pe-3 text-sm font-medium hover:bg-muted", p.id === value && "border-success bg-success/10")}>
              <Avatar name={p.name} className="size-8 text-sm" />
              {p.name}
            </button>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ(""); }}>
        <DialogContent className="flex max-h-[85dvh] flex-col gap-3 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription className="sr-only">ابحث بالاسم أو الدور ثم اضغط على الشخص</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input autoFocus aria-label="بحث عن شخص" placeholder="ابحث بالاسم…" className="h-12 ps-10 text-base" value={q} onChange={(e) => setQ(e.target.value)} />
            {!q && <MicButton onText={setQ} className="absolute end-2 top-1/2 -translate-y-1/2" />}
          </div>
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
            {!groups.length && <p className="p-6 text-center text-muted-foreground">لا يوجد أحد بهذا الاسم.</p>}
            {groups.map(([role, list]) => (
              <section key={role} className="mb-3">
                <h3 className="mb-1 px-1 text-sm font-bold text-muted-foreground">{role}</h3>
                <ul className="space-y-1.5">
                  {list.map((p) => (
                    <li key={p.id}>
                      <button type="button" aria-pressed={p.id === value}
                        onClick={() => { onChange(p.id); if (remember) void rememberChoiceAction("person", p.id); setOpen(false); setQ(""); }}
                        className={cn("flex min-h-14 w-full items-center gap-3 rounded-lg border p-2 text-start hover:bg-muted", p.id === value && "border-success bg-success/10")}>
                        <Avatar name={p.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold">{p.name}</span>
                          {p.sub && <span className="block text-sm text-muted-foreground">{p.sub}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
