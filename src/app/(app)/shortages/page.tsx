import { ExportMenu } from "@/components/common/export-menu";
import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { ShortagesView } from "@/components/custody/shortages-view";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { requireScreen } from "@/lib/auth";
import { listUsers } from "@/lib/data/admin";
import { listShortages } from "@/lib/data/shortages";

export const metadata: Metadata = { title: "المواد الناقصة" };

export default async function ShortagesPage() {
  const user = await requireScreen("reports.list");
  const [rows, users] = await Promise.all([listShortages(), user.isAdmin ? listUsers() : Promise.resolve([])]);
  return (
    <>
      <PageHeader title="المواد الناقصة" description="المواد التي لم تصل كاملة. تبقى على عهدة المُسلِّم حتى يغلقها الأدمن." actions={<ExportMenu section="shortages" />} />
      <LiveRefresh tables={["incidents"]} />
      <ShortagesView rows={rows} canClose={user.isAdmin} people={users.filter((u) => u.isActive).map((u) => ({ id: u.id, name: u.fullName, role: u.roleName }))} />
    </>
  );
}
