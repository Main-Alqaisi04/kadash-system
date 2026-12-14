import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { FeedbackBoard } from "@/components/customers/feedback-board";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { listFeedback } from "@/lib/data/customers";

export const metadata: Metadata = { title: "تقييمات الصيانة" };

export default async function Page() {
  await requireScreen("customers.maintenance_ratings");
  const rows = await listFeedback("maintenance");
  return (
    <>
      <PageHeader title="تقييمات الصيانة" description="تقييم الزبون لكل تذكرة بعد الإنجاز." />
      <LiveRefresh tables={["customer_feedback"]} />
      <FeedbackBoard rows={rows} apartments={[]} canEdit={false} kind="maintenance" />
    </>
  );
}
