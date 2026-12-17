import { ExportMenu } from "@/components/common/export-menu";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { TransferHistory } from "@/components/custody/transfer-history";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireUser } from "@/lib/auth";
import { ammanDay } from "@/lib/format";
import { getRecentTransfers } from "@/lib/data/transfers";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "الشحنات بالطريق" };

type View = "transit" | "today" | "received" | "handed" | "late";
const MOVES = ["issue", "handover", "return"] as const;
const DONE = ["confirmed", "partial", "closed"];
const VIEWS: Record<View, { title: string; description: string; empty: string }> = {
  transit: { title: "الشحنات بالطريق", description: "تسليمات لم يؤكد مستلمها بعد.", empty: "لا توجد شحنات بالطريق." },
  today: { title: "حركة اليوم", description: "كل التسليمات والإرجاعات اليوم.", empty: "لا حركة اليوم بعد." },
  received: { title: "المستلم اليوم", description: "تسليمات من المستودع أكّد مستلموها اليوم.", empty: "لا استلامات مؤكدة اليوم." },
  handed: { title: "المسلَّم اليوم", description: "تسليمات من حامل إلى آخر أُكدت اليوم.", empty: "لا تسليمات مؤكدة اليوم." },
  late: { title: "الشحنات المتأخرة", description: "بالطريق منذ أكثر من المدة المسموحة.", empty: "لا شحنات متأخرة." },
};

const hoursSince = (iso: string) => (Date.now() - new Date(iso).getTime()) / 3_600_000;

/** The same rule the dashboard card counts with, so the number you tapped equals the rows you see. */
async function List({ view }: { view: View }) {
  const today = ammanDay();
  const isToday = (iso: string | null) => !!iso && ammanDay(iso) === today;
  if (view === "transit") return <TransferHistory rows={await getRecentTransfers([...MOVES], ["pending"], 50)} empty={VIEWS.transit.empty} />;
  if (view === "late") {
    const supabase = await createClient();
    const { data: sla } = await supabase.from("settings").select("value").eq("key", "sla").maybeSingle();
    const hours = Number((sla?.value as { handover?: { late?: number } } | null)?.handover?.late ?? 24);
    const rows = (await getRecentTransfers([...MOVES], ["pending"], 100)).filter((r) => r.at && hoursSince(r.at) >= hours);
    return <TransferHistory rows={rows} empty={VIEWS.late.empty} />;
  }
  if (view === "received") return <TransferHistory rows={(await getRecentTransfers(["issue"], DONE, 100)).filter((r) => isToday(r.at))} empty={VIEWS.received.empty} />;
  if (view === "handed") return <TransferHistory rows={(await getRecentTransfers(["handover"], DONE, 100)).filter((r) => isToday(r.at))} empty={VIEWS.handed.empty} />;
  const rows = (await getRecentTransfers([...MOVES], ["pending", "confirmed", "partial", "rejected"], 100)).filter((r) => isToday(r.at));
  return <TransferHistory rows={rows} empty={VIEWS.today.empty} />;
}

/** V3: the transfers behind each number of the transport card (first 100), newest first. Each row opens the receipt page. */
export default async function TransfersPage({ searchParams }: PageProps<"/transfers">) {
  await requireUser();
  const sp = await searchParams;
  const view: View = sp.today === "1" ? "today" : (["received", "handed", "late"] as const).find((v) => v === sp.view) ?? "transit";
  const v = VIEWS[view];
  return (
    <>
      <PageHeader title={v.title} description={v.description} actions={<ExportMenu section="transfers" />} />
      <div className="mx-auto max-w-2xl space-y-3">
        <LiveRefresh tables={["transfers"]} />
        <Suspense fallback={<CardListSkeleton count={3} />}>
          <List view={view} />
        </Suspense>
      </div>
    </>
  );
}
