import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { CustodyByProject } from "@/components/custody/custody-by-project";
import { requireScreen } from "@/lib/auth";

export const metadata: Metadata = { title: "عهدتي" };

export default async function CustodyPage() {
  const user = await requireScreen("custody.mine");
  return (
    <>
      <PageHeader
        title="عهدتي"
        description="كل ما هو مسجل على اسمك، محسوب من حركات التسليم المؤكدة. أزرار التسليم والإرجاع تأتي في المرحلة 3."
      />
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <CustodyByProject userId={user.id} self />
      </Suspense>
    </>
  );
}
