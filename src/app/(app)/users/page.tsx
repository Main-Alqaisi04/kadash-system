import type { Metadata } from "next";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "المستخدمون" };

export default function Page() {
  return <ComingSoon title="المستخدمون" phase={1} description="إضافة المستخدمين، الأدوار، المدير المباشر، الواجهات والصلاحيات وقوائم الاختيار." />;
}
