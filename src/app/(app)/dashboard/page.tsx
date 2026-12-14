import { Suspense } from "react";
import type { Metadata } from "next";
import { LiveFeed, ProjectsByWaste, TopNumbers } from "@/components/dashboard/top-strip";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { ComingSoonCard, SectionCard, SectionCardSkeleton } from "@/components/dashboard/section-card";
import { ErrorState } from "@/components/common/states";
import { requireScreen, type CurrentUser } from "@/lib/auth";
import { cardsFor, type DashboardCard } from "@/lib/dashboard/cards";
import { DASHBOARD_LOADERS } from "@/lib/data/dashboard";
import { screenByKey } from "@/lib/nav";

export const metadata: Metadata = { title: "اللوحة" };

async function FilledCard({ card, user }: { card: DashboardCard; user: CurrentUser }) {
  const href = user.isAdmin || user.access.has(card.screen) ? screenByKey(card.screen)?.href : undefined;
  const data = await DASHBOARD_LOADERS[card.key](user).catch(() => null);
  if (!data) return <ErrorState title={`تعذّر تحميل ${card.title}`} description="حدّث الصفحة بعد قليل." />;
  return <SectionCard card={card} data={data} href={href} />;
}

export default async function DashboardPage() {
  const user = await requireScreen("admin.dashboard");
  const cards = cardsFor(user);
  // Admins hear every change through audit_log; each filled card also lists its own tables.
  const tables = [
    ...(user.isAdmin ? ["audit_log"] : ["notifications"]),
    "tasks", "close_approvals", "incidents", "material_requests",
    ...cards.filter((c) => DASHBOARD_LOADERS[c.key]).flatMap((c) => c.tables),
  ];

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">اللوحة</h1>
          <p className="text-muted-foreground">
            {user.isAdmin ? "ملخص كل أقسام الشركة" : "ملخص أقسامك وفريقك"}
          </p>
        </div>
        <LiveRefresh tables={tables} />
      </div>
      <Suspense fallback={null}><TopNumbers /></Suspense>
      <Suspense fallback={null}><LiveFeed user={user} /></Suspense>
      <Suspense fallback={null}><ProjectsByWaste /></Suspense>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) =>
          DASHBOARD_LOADERS[card.key] ? (
            <Suspense key={card.key} fallback={<SectionCardSkeleton card={card} />}>
              <FilledCard card={card} user={user} />
            </Suspense>
          ) : (
            <ComingSoonCard key={card.key} card={card} />
          ),
        )}
      </div>
    </>
  );
}
