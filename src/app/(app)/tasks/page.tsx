import type { Metadata } from "next";
import { requireScreen } from "@/lib/auth";
import { EmptyState, PageHeader } from "@/components/common/states";

export const metadata: Metadata = { title: "مهامي" };

export default async function TasksPage() {
  await requireScreen("tasks.mine");
  return (
    <>
      <PageHeader title="مهامي" description="كل ما ينتظرك مرتباً: متأخر، ثم معلق، ثم جديد." />
      <EmptyState description="تظهر هنا مهام التسليم والاستلام والصيانة والاعتماد عند وصولها." />
    </>
  );
}
