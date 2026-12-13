import type { Metadata } from "next";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "المشاريع" };

export default function Page() {
  return <ComingSoon title="المشاريع" phase={2} description="المشاريع والمباني والطوابق والشقق ونماذج الشقق، والمواد والعدة." />;
}
