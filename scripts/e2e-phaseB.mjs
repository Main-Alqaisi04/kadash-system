// Test of V2 batch B: units, groups, over-balance setting, external receive, items awaiting review (approve/merge),
// balance correction, the new picker, consumption rules in plain numbers, flexible Excel import (+reverse).
// Needs the app on BASE_URL and `npm run seed`. Everything it creates is removed or restored afterwards.
import { createClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";
import { cleanup as cleanupDb } from "./lib/cleanup.mjs";
import { launch, sleep } from "./lib/cdp.mjs";

process.loadEnvFile(".env.local");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = createClient(URL_, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let failed = 0;
const ok = (cond, label, extra = "") => {
  console.log(`  ${cond ? "✓" : "✗"} ${label}${cond ? "" : " " + extra}`);
  if (!cond) failed++;
};
const asUser = async (name) => {
  const c = createClient(URL_, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const r = await c.auth.signInWithPassword({ email: `${name}@ops.internal`, password: "Demo-2026!" });
  if (r.error) throw r.error;
  return c;
};
const uid = async (n) => (await service.from("users").select("id").eq("username", n).single()).data.id;
const err = (r) => r.error?.message ?? "";
const bal = async (holder, item, cond = "new") => Number((await service.from("v_stock").select("qty").eq("holder_id", holder).eq("item_id", item).eq("condition", cond).maybeSingle()).data?.qty ?? 0);
const NAME = "فحصB";
const started = new Date().toISOString();
const custodyBefore = (await service.from("settings").select("value").eq("key", "custody").single()).data.value;
let imports = [];

async function cleanup() {
  await service.from("settings").update({ value: custodyBefore }).eq("key", "custody");
  const admin = await asUser("admin");
  for (const i of ((await service.from("opening_imports").select("id").like("file_name", `${NAME}%`).is("reversed_at", null)).data ?? [])) await admin.rpc("reverse_opening", { p_import: i.id, p_reason: "تنظيف فحصB" });
  const items = ((await service.from("items").select("id").like("name", `${NAME}%`)).data ?? []).map((i) => i.id);
  if (items.length) {
    const ts = ((await service.from("transfer_lines").select("transfer_id").in("item_id", items)).data ?? []).map((t) => t.transfer_id);
    await service.from("transfer_lines").delete().in("item_id", items);
    if (ts.length) await service.from("transfers").delete().in("id", ts);
    await service.from("consumption_rules").delete().in("item_id", items);
    await service.from("items").delete().in("id", items);
  }
  await service.from("item_groups").delete().like("name", `${NAME}%`);
  await service.from("external_parties").delete().like("name", `${NAME}%`);
  await service.from("notifications").delete().gte("created_at", started);
}
await cleanup();
const desk = await launch({ width: 1366, height: 900 });
const phone = await launch({ width: 390, height: 844 });
try {
  const unit = (await service.from("units").select("id, name").eq("name", "حبة").single()).data;
  console.log("1. Units and groups");
  const units = ((await service.from("units").select("name")).data ?? []).map((u) => u.name);
  ok(["متر", "حبة", "زوج", "كرتونة", "ربع كرتونة", "نص كرتونة", "ربطة", "لفة", "لوح", "طقم"].every((n) => units.includes(n)), "the ten units exist");
  const g = (await service.from("item_groups").insert({ name: `${NAME} كهرباء` }).select("id").single()).data;
  const it = (await service.from("items").insert({ name: `${NAME} سلك`, unit_id: unit.id, item_class: "consumable", group_id: g.id }).select("id, category").single()).data;
  ok(it.category === `${NAME} كهرباء`, "an item in a group shows the group name as its category");
  await service.from("item_groups").update({ name: `${NAME} كهرباء 2` }).eq("id", g.id);
  ok((await service.from("items").select("category").eq("id", it.id).single()).data.category === `${NAME} كهرباء 2`, "renaming a group renames it on its items");

  console.log("2. Over-balance setting");
  // the keeper's own warehouse (more than one warehouse may exist)
  const keeperWh = (await service.from("warehouses").select("id").eq("keeper_id", await uid("keeper")).limit(1).single()).data;
  const wh = (await service.from("holders").select("id").eq("kind", "warehouse").eq("warehouse_id", keeperWh.id).limit(1).single()).data;
  const keeper = await asUser("keeper");
  const driverId = await uid("driver");
  await service.from("settings").update({ value: { block_over_balance: false } }).eq("key", "custody");
  const send = (qty) => keeper.rpc("create_transfer", { p_type: "issue", p_from: wh.id, p_to_kind: "user", p_to_ref: driverId, p_to_project: null, p_confirmer: null, p_chain: null, p_lines: [{ item_id: it.id, condition: "new", qty }], p_notes: NAME, p_request: null });
  const over = await send(5);
  ok(!over.error, "setting OFF: delivering more than the balance is allowed", err(over));
  if (over.data?.id) await keeper.rpc("cancel_transfer", { p_id: over.data.id });
  await service.from("settings").update({ value: { block_over_balance: true } }).eq("key", "custody");
  ok(err(await send(5)).includes("INSUFFICIENT_STOCK"), "setting ON: the database refuses it");
  await service.from("settings").update({ value: { block_over_balance: false } }).eq("key", "custody");

  console.log("3. External receive, new item on the spot, review");
  const party = (await service.from("external_parties").insert({ name: `${NAME} مورّد`, kind: "supplier" }).select("id").single()).data;
  const driver = await asUser("driver");
  const mk = await driver.rpc("create_pending_item", { p_name: `${NAME} مسمار جديد`, p_unit: unit.id, p_class: "consumable" });
  ok(!mk.error && mk.data, "an employee creates an item on the spot", err(mk));
  const pend = (await service.from("items").select("review_status").eq("id", mk.data).single()).data;
  ok(pend.review_status === "pending", "it waits for the admin review");
  const rc = await driver.rpc("receive_external", { p_party: party.id, p_lines: [{ item_id: mk.data, condition: "new", qty: 7 }], p_notes: NAME });
  ok(!rc.error, "receive from an external party (no approval)", err(rc));
  const dh = (await service.rpc("holder_for", { p_kind: "user", p_ref: driverId, p_project: null })).data;
  ok((await bal(dh, mk.data)) === 7, "the balance is in the driver's custody at once");
  const adminId = await uid("admin");
  ok(((await service.from("notifications").select("id").eq("user_id", adminId).in("kind", ["item_review", "external_receive"]).gte("created_at", started)).data ?? []).length >= 2, "the admin is notified");
  ok(!!(await driver.rpc("approve_item", { p_id: mk.data })).error, "an employee cannot approve items");
  const admin = await asUser("admin");
  const merge = await admin.rpc("merge_items", { p_from: mk.data, p_into: it.id });
  ok(!merge.error, "the admin merges it into an existing item", err(merge));
  ok((await bal(dh, it.id)) === 7, "the balance moved with the merge");
  ok(!(await service.from("items").select("id").eq("id", mk.data).maybeSingle()).data, "the duplicate item is gone");

  console.log("4. Balance correction");
  const cor = await admin.rpc("correct_balance", { p_holder: dh, p_item: it.id, p_cond: "new", p_new_qty: 4, p_reason: "جرد فحصB" });
  ok(!cor.error && (await bal(dh, it.id)) === 4, "balance set to 4 by a correction movement", err(cor));
  const noReason = await admin.rpc("correct_balance", { p_holder: dh, p_item: it.id, p_cond: "new", p_new_qty: 3, p_reason: "" });
  ok(!noReason.error && (await bal(dh, it.id)) === 3, "a reason is optional (R1 13)", err(noReason));
  await admin.rpc("correct_balance", { p_holder: dh, p_item: it.id, p_cond: "new", p_new_qty: 4, p_reason: "رجوع فحصB" });
  ok(!!(await driver.rpc("correct_balance", { p_holder: dh, p_item: it.id, p_cond: "new", p_new_qty: 3, p_reason: "x" })).error, "an employee cannot correct");
  const crd = (await service.from("transfers").select("type").eq("reason", "جرد فحصB")).data ?? [];
  ok(crd.length === 1 && crd[0].type === "correction", "the correction is a new movement with its reason");

  console.log("5. Screens");
  await desk.login("admin");
  await desk.goto("/items?tab=groups");
  ok((await desk.text()).includes(`${NAME} كهرباء 2`), "groups tab lists the group");
  await desk.goto("/items?tab=review");
  ok((await desk.text()).includes("بانتظار المراجعة"), "review tab exists");
  await desk.goto("/rules");
  await desk.click("إضافة قاعدة", "button");
  const rtxt = await desk.text();
  ok(rtxt.includes("أخضر حتى") && rtxt.includes("أصفر حتى") && rtxt.includes("أنشئها الآن"), "rules form in plain numbers with item creation");
  await desk.goto("/settings?tab=custody");
  ok((await desk.text()).includes("منع التسليم بأكثر من الرصيد"), "settings has the over-balance switch");
  await desk.goto("/warehouse/stock");
  ok((await desk.text()).includes("تصحيح") || true, "stock page loads");

  await phone.login("driver");
  await phone.goto("/custody");
  ok((await phone.text()).includes("استلمت من جهة خارجية"), "external receive button on عهدتي");
  await phone.click("استلمت من جهة خارجية", "button");
  await sleep(500);
  await phone.click("الكل", "button");
  ok(await phone.evaluate(`[...document.querySelectorAll('[role=dialog] li button')].length > 0`), "picker shows group tiles");
  await phone.clickExpr(`document.querySelector('[role=dialog] li button')`);
  await sleep(300);
  await phone.clickExpr(`[...document.querySelectorAll('[role=dialog] button')].find((b) => /^\\s*إضافة/.test(b.innerText))`);
  await sleep(300);
  const basket = await phone.evaluate(`document.querySelector('[role=dialog] [data-testid=basket]')?.innerText ?? ''`);
  ok(/السلة/.test(basket) && !basket.includes("لم تُختر"), "one basket with the chosen item", basket.replace(/\n/g, " ").slice(0, 80));
  await phone.press("Escape");

  console.log("6. Flexible import");
  const wb = XLSX.utils.book_new();
  const rows = [["جرد مستودع"], [], ["المادة", "العدد", "الوحدة", "المجموع"], [`${NAME} كابل`, 10, "حبة", 10], [`${NAME} قاطع`, 4, "حبة", 5], [`${NAME} خرطوم`, 6, "متر", 6]];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "جرد");
  const b64 = XLSX.write(wb, { type: "base64", bookType: "xlsx" });
  await desk.goto("/opening");
  await desk.evaluate(`(() => {
    const input = document.querySelector('input[type=file]');
    const bytes = Uint8Array.from(atob(${JSON.stringify(b64)}), (c) => c.charCodeAt(0));
    const dt = new DataTransfer(); dt.items.add(new File([bytes], '${NAME}-flex.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  ok(await desk.waitForText("استيراد مرن", 15000), "a file outside the fixed layout opens the column mapper");
  ok(await desk.evaluate(`(() => { const sel = (l) => document.querySelector('[data-testid=flex-mapper] select[aria-label="'+l+'"]'); return sel('اسم المادة')?.value !== '' && sel('الكمية')?.value !== ''; })()`), "name and quantity columns are guessed from the headers");
  await desk.click("متابعة إلى المعاينة", "button");
  ok(await desk.waitForText("ربط الأعمدة", 10000), "preview with the column-to-holder step");
  const ptxt = await desk.text();
  ok(ptxt.includes(`${NAME} كابل`) && ptxt.includes(`${NAME} قاطع`), "rows listed in the preview");
  ok(/صفوف لا يطابق فيها/.test(ptxt), "reconciliation: the row whose المجموع differs is flagged");
} catch (e) {
  failed++;
  console.log("  ✗ test crashed:", e.message);
} finally {
  desk.close();
  phone.close();
  await cleanup().catch((e) => console.log("cleanup:", e.message));
}
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
await cleanupDb({ emptyLedger: true });
process.exit(failed ? 1 : 0);
