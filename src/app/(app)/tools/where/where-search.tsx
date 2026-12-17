"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { matchesQuery } from "@/lib/search";

/** Type to find an item; tapping one opens «وين هي؟» for it. */
export function WhereSearch({ items }: { items: { id: string; name: string; unit: string }[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const found = useMemo(() => (q.trim() ? items.filter((i) => matchesQuery(i.name, q)).slice(0, 12) : []), [items, q]);
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input autoFocus aria-label="ابحث عن عدة أو مادة" placeholder="مثال: آلة حاسبة، مثقاب…" className="h-12 ps-10 text-base" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {found.length > 0 && (
        <ul className="divide-y rounded-xl border bg-card">
          {found.map((i) => (
            <li key={i.id}>
              <button type="button" className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-start hover:bg-muted" onClick={() => router.push(`/tools/where?item=${i.id}`)}>
                <span className="font-medium">{i.name}</span>
                <span className="text-sm text-muted-foreground">{i.unit}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {q.trim() && !found.length && <p className="rounded-md border border-dashed p-3 text-center text-muted-foreground">لا نتائج لهذا الاسم.</p>}
    </div>
  );
}
