import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/common/states";

export const metadata: Metadata = { title: "مهامي" };

export default function TasksPage() {
  return (
    <>
      <PageHeader title="مهامي" description="كل ما ينتظرك مرتباً: متأخر، ثم معلق، ثم جديد." />
      <EmptyState description="تظهر هنا مهام التسليم والاستلام والصيانة والاعتماد عند وصولها." />
    </>
  );
}
