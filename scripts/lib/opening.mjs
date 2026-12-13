// Builds an import_opening payload from a custody workbook, exactly as the /opening screen does
// (same parser, same auto-matching, same validation). Used by the RLS check and the quick DB test.
import "./ts-hooks.mjs";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as XLSX from "xlsx";

const { parseCustodyWorkbook, autoMatch } = await import("../../src/lib/import/custody-layout.ts");
const { validateLayout, buildPayload } = await import("../../src/lib/import/validate.ts");

/** sb: a client signed in as an admin (reads the directory through RLS like the page does). */
export async function payloadFromFile(sb, file, decisions = { "عدد": { mode: "map", target: "حبة" } }) {
  const buf = readFileSync(file);
  const wb = XLSX.read(buf, { type: "buffer" });
  const grids = wb.SheetNames.map((name) => ({
    name,
    rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true }),
  }));
  const layout = parseCustodyWorkbook(grids);
  const [{ data: units }, { data: items }, { data: projects }, { data: users }, { data: links }, { data: parties }, { data: whs }] =
    await Promise.all([
      sb.from("units").select("id, name, aliases, allow_decimal, active"),
      sb.from("items").select("normalized_name, units(name)"),
      sb.from("projects").select("id, name, manager_id"),
      sb.from("users").select("id, full_name, is_active, roles(key)"),
      sb.from("user_projects").select("user_id, project_id"),
      sb.from("external_parties").select("id, name, kind, project_id, active"),
      sb.from("warehouses").select("id, name, active"),
    ]);
  const pids = new Map();
  const add = (u, p) => pids.set(u, [...(pids.get(u) ?? []), p]);
  for (const l of links) add(l.user_id, l.project_id);
  for (const p of projects) if (p.manager_id) add(p.manager_id, p.id);
  const dir = {
    projects: projects.map((p) => ({ id: p.id, name: p.name })),
    users: users.filter((u) => u.is_active).map((u) => ({ id: u.id, fullName: u.full_name, roleKey: u.roles?.key, projectIds: pids.get(u.id) ?? [] })),
    contractors: parties.filter((p) => p.kind === "contractor" && p.active).map((p) => ({ id: p.id, name: p.name, projectId: p.project_id })),
    warehouses: whs.filter((w) => w.active).map((w) => ({ id: w.id, name: w.name })),
  };
  const mapping = Object.fromEntries(layout.columns.map((c) => [c.id, autoMatch(c, dir)]));
  const v0 = validateLayout(layout, units, [], mapping, {});
  // unknown units: the given decisions, the rest become new units
  const dec = {};
  for (const u of v0.unknownUnits) dec[u.key] = decisions[u.raw] ?? { mode: "new", name: u.raw, allowDecimal: false };
  const existing = items.map((i) => ({ normalizedName: i.normalized_name, unitName: i.units?.name ?? "" }));
  const v = validateLayout(layout, units, existing, mapping, dec);
  const payload = buildPayload(v, v.unknownUnits, mapping, dec, {
    fileName: "custody_sample.xlsx",
    fileHash: createHash("sha256").update(buf).digest("hex"),
    date: layout.date,
  });
  return { layout, mapping, validation: v, payload, unmapped: layout.columns.filter((c) => !mapping[c.id]).map((c) => c.id) };
}
