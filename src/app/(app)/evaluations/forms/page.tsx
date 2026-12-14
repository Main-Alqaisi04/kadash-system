import type { Metadata } from "next";
import { Suspense } from "react";
import { CardListSkeleton, PageHeader } from "@/components/common/states";
import { TemplateManager } from "@/components/evaluations/template-manager";
import { requireScreen } from "@/lib/auth";
import { cycleDefaults, listPeople, listTemplates } from "@/lib/data/evaluations";

export const metadata: Metadata = { title: "بناء الفورمات" };

async function Content() {
  const [templates, people, { days }] = await Promise.all([listTemplates(), listPeople(), cycleDefaults()]);
  return <TemplateManager templates={templates} people={people} defaultDays={days} />;
}

export default async function Page() {
  await requireScreen("evaluations.forms");
  return (
    <>
      <PageHeader title="بناء الفورمات" description="ابنِ الفورم، اعتمده، ثم أرسله لجمهور تختاره بتاريخ بداية ونهاية." />
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <Content />
      </Suspense>
    </>
  );
}
