import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { PortalAdmin } from "@/components/customers/portal-admin";
import { requireAdmin } from "@/lib/auth";
import { listCriteria, portalLinkState } from "@/lib/data/customers";
import { listProjects } from "@/lib/data/projects";
import { companyName } from "@/lib/portal";

export const metadata: Metadata = { title: "رابط البوابة" };

export default async function Page() {
  await requireAdmin();
  const [state, criteria, projects, company] = await Promise.all([portalLinkState(), listCriteria(), listProjects(), companyName()]);
  return (
    <>
      <PageHeader title="رابط البوابة" description="الرابط العام للزبائن ونقاط التقييم." />
      <div className="mx-auto max-w-2xl">
        <PortalAdmin active={state.active} since={state.since} forms={state.forms} criteria={criteria} projects={projects.map((p) => ({ id: p.id, name: p.name, apartments: p.apartmentCount }))} company={company ?? undefined} />
      </div>
    </>
  );
}
