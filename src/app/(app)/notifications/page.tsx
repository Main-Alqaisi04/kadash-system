import type { Metadata } from "next";
import { requireScreen } from "@/lib/auth";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "الإشعارات" };

export default async function Page() {
  await requireScreen("tasks.notifications");
  return <ComingSoon title="الإشعارات" phase={8} description="التنبيهات الفورية عند الخلل أو اكتمال العمليات، والحركات العادية بدون إزعاج." />;
}
