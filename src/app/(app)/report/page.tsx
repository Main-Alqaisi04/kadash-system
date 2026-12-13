import type { Metadata } from "next";
import { requireScreen } from "@/lib/auth";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "بلاغ سريع" };

export default async function Page() {
  await requireScreen("reports.new");
  return <ComingSoon title="بلاغ سريع" phase={4} description="إبلاغ عن مادة تالفة أو عدة مفقودة، مع صورة، ليصل تنبيه فوري للمدير والأدمن." />;
}
