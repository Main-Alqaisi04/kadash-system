import type { Metadata } from "next";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "الإعدادات" };

export default function Page() {
  return <ComingSoon title="الإعدادات" phase={1} description="مدد التعليق، العمليات التي تحتاج اعتماداً، ساعات الهدوء، ومفاتيح الأسعار والذكاء الاصطناعي." />;
}
