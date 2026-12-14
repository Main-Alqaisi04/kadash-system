import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { PortalAdmin } from "@/components/customers/portal-admin";
import { requireAdmin } from "@/lib/auth";
import { listCriteria, portalLinkState } from "@/lib/data/customers";

export const metadata: Metadata = { title: "رابط البوابة" };

export default async function Page() {
  await requireAdmin();
  const [state, criteria] = await Promise.all([portalLinkState(), listCriteria()]);
  return (
    <>
      <PageHeader title="رابط البوابة" description="الرابط العام للزبائن ونقاط التقييم." />
      <div className="mx-auto max-w-2xl">
        <PortalAdmin active={state.active} since={state.since} criteria={criteria} />
      </div>
    </>
  );
}
