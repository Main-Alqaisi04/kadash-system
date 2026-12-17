// Layout sweep: every route, logged in as a role, at 360px (phone) and 980px with mobile emulation ("Desktop site").
// Reports horizontal overflow and saves screenshots to scripts/shots/FIX-R1/ (names: <bugnum or tag>-...).
// Usage: node scripts/sweep.mjs <login> <tag> <path> [<path> ...]      env: BASE_URL, MODES=phone,desk
import { mkdirSync, writeFileSync } from "node:fs";
import { launch } from "./lib/cdp.mjs";

const [login, tag, ...paths] = process.argv.slice(2);
const OUT = "scripts/shots/FIX-R1";
mkdirSync(OUT, { recursive: true });
const modes = (process.env.MODES ?? "phone,desk").split(",");
let bad = 0;
for (const mode of modes) {
  const phone = mode === "phone";
  const page = await launch({ width: phone ? 360 : 980, height: phone ? 780 : 1000, mobile: true });
  await page.login(login);
  for (const p of paths) {
    await page.goto(p);
    await page.settle(500);
    const sw = await page.evaluate("[document.documentElement.scrollWidth, innerWidth, document.body.scrollWidth]");
    const wide = await page.evaluate(
      "[...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); if (!(r.right > innerWidth + 1 || r.left < -1) || !r.width) return false; for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return false; if (getComputedStyle(p).position === 'fixed') break; } return true; }).slice(0,4).map(e => e.tagName + '.' + String(e.className).slice(0,50))",
    );
    const over = sw[0] > sw[1] + 1 || wide.length > 0;
    if (over) bad++;
    const name = `${tag}-${mode}-${p.replace(/[^a-z0-9]+/gi, "_")}.png`;
    writeFileSync(`${OUT}/${name}`, await page.screenshot());
    console.log(`${over ? "✗" : "✓"} ${mode} ${p} sw=${sw[0]}/${sw[1]}${wide.length ? " wide=" + JSON.stringify(wide) : ""}`);
  }
  page.close();
}
process.exit(bad ? 1 : 0);
