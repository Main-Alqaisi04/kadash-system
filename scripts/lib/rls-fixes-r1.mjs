// FIXES_R1 checks: the new RPCs and tables are closed to everybody who should not use them.
// Read-only: nothing here deletes, archives or wipes anything (the real cleanup is only ever previewed).
export async function fixesR1Checks({ service, as, ok }) {
  console.log("FIXES_R1: dashboard counters, cleanup, QR tokens, site log");
  const admin = await as("admin");
  const keeper = await as("keeper");
  const driver = await as("driver");
  const err = (r) => r.error?.message ?? "";

  ok(!(await admin.rpc("dash_counts")).error, "admin reads dash_counts");
  ok(!(await admin.rpc("low_stock")).error, "admin reads low_stock");

  // cleanup: previews for the admin, closed to everybody else
  const p = { p_cat: "notifications", p_before: "2000-01-01T00:00:00Z", p_project: null, p_cycle: null, p_hidden: false };
  ok(!(await admin.rpc("cleanup_preview", p)).error, "admin previews a cleanup");
  for (const [who, c] of [["keeper", keeper], ["driver", driver]]) {
    ok(!!(await c.rpc("cleanup_preview", p)).error, `${who} cannot preview a cleanup`);
    ok(!!(await c.rpc("storage_usage")).error, `${who} cannot read storage usage`);
  }
  // the audit log keeps its last 30 days whatever the caller asks
  const prev = await admin.rpc("cleanup_preview", { ...p, p_cat: "audit", p_before: new Date().toISOString() });
  const recent = (await service.from("audit_log").select("id", { count: "exact", head: true }).gte("created_at", new Date(Date.now() - 29 * 86400_000).toISOString())).count;
  const all = (await service.from("audit_log").select("id", { count: "exact", head: true })).count;
  ok(prev.data?.count <= all - recent, "audit cleanup never reaches the last 30 days");

  // apartment QR tokens: admin only
  const apt = (await service.from("apartments").select("id, floors(buildings(project_id))").limit(1)).data?.[0];
  if (apt) {
    const proj = apt.floors.buildings.project_id;
    ok(!!(await keeper.rpc("project_qr", { p_project: proj })).error, "keeper cannot list QR tokens");
    ok(((await keeper.from("apartment_tokens").select("token")).data ?? []).length === 0, "keeper cannot read apartment tokens");
    ok(!(await admin.rpc("project_qr", { p_project: proj })).error, "admin lists QR tokens");
  }

  // site log: refuses a project that is not yours and a bad direction
  const proj2 = (await service.from("projects").select("id").limit(1)).data?.[0]?.id;
  if (proj2) {
    const mine = (await driver.rpc("my_project_ids")).data ?? [];
    if (!mine.includes(proj2)) ok(err(await driver.rpc("log_site", { p_project: proj2, p_direction: "in", p_subject: "فحص" })).includes("NOT_ALLOWED"), "log_site refuses a project that is not yours");
    ok(!!(await admin.rpc("log_site", { p_project: proj2, p_direction: "sideways", p_subject: "فحص" })).error, "log_site refuses a bad direction");
  }
  ok(!(await admin.rpc("staff_list", { p_all: false })).error, "staff_list works");
}
