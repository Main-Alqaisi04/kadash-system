"use client";

import Link from "next/link";
import { useState } from "react";
import { Hammer, Search, TriangleAlert } from "lucide-react";
import { EmptyState } from "@/components/common/states";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNumber } from "@/lib/format";
import { matchesQuery } from "@/lib/search";
import { cn } from "@/lib/utils";

export type ToolRow = {
  itemId: string;
  name: string;
  unit: string;
  people: number;
  contractors: number;
  bad: number;
};

const cell = (n: number, unit: string, bad = false) => (n ? <span className={cn("font-bold tabular-nums", (n < 0 || bad) && "text-danger")}>{formatNumber(n)} {unit}</span> : <span className="text-muted-foreground">—</span>);

/** FIXES_R1 21: one simple list — المادة، عند الموظفين، عند المقاولين، تالفة/مفقودة. Negative numbers in red. */
export function ToolsView({ rows }: { rows: ToolRow[] }) {
  const [q, setQ] = useState("");
  const filtered = rows.filter((r) => !q.trim() || matchesQuery(r.name, q));
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم المادة" aria-label="بحث" className="ps-10" />
      </div>
      {filtered.length === 0 ? (
        <EmptyState icon={Hammer} title={rows.length ? "لا توجد نتائج" : "لا توجد عدة في العهدة بعد"} />
      ) : (
        <>
          <div className="hidden rounded-lg border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>المادة</TableHead>
                  <TableHead>عند الموظفين</TableHead>
                  <TableHead>عند المقاولين</TableHead>
                  <TableHead>تالفة/مفقودة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => (
                  <TableRow key={r.itemId}>
                    <TableCell className="max-w-96 font-medium whitespace-normal"><Link href={`/tools/where?item=${r.itemId}`} className="hover:underline">{r.name}</Link></TableCell>
                    <TableCell>{cell(r.people, r.unit)}</TableCell>
                    <TableCell>{cell(r.contractors, r.unit)}</TableCell>
                    <TableCell>{cell(r.bad, r.unit, true)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="space-y-2 md:hidden">
            {filtered.map((r) => (
              <li key={r.itemId} className="rounded-lg border bg-card px-3 py-2.5">
                <Link href={`/tools/where?item=${r.itemId}`} className="block font-medium leading-snug">{r.name}</Link>
                <dl className="mt-1.5 grid grid-cols-3 gap-2 text-sm">
                  {([["الموظفون", r.people, false], ["المقاولون", r.contractors, false], ["تالفة/مفقودة", r.bad, true]] as const).map(([l, n, bad]) => (
                    <div key={l}>
                      <dt className="flex items-center gap-1 text-xs text-muted-foreground">
                        {bad && n > 0 && <TriangleAlert className="size-3 text-danger" aria-hidden />}
                        {l}
                      </dt>
                      <dd>{cell(n, r.unit, bad)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
