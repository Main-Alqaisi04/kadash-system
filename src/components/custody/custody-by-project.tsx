import { FileDown, Package } from "lucide-react";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { getStock, holdersOfUser } from "@/lib/data/stock";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI, ITEM_CLASS_UI } from "@/lib/ui-labels";

/** A person's custody, one section per project, each with its "إستلام عهدة" PDF. Server component. */
export async function CustodyByProject({ userId, self }: { userId: string; self: boolean }) {
  const holders = await holdersOfUser(userId);
  const stock = await getStock({ holderIds: holders.map((h) => h.id) });
  const groups = holders
    .map((h) => ({ holder: h, rows: stock.filter((s) => s.holderId === h.id) }))
    .filter((g) => g.rows.length > 0)
    .sort((a, b) => (a.holder.projectName ?? "").localeCompare(b.holder.projectName ?? "", "ar", { numeric: true }));

  if (!groups.length) {
    return (
      <EmptyState
        icon={Package}
        title={self ? "لا توجد عهدة على اسمك" : "لا توجد عهدة على اسمه"}
        description="تظهر هنا المواد والعدة بعد أول تسليم مؤكد أو استيراد الرصيد الافتتاحي."
      />
    );
  }

  return (
    <div className="space-y-4">
      {groups.map(({ holder, rows }) => (
        <section key={holder.id} className="rounded-lg border bg-card">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
            <div>
              <h2 className="text-lg font-bold">{holder.projectName ?? "بدون مشروع"}</h2>
              <p className="text-sm text-muted-foreground">{rows.length} سطر</p>
            </div>
            <a
              href={`/api/pdf/custody?holder=${holder.id}`}
              target="_blank"
              rel="noopener"
              className={buttonVariants({ variant: "outline" })}
            >
              <FileDown />
              طباعة إستلام عهدة
            </a>
          </header>
          <ul className="divide-y">
            {rows.map((r, i) => (
              <li key={`${r.itemId}-${r.condition}-${i}`} className="flex min-h-14 items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="font-medium">{r.itemName}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <StatusBadge tone={CONDITION_UI[r.condition].tone} className="h-6 text-xs">
                      {CONDITION_UI[r.condition].label}
                    </StatusBadge>
                    {r.itemClass !== "asset" && (
                      <StatusBadge tone={ITEM_CLASS_UI[r.itemClass].tone} className="h-6 text-xs">
                        {ITEM_CLASS_UI[r.itemClass].label}
                      </StatusBadge>
                    )}
                  </div>
                </div>
                <p className="shrink-0 text-lg font-bold tabular-nums">
                  {formatNumber(r.qty)} <span className="text-sm font-normal text-muted-foreground">{r.unitName}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
