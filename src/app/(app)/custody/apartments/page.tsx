import type { Metadata } from "next";
import { Suspense } from "react";
import { FileDown, Home, ListChecks, Undo2, Building2, Gauge } from "lucide-react";
import { EmptyState, CardListSkeleton, PageHeader } from "@/components/common/states";
import { SectionCard } from "@/components/common/kit";
import { StatusBadge } from "@/components/common/status-badge";
import { CustodyActions } from "@/components/custody/custody-actions";
import { buttonVariants } from "@/components/ui/button";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { InlineRequest } from "@/components/engineer/inline-request";
import { SurplusCard, type SurplusRequest } from "@/components/engineer/surplus-card";
import { requireScreen, type CurrentUser } from "@/lib/auth";
import { listProjects } from "@/lib/data/projects";
import { getHolders, getStock } from "@/lib/data/stock";
import { getHolderStocks, getReceivers } from "@/lib/data/transfers";
import { getItemOptions, getRequestNumbers, getRequestTargets, listRequests } from "@/lib/data/waste";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "لوحة مهندس المشروع" };

async function NewRequestCard({ user }: { user: CurrentUser }) {
  if (!(user.isAdmin || user.access.has("projects.requests"))) return null;
  const [targets, items] = await Promise.all([getRequestTargets(), getItemOptions(true)]);
  if (!targets.length) return null;
  return (
    <SectionCard title="طلب مواد جديد للشقة / الطابق" icon={ListChecks} tone="info">
      <InlineRequest targets={targets} items={items} />
    </SectionCard>
  );
}

/** The projects the engineer works on, as a chip under the title (design-refs/02). */
async function ProjectChips() {
  const names = (await listProjects()).filter((p) => p.status === "active").map((p) => p.name).slice(0, 4);
  if (!names.length) return null;
  return (
    <div className="mb-3 flex flex-wrap gap-2" data-testid="project-chips">
      {names.map((n) => (
        <span key={n} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-sm text-muted-foreground">
          <Building2 className="size-4" />
          {n}
        </span>
      ))}
    </div>
  );
}

