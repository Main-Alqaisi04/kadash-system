import type { Metadata } from "next";
import { requireScreen } from "@/lib/auth";
import { ComingSoon } from "@/components/common/coming-soon";

export const metadata: Metadata = { title: "المشاريع" };

export default async function Page() {
  await requireScreen("projects.list");
  return <ComingSoon title="المشاريع" phase={2} description="المشاريع والمباني والطوابق والشقق ونماذج الشقق، والمواد والعدة." />;
}
