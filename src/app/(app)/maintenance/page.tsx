import type { Metadata } from "next";
import { requireScreen } from "@/lib/auth";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "الصيانة" };

export default async function Page() {
  await requireScreen("maintenance.inbox");
  return <ComingSoon title="الصيانة" phase={6} description="طلبات الصيانة الواردة، الإسناد لموظف الصيانة، ومتابعة التنفيذ حتى الإنجاز." />;
}