/** العهدة المعلقة بالشقق: one table row per apartment, floor or contractor with the row actions. */
async function CustodyTable() {
  const [holders, receivers] = await Promise.all([getHolders(), getReceivers()]);
  const mine = [...holders.values()].filter((h) => ["apartment", "floor", "party"].includes(h.kind));
  const stocks = await getHolderStocks(mine);
  const stock = await getStock({ holderIds: stocks.map((s) => s.id) });
  return (
    <SectionCard title="العهدة المعلقة بالشقق (قيد العمل والتركيب)" icon={Building2} tone="warning" count={stocks.length || undefined}>
      {!stocks.length ? (
        <EmptyState icon={Home} title="لا توجد عهدة في الشقق بعد" description="تظهر هنا المواد بعد أن يؤكد المشرف استلامها لشقة أو مقاول." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-start text-base">
            <thead>
              <tr className="bg-muted/60 text-sm text-muted-foreground">
                <th className="p-2 text-start font-medium">الشقة / الجهة</th>
                <th className="p-2 text-start font-medium">المواد</th>
                <th className="p-2 text-start font-medium">الحالة</th>
                <th className="p-2 text-start font-medium">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {stocks.map((s) => {
                const h = holders.get(s.id)!;
                const rows = stock.filter((r) => r.holderId === s.id);
                return (
                  <tr key={s.id} className="align-top">
                    <td className="p-2 font-bold">
                      {h.name}
                      <span className="block text-sm font-normal text-muted-foreground">{h.projectName ?? ""}</span>
                    </td>
                    <td className="p-2">
                      {rows.slice(0, 3).map((r) => (
                        <span key={`${r.itemId}-${r.condition}`} className="block">
                          {r.itemName} {formatNumber(r.qty)} {r.unitName}
                        </span>
                      ))}
                      {rows.length > 3 && <span className="text-sm text-muted-foreground">+{rows.length - 3} أخرى</span>}
                    </td>
                    <td className="p-2">
                      <StatusBadge tone="warning">قيد التركيب (معلق)</StatusBadge>
                    </td>
                    <td className="min-w-52 p-2">
                      <CustodyActions holders={[s]} receivers={receivers} compact />
                      <a href={`/api/pdf/custody?holder=${s.id}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm", className: "mt-2" })}>
                        <FileDown className="size-4" />
                        إستلام عهدة
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}

async function SurplusPanel() {
  const reqs = (await listRequests()).filter((r) => ["issued", "in_use"].includes(r.status)).slice(0, 6);
  const out: SurplusRequest[] = [];
  for (const r of reqs) {
    const nums = await getRequestNumbers(r.id);
    out.push({
      id: r.id,
      label: r.label,
      lines: r.lines.map((l) => {
        const n = nums.get(l.itemId);
        return { itemName: l.itemName, unit: l.unitName, expected: l.expected, received: n?.received ?? l.received ?? 0, returnedOk: n?.returnedOk ?? l.returnedOk ?? 0, greenPct: 100, yellowPct: 125 };
      }),
    });
  }
  return (
    <SectionCard title="إرجاع فائض المواد إلى المستودع" icon={Undo2} tone="success">
      <SurplusCard requests={out} />
    </SectionCard>
  );
}

/** تقييم الاستهلاك النهائي للشقق: coloured card per apartment with its final consumption. */
async function FinalTiles() {
  const closed = (await listRequests()).filter((r) => r.status === "closed" && r.apartmentId);
  const by = new Map<string, { label: string; consumed: number; unit: string; color: "green" | "yellow" | "red" | "none" }>();
  const rank = { none: 0, green: 1, yellow: 2, red: 3 };
  for (const r of closed) {
    const e = by.get(r.apartmentId!) ?? { label: r.label.split("·").pop()?.trim() ?? r.label, consumed: 0, unit: "", color: "none" as const };
    for (const l of r.lines) {
      e.consumed += l.consumed ?? 0;
      e.unit = e.unit || l.unitName;
      const c = (l.finalColor ?? "none") as "green" | "yellow" | "red" | "none";
      if (rank[c] > rank[e.color]) e.color = c;
    }
    by.set(r.apartmentId!, e);
  }
  const tiles = [...by.values()].slice(0, 9);
  return (
    <SectionCard title="تقييم الاستهلاك النهائي للشقق" icon={Gauge} tone="info">
      {tiles.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tiles.map((t) => (
            <li key={t.label} className={cn("rounded-xl border p-3", t.color === "red" ? "border-danger/40 bg-danger/10" : t.color === "yellow" ? "border-warning/50 bg-warning/12" : "border-success/40 bg-success/10")}>
              <p className="font-bold">{t.label}</p>
              <p className={cn("text-[17px]", t.color === "red" ? "text-danger" : t.color === "yellow" ? "text-warning" : "text-success")}>
                استهلاك {formatNumber(t.consumed)} {t.unit} ({t.color === "red" ? "أحمر - تجاوز" : t.color === "yellow" ? "أصفر" : "أخضر"})
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">لا توجد طلبات مغلقة بعد.</p>
      )}
    </SectionCard>
  );
}

export default async function ApartmentsCustodyPage() {
  const user = await requireScreen("custody.apartments");
  return (
    <>
      <PageHeader title="لوحة مهندس المشروع - طلب وإدارة المواد للشقق" description="اطلب المواد، تابع ما هو معلق في الشقق، وأرجع الفائض." />
      <Suspense fallback={null}>
        <ProjectChips />
      </Suspense>
      <div className="mb-3">
        <LiveRefresh tables={["transfers", "material_requests"]} />
      </div>
      <div className="space-y-4">
        <Suspense fallback={null}>
          <NewRequestCard user={user} />
        </Suspense>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <Suspense fallback={<CardListSkeleton count={2} />}>
            <CustodyTable />
          </Suspense>
          <Suspense fallback={<CardListSkeleton count={1} />}>
            <SurplusPanel />
          </Suspense>
        </div>
        <Suspense fallback={<CardListSkeleton count={1} />}>
          <FinalTiles />
        </Suspense>
      </div>
    </>
  );
}
