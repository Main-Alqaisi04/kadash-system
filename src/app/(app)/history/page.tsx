import type { Metadata } from "next";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "السجل (History)" };

export default function Page() {
  return <ComingSoon title="السجل (History)" phase={8} description="العمليات المكتملة والمعتمدة بكل تفاصيلها، مع البحث والطباعة والتصدير." />;
}
