import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { listApartmentTypes, listProjects } from "@/lib/data/projects";
import { ApartmentsView, type FlatApartment } from "./apartments-view";

export const metadata: Metadata = { title: "الشقق" };

export default async function ApartmentsPage({ searchParams }: PageProps<"/projects/apartments">) {
  const user = await requireScreen("projects.apartments");
  const sp = await searchParams;
  const [projects, types] = await Promise.all([listProjects(), listApartmentTypes()]);
  const rows: FlatApartment[] = projects.flatMap((p) =>
    p.buildings.flatMap((b) =>
      b.floors.flatMap((f) =>
        f.apartments.map((a) => ({
          id: a.id,
          number: a.number,
          status: a.status,
          typeId: a.typeId,
          typeName: a.typeName,
          floor: f.number,
          building: b.name,
          projectId: p.id,
          projectName: p.name,
        })),
      ),
    ),
  );
  return (
    <>
      <PageHeader title="الشقق" description={`${rows.length} شقة في ${projects.length} مشاريع.`} />
      <ApartmentsView
        rows={rows}
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
        types={types}
        canEdit={user.isAdmin || user.permissions.has("projects.edit")}
        initialTab={sp.tab === "types" ? "types" : "list"}
      />
    </>
  );
}
