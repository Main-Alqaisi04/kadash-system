import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { TaskList } from "@/components/custody/task-list";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { getHolderStocks, getMyTasks, getReceivers } from "@/lib/data/transfers";
import { holdersOfUser } from "@/lib/data/stock";

export const metadata: Metadata = { title: "مهامي" };

async function Tasks({ userId }: { userId: string }) {
  const [tasks, holders, receivers] = await Promise.all([getMyTasks(userId), holdersOfUser(userId), getReceivers()]);
  const stocks = await getHolderStocks(holders);
  return <TaskList tasks={tasks} holders={stocks} receivers={receivers} />;
}

export default async function TasksPage() {
  const user = await requireScreen("tasks.mine");
  return (
    <>
      <PageHeader title="مهامي" description="كل ما ينتظرك مرتباً: متأخر، ثم معلق، ثم جديد." />
      <div className="mb-3">
        <LiveRefresh tables={["tasks", "transfers"]} />
      </div>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <Tasks userId={user.id} />
      </Suspense>
    </>
  );
}
