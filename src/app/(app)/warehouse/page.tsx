import type { Metadata } from "next";
import { requireScreen } from "@/lib/auth";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "المستودع" };

export default async function Page() {
  await requireScreen("warehouse.receive", "warehouse.issue", "warehouse.returns", "warehouse.stock");
  return <ComingSoon title="المستودع" phase={3} description="استلام بضاعة، تسليم لسائق أو موظف، واستلام فائض مرتجع، والأرصدة." />;
}
