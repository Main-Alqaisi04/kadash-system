import type { Metadata } from "next";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "اللوحة" };

export default function Page() {
  return <ComingSoon title="اللوحة" phase={9} description="أرقام المعلق والمتأخر والتنبيهات، ونبض الشركة المباشر، والمشاريع حسب لون الهدر." />;
}
