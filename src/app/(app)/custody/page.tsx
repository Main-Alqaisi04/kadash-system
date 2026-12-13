import type { Metadata } from "next";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "عهدتي" };

export default function Page() {
  return <ComingSoon title="عهدتي" phase={3} description="كل المواد والعدة المسجلة على اسمك، محسوبة من حركات التسليم المؤكدة." />;
}
