// Called at the very end of every e2e suite (also after a crash): leaves the demo database clean.
// Always: default settings, no leftover test tasks/requests/notifications, demo accounts + passwords (seed).
// emptyLedger: the suite touched custody data, so the ledger is emptied too (owner imports the real file by hand).
import { execFileSync } from "node:child_process";
import { restoreDefaults } from "../restore-defaults.mjs";

export async function cleanup({ emptyLedger = false } = {}) {
  try {
    if (emptyLedger) execFileSync(process.execPath, ["scripts/reset-custody.mjs", "--yes"], { stdio: "ignore" });
    await restoreDefaults();
    console.log("  (database restored to the clean default state)");
  } catch (e) {
    console.log("  ✗ cleanup failed:", e.message);
  }
}
