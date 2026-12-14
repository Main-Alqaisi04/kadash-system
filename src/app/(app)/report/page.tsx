import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { ReportForm } from "@/components/reports/report-form";
import { requireScreen } from "@/lib/auth";
import { getItemOptions } from "@/lib/data/waste";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "بلاغ سريع" };

export default async function Page() {
  await requireScreen("reports.new");
  const supabase = await createClient();
  const [items, { data: setting }] = await Promise.all([getItemOptions(), supabase.from("settings").select("value").eq("key", "incidents").maybeSingle()]);
  const photoRequired = (setting?.value as { photo_required?: boolean } | null)?.photo_required ?? true;
  return (
    <>
      <PageHeader title="بلاغ سريع" description="مادة تالفة أو عدة مفقودة. يصل تنبيه فوري للمدير والأدمن." />
      <ReportForm items={items} photoRequired={photoRequired} />
    </>
  );
}
