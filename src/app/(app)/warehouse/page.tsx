import type { Metadata } from "next";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "المستودع" };

export default function Page() {
  return <ComingSoon title="المستودع" phase={3} description="استلام بضاعة، تسليم لسائق أو موظف، استلام فائض مرتجع، وجرد المخزون." />;
}
