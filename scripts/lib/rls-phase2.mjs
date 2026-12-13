// Phase 2 RLS checks: structure, items, custody ledger. Uses a small synthetic import (invented items,
// a fixed fake file hash) and removes exactly what it created, so a real import is never touched.
const ALL = "00000000-0000-0000-0000-000000000000";
const HASH = "f".repeat(56) + "0".repeat(8);

export async function phase2Checks({ service, as, ok, ids }) {
  console.log("Phase 2: structure, items, custody ledger");
  const admin = await as("admin");
  const guard = await as("guard1");
  const pm1 = await as("pm1");
  const eng = await as("engineer");
  const proj = Object.fromEntries(((await service.from("projects").select("id, name")).data ?? []).map((p) => [p.name, p.id]));
  const wh = (await service.from("warehouses").select("id").eq("name", "المستودع الرئيسي").single()).data.id;
  const unit = (await service.from("units").select("id").eq("name", "حبة").single()).data.id;

  async function cleanup() {
    const imps = (await service.from("opening_imports").select("id").eq("file_hash", HASH)).data ?? [];
    for (const i of imps) {
      const tr = ((await service.from("transfers").select("id").eq("opening_import_id", i.id)).data ?? []).map((t) => t.id);
      const cr = ((await service.from("transfers").select("id").in("reverses_id", [...tr, ALL])).data ?? []).map((t) => t.id);
      await service.from("transfer_lines").delete().in("transfer_id", [...tr, ...cr, ALL]);
      await service.from("transfers").delete().in("id", [...cr, ALL]);
      await service.from("transfers").delete().in("id", [...tr, ALL]);
      await service.from("opening_imports").delete().eq("id", i.id);
    }
    await service.from("items").delete().like("name", "فحص RLS%");
  }
  await cleanup();

  ok(!!(await eng.from("projects").insert({ name: "فحص RLS مشروع" })).error, "employee cannot create projects");
  ok(!!(await eng.from("items").insert({ name: "فحص RLS مادة", unit_id: unit })).error, "employee cannot create items");
  ok(!!(await eng.from("user_projects").insert({ user_id: ids.engineer, project_id: proj["بركة 23"] })).error, "employee cannot add himself to a project");
  ok(!!(await admin.from("transfers").insert({ doc_no: "X-1", type: "correction", to_holder: null })).error, "no direct inserts into transfers (functions only)");

  const payload = {
    file_name: "rls-check.xlsx",
    file_hash: HASH,
    as_of_date: "2026-07-17",
    units: [],
    new_units: [],
    holders: [
      { key: "g1", kind: "user", ref: ids.guard1, project_id: proj["بركة 23"] },
      { key: "g2", kind: "user", ref: ids.guard2, project_id: proj["بركة 24"] },
      { key: "s1", kind: "user", ref: ids.sup1, project_id: proj["بركة 25"] },
      { key: "w", kind: "warehouse", ref: wh, project_id: null },
    ],
    lines: [
      { holder_key: "g1", name: "فحص RLS مطرقة", unit: "حبة", qty: 2, condition: "used" },
      { holder_key: "g2", name: "فحص RLS مطرقة", unit: "حبة", qty: 3, condition: "new" },
      { holder_key: "s1", name: "فحص RLS خشب", unit: "متر", qty: 4.6, condition: "new" },
      { holder_key: "w", name: "فحص RLS مطرقة", unit: "حبة", qty: 10, condition: "new" },
    ],
  };
  const denied = await eng.rpc("import_opening", { p: payload });
  ok(denied.error?.message?.includes("FORBIDDEN"), "employee cannot call import_opening", denied.error?.message);
  const frac = await admin.rpc("import_opening", { p: { ...payload, lines: [{ ...payload.lines[0], qty: 1.5 }] } });
  ok(frac.error?.message?.includes("FRACTION_NOT_ALLOWED"), "fractions refused on a unit without decimals", frac.error?.message);
  await cleanup();

  const imp = await admin.rpc("import_opening", { p: payload });
  ok(!imp.error && imp.data?.lines === 4, "admin imports opening balances", imp.error?.message);
  if (imp.error) return cleanup();

  const gStock = (await guard.from("v_stock").select("qty")).data ?? [];
  ok(gStock.length === 1 && Number(gStock[0].qty) === 2, "guard1 sees only his own balance", JSON.stringify(gStock));
  const pmProjects = new Set(((await pm1.from("holders").select("project_id")).data ?? []).map((h) => h.project_id));
  ok(pmProjects.has(proj["بركة 23"]) && pmProjects.has(proj["بركة 25"]) && !pmProjects.has(proj["بركة 24"]), "pm1 sees holders of بركة 23 and 25, not 24");
  const pmStock = (await pm1.from("v_stock").select("qty")).data ?? [];
  ok(pmStock.length === 2, "v_stock respects RLS for the project manager (2 rows)", String(pmStock.length));
  ok(((await eng.from("v_stock").select("qty")).data ?? []).length === 0, "engineer without custody sees no balances");
  ok(((await admin.from("v_stock").select("qty")).data ?? []).length >= 4, "admin sees every balance");
  const supHolder = (await service.from("holders").select("id").eq("user_id", ids.sup1).eq("project_id", proj["بركة 25"]).single()).data.id;
  const sup = (await admin.from("v_stock").select("qty").eq("holder_id", supHolder)).data ?? [];
  ok(Number(sup[0]?.qty) === 4.6, "decimal quantity kept for meters (4.6)");

  const line = (await service.from("transfer_lines").select("id, qty").eq("item_id", (await service.from("items").select("id").eq("name", "فحص RLS خشب").single()).data.id).single()).data;
  const edit = await admin.from("transfer_lines").update({ qty: 99 }).eq("id", line.id).select("id");
  ok((edit.data ?? []).length === 0, "a confirmed line cannot be edited, even by the admin");
  const del = await admin.from("transfers").delete().eq("opening_import_id", imp.data.import_id).select("id");
  ok((del.data ?? []).length === 0, "a confirmed transfer cannot be deleted");

  const again = await admin.rpc("import_opening", { p: payload });
  ok(again.error?.message?.includes("ALREADY_IMPORTED"), "the same file hash cannot be imported twice");
  ok(!!(await eng.rpc("reverse_opening", { p_import: imp.data.import_id, p_reason: "x" })).error, "employee cannot reverse an import");
  const rev = await admin.rpc("reverse_opening", { p_import: imp.data.import_id, p_reason: "فحص" });
  ok(rev.data === 4, "reverse creates 4 correction transfers", rev.error?.message);
  ok(((await guard.from("v_stock").select("qty")).data ?? []).length === 0, "guard balance back to 0");
  await cleanup();
}
