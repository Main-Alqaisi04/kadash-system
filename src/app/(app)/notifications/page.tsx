import type { Metadata } from "next";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "الإشعارات" };

export default function Page() {
  return <ComingSoon title="الإشعارات" phase={8} description="التنبيهات الفورية عند الخلل أو اكتمال العمليات، والحركات العادية بدون إزعاج." />;
}
