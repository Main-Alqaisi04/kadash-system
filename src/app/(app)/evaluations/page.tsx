import type { Metadata } from "next";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "التقييم" };

export default function Page() {
  return <ComingSoon title="التقييم" phase={7} description="التقييم الذاتي وتقييم المدير على مرحلتين، والنتيجة النهائية." />;
}
