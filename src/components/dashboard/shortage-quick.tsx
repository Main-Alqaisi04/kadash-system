"use client";

import Link from "next/link";
import { CheckCheck, PackageMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { closeShortageAction } from "@/app/(app)/custody/actions";
import { formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";

type Row = { id: string; item: string; qty: number; unit: string; sender: string; receiver: string; senderUser: string | null };

/** FIXES_R1 57: «انوجدت» and «فقدان على فلان» right on the card (the loss goes on the sender; another person from the shortages page). */
export function ShortageQuick({ rows, total }: { rows: Row[]; total: number }) {
  const [pending, run] = useAction();
  return (
    <div className="space-y-2" data-testid="shortage-quick">
      {rows.map((r) => (
        <div key={r.id} className="rounded-lg border-2 border-danger/40 bg-danger/5 p-2.5">
          <p className="flex items-center gap-2 font-bold">
            <PackageMinus className="size-4 shrink-0 text-danger" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{r.item}</span>
            <span className="text-danger tabular-nums">{formatNumber(r.qty)} {r.unit}</span>
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">من {r.sender} إلى {r.receiver}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button size="sm" variant="success" className="h-10" disabled={pending} onClick={() => run(() => closeShortageAction(r.id, "found", null, ""), "سُجّل أنها انوجدت وسُلّمت ✓")}>
              <CheckCheck />
              انوجدت
            </Button>
            <Button size="sm" variant="danger" className="h-10" disabled={pending || !r.senderUser} onClick={() => run(() => closeShortageAction(r.id, "loss", r.senderUser, ""), `سُجّل الفقدان على ${r.sender} ✓`)}>
              فقدان على {r.sender.split(" ")[0]}
            </Button>
          </div>
        </div>
      ))}
      {total > rows.length && <Link href="/shortages" className="block text-center text-sm font-medium text-primary">كل المواد الناقصة ({formatNumber(total)})</Link>}
    </div>
  );
}
