import type { Metadata } from "next";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "الصيانة" };

export default function Page() {
  return <ComingSoon title="الصيانة" phase={6} description="طلبات الصيانة الواردة، الإسناد لموظف الصيانة، ومتابعة التنفيذ حتى الإنجاز." />;
}
