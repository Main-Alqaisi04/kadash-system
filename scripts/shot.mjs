// Dev helper: screenshots pages with real device emulation via the Chrome DevTools Protocol.
// Usage: node scripts/shot.mjs <outDir> <width> <height> <light|dark> <path> [<path> ...]
// Reports horizontal overflow (scrollWidth > viewport width) for each page.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const [outDir, w, h, scheme, ...paths] = process.argv.slice(2);
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CHROME =
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ].find(existsSync) ?? "chrome";
const width = Number(w), height = Number(h);
mkdirSync(outDir, { recursive: true });

const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${width},${height}`, `--remote-debugging-port=${port}`,
  `--user-data-dir=${join(tmpdir(), "ops-shot-" + port)}`, "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    target = list.find((t) => t.type === "page");
  } catch {}
  if (!target) await sleep(200);
}
if (!target) { console.error("chrome did not start"); chrome.kill(); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0; const pending = new Map(); const events = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method) events.push(m);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
await send("Emulation.setTouchEmulationEnabled", { enabled: width < 768 });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme === "dark" ? "dark" : "light" }] });

for (const p of paths) {
  events.length = 0;
  await send("Page.navigate", { url: BASE + p });
  for (let i = 0; i < 60 && !events.some((e) => e.method === "Page.loadEventFired"); i++) await sleep(100);
  await sleep(1200);
  const r = await send("Runtime.evaluate", {
    expression: "JSON.stringify({sw: document.documentElement.scrollWidth, vw: innerWidth, small: [...document.querySelectorAll('button,a,[role=button],input,select')].filter(el => { const b = el.getBoundingClientRect(); return b.width>0 && b.height>0 && b.height < 44 && getComputedStyle(el).display!=='inline'; }).map(el => (el.innerText||el.getAttribute('aria-label')||el.tagName).trim().slice(0,30)+':'+Math.round(el.getBoundingClientRect().height))})",
    returnByValue: true,
  });
  const info = JSON.parse(r.result.result.value);
  const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: width < 768 });
  const name = `${width}-${scheme}-${p.replace(/[^a-z0-9]+/gi, "_") || "root"}.png`;
  writeFileSync(join(outDir, name), Buffer.from(shot.result.data, "base64"));
  if (process.env.DEBUG_EXPR) console.log("debug:", (await send("Runtime.evaluate", { expression: process.env.DEBUG_EXPR, returnByValue: true })).result.result.value);
  console.log(`${p}: ${name} overflow=${info.sw > info.vw ? `YES (${info.sw}>${info.vw})` : "no"}${width < 768 && info.small.length ? " small-targets=" + JSON.stringify(info.small) : ""}`);
}
ws.close();
chrome.kill();
process.exit(0);
