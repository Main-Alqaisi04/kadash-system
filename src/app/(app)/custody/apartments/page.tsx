import type { Metadata } from "next";
import { Suspense } from "react";
import { Home } from "lucide-react";
import { EmptyState, CardListSkeleton, PageHeader } from "@/components/common/states";
import { CustodyActions } from "@/components/custody/custody-actions";
import { buttonVariants } from "@/components/ui/button";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { getHolders, getStock } from "@/lib/data/stock";
import { getHolderStocks, getReceivers } from "@/lib/data/transfers";
import { formatNumber } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";
import { FileDown } from "lucide-react";

export const metadata: Metadata = { title: "عهدة الشقق" };

/** Custody parked in apartments, floors and with contractors of my projects, with the actions of the site staff. */
async function Body() {
  const [holders, receivers] = await Promise.all([getHolders(), getReceivers()]);
  const mine = [...holders.values()].filter((h) => ["apartment", "floor", "party"].includes(h.kind));
  const stocks = await getHolderStocks(mine);
  const stock = await getStock({ holderIds: stocks.map((s) => s.id) });
  if (!stocks.length) {
    return <EmptyState icon={Home} title="لا توجد عهدة في الشقق بعد" description="تظهر هنا المواد بعد أن يؤكد المشرف استلامها لشقة أو مقاول." />;
  }
  const byProject = new Map<string, typeof stocks>();
  for (const s of stocks) {
    const h = holders.get(s.id)!;
    const key = h.projectName ?? "بدون مشروع";
    byProject.set(key, [...(byProject.get(key) ?? []), s]);
  }
  return (
    <div className="space-y-6">
      {[...byProject].map(([project, list]) => (
        <section key={project} className="space-y-3">
          <h2 className="text-lg font-bold">{project}</h2>
          {list.map((s) => {
            const h = holders.get(s.id)!;
            const rows = stock.filter((r) => r.holderId === s.id);
            return (
              <article key={s.id} className="rounded-lg border bg-card">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
                  <div>
                    <h3 className="font-bold">{h.name}</h3>
                    <p className="text-sm text-muted-foreground">{h.roleName} · {rows.length} سطر</p>
                  </div>
                  <a href={`/api/pdf/custody?holder=${s.id}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline" })}>
                    <FileDown className="size-5" />
                    طباعة إستلام عهدة
                  </a>
                </header>
                <ul className="divide-y">
                  {rows.map((r) => (
                    <li key={`${r.itemId}-${r.condition}`} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="min-w-0 flex-1 truncate">{r.itemName}</span>
                      <span className="font-bold">{formatNumber(r.qty)} <span className="font-normal text-muted-foreground">{r.unitName}</span></span>
                      <span className="text-sm text-muted-foreground">{CONDITION_UI[r.condition].label}</span>
                    </li>
                  ))}
                </ul>
                <div className="border-t p-3">
                  <CustodyActions holders={[s]} receivers={receivers} compact />
                </div>
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}

export default async function ApartmentsCustodyPage() {
  await requireScreen("custody.apartments");
  return (
    <>
      <PageHeader title="عهدة الشقق" description="ما هو معلق في الشقق وعند المقاولين في مشاريعك. سجّل الاستهلاك أو أرجع الفائض أو سلّمه لغيرك." />
      <div className="mb-3">
        <LiveRefresh tables={["transfers"]} />
      </div>
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <Body />
      </Suspense>
    </>
  );
}
