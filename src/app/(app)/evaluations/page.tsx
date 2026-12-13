import type { Metadata } from "next";
import { requireScreen } from "@/lib/auth";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "التقييم" };

export default async function Page() {
  await requireScreen("evaluations.mine");
  return <ComingSoon title="التقييم" phase={7} description="التقييم الذاتي وتقييم المدير على مرحلتين، والنتيجة النهائية." />;
}
