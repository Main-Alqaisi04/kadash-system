// Dev helper: screenshots pages with real device emulation via the Chrome DevTools Protocol.
// Usage: node scripts/shot.mjs <outDir> <width> <height> <light|dark> <path> [<path> ...]
// Env: LOGIN=username (demo password) signs in first. Reports horizontal overflow and small touch targets.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch } from "./lib/cdp.mjs";

const [outDir, w, h, scheme, ...paths] = process.argv.slice(2);
const width = Number(w);
mkdirSync(outDir, { recursive: true });
const page = await launch({ width, height: Number(h), scheme });
if (process.env.LOGIN) await page.login(process.env.LOGIN);

for (const p of paths) {
  await page.goto(p);
  if (process.env.CLICK) for (const c of process.env.CLICK.split("|")) await page.click(c).catch((e) => console.log(String(e)));
  await page.settle(600);
  const info = await page.evaluate(
    "({sw: document.documentElement.scrollWidth, vw: innerWidth, small: [...document.querySelectorAll('button,a,[role=button],[role=switch],input,select')].filter(el => { const b = el.getBoundingClientRect(); return b.width>0 && b.height>0 && b.height < 40 && getComputedStyle(el).display!=='inline'; }).map(el => (el.innerText||el.getAttribute('aria-label')||el.tagName).trim().slice(0,30)+':'+Math.round(el.getBoundingClientRect().height))})",
  );
  const name = `${process.env.LOGIN ?? "anon"}-${width}-${scheme}-${p.replace(/[^a-z0-9]+/gi, "_") || "root"}.png`;
  writeFileSync(join(outDir, name), await page.screenshot());
  if (process.env.DEBUG_EXPR) console.log("debug:", await page.evaluate(process.env.DEBUG_EXPR));
  console.log(`${p}: ${name} url=${await page.url()} overflow=${info.sw > info.vw ? `YES (${info.sw}>${info.vw})` : "no"}${width < 768 && info.small.length ? " small=" + JSON.stringify(info.small.slice(0, 8)) : ""}`);
}
page.close();
process.exit(0);
