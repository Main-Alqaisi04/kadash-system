import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireAdmin } from "@/lib/auth";
import { listUsers } from "@/lib/data/admin";
import { listGroups, listItems, listUnits } from "@/lib/data/items";
import { listParties, listProjects, listWarehouses, userProjectLinks } from "@/lib/data/projects";
import type { Directory } from "@/lib/import/custody-layout";
import { createClient } from "@/lib/supabase/server";
import { OpeningView, type ImportHistory } from "./opening-view";

export const metadata: Metadata = { title: "الرصيد الافتتاحي" };

export default async function OpeningPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [units, items, projects, users, links, parties, warehouses, { data: imports }, groups] = await Promise.all([
    listUnits(),
    listItems(),
    listProjects(),
    listUsers(),
    userProjectLinks(),
    listParties(),
    listWarehouses(),
    supabase
      .from("opening_imports")
      .select("id, file_name, as_of_date, items_created, holders_count, lines_count, created_at, created_by, reversed_at, reverse_reason")
      .order("created_at", { ascending: false }),
    listGroups(),
  ]);

  const projectIds = new Map<string, Set<string>>();
  const add = (u: string, p: string) => projectIds.set(u, (projectIds.get(u) ?? new Set()).add(p));
  for (const l of links) add(l.user_id, l.project_id);
  for (const p of projects) if (p.managerId) add(p.managerId, p.id);

  const directory: Directory = {
    projects: projects.map((p) => ({ id: p.id, name: p.name })),
    users: users
      .filter((u) => u.isActive)
      .map((u) => ({ id: u.id, fullName: u.fullName, roleKeys: u.roleKeys, projectIds: [...(projectIds.get(u.id) ?? [])] })),
    contractors: parties.filter((p) => p.kind === "contractor" && p.active).map((p) => ({ id: p.id, name: p.name, projectId: p.projectId })),
    warehouses: warehouses.filter((w) => w.active).map((w) => ({ id: w.id, name: w.name })),
  };

  // An import can be reversed only while nothing else moved its holders' custody.
  const names = new Map(users.map((u) => [u.id, u.fullName]));
  const history: ImportHistory[] = [];
  for (const imp of imports ?? []) {
    let blocked = false;
    if (!imp.reversed_at) {
      const { data: tr } = await supabase.from("transfers").select("to_holder").eq("opening_import_id", imp.id);
      const ids = (tr ?? []).map((t) => t.to_holder).filter(Boolean) as string[];
      if (ids.length) {
        const list = ids.join(",");
        const { count } = await supabase
          .from("transfers")
          .select("id", { count: "exact", head: true })
          .is("opening_import_id", null)
          .is("reverses_id", null)
          .gt("created_at", imp.created_at)
          .or(`from_holder.in.(${list}),to_holder.in.(${list})`);
        blocked = (count ?? 0) > 0;
      }
    }
    history.push({
      id: imp.id,
      fileName: imp.file_name,
      asOf: imp.as_of_date,
      items: imp.items_created,
      holders: imp.holders_count,
      lines: imp.lines_count,
      createdAt: imp.created_at,
      by: imp.created_by ? (names.get(imp.created_by) ?? "—") : "—",
      reversedAt: imp.reversed_at,
      reverseReason: imp.reverse_reason,
      blocked,
    });
  }

  return (
    <>
      <PageHeader
        title="الرصيد الافتتاحي"
        description="استورد ملف استلام العهدة كما هو: تُنشأ المواد الناقصة، ويُربط كل عمود بحائزه في مشروعه، وتُسجل حركات رصيد افتتاحي مؤكدة."
      />
      <OpeningView
        units={units.map((u) => ({ id: u.id, name: u.name, aliases: u.aliases, allow_decimal: u.allow_decimal, active: u.active }))}
        items={items.map((i) => ({ normalizedName: i.normalizedName, unitName: i.unitName }))}
        directory={directory}
        roleOf={Object.fromEntries(users.map((u) => [u.id, u.roleName]))}
        history={history}
        groups={groups.map((g) => ({ id: g.id, name: g.name }))}
      />
    </>
  );
}
