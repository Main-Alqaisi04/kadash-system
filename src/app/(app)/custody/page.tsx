import type { Metadata } from "next";
import { requireScreen } from "@/lib/auth";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "عهدتي" };

export default async function Page() {
  await requireScreen("custody.mine");
  return <ComingSoon title="عهدتي" phase={3} description="كل المواد والعدة المسجلة على اسمك، محسوبة من حركات التسليم المؤكدة." />;
}
