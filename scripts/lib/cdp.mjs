// Minimal Chrome DevTools Protocol driver for dev checks (screenshots, click-through tests). No dependencies.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME =
  ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(
    existsSync,
  ) ?? "chrome";

export async function launch({ width = 1366, height = 900, scheme = "light", base = process.env.BASE_URL ?? "http://localhost:3000" } = {}) {
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn(
    CHROME,
    ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${width},${height}`, `--remote-debugging-port=${port}`,
     `--user-data-dir=${join(tmpdir(), "ops-cdp-" + port)}`, "about:blank"],
    { stdio: "ignore" },
  );
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    try {
      target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
    } catch {}
    if (!target) await sleep(200);
  }
  if (!target) throw new Error("chrome did not start");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pending = new Map();
  const events = [];
  /** every CDP event since launch (for debugging) */
  const log = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method) { events.push(m); if (log.length < 5000) log.push(m); }
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  await send("Emulation.setTouchEmulationEnabled", { enabled: width < 768 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme === "dark" ? "dark" : "light" }] });

  async function evaluate(expression) {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? "eval error");
    return r.result?.result?.value;
  }

  const page = {
    send,
    log,
    evaluate,
    async goto(path) {
      events.length = 0;
      await send("Page.navigate", { url: base + path });
      for (let i = 0; i < 80 && !events.some((e) => e.method === "Page.loadEventFired"); i++) await sleep(100);
      // wait for React hydration: typing or clicking before it is lost (React resets controlled inputs)
      for (let i = 0; i < 100; i++) {
        const hydrated = await evaluate(
          "[...document.querySelectorAll('button,input')].some((el) => Object.keys(el).some((k) => k.startsWith('__reactProps')))",
        ).catch(() => false);
        if (hydrated) break;
        await sleep(100);
      }
      await page.settle();
    },
    /** wait until no skeletons are shown */
    async settle(ms = 400) {
      for (let i = 0; i < 60; i++) {
        const busy = await evaluate("!!document.querySelector('[aria-busy=true]')");
        if (!busy) break;
        await sleep(150);
      }
      await sleep(ms);
    },
    url: () => evaluate("location.pathname + location.search"),
    text: () => evaluate("document.body.innerText"),
    async waitForText(t, timeout = 10000) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if ((await page.text()).includes(t)) return true;
        await sleep(150);
      }
      return false;
    },
    async waitForUrl(pred, timeout = 10000) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        const u = await page.url();
        if (pred(u)) return u;
        await sleep(150);
      }
      return page.url();
    },
    /** click the first visible element whose text (or aria-label) matches */
    async click(text, selector = "button,a,[role=tab],[role=radio],[role=menuitem],[role=option],[role=switch],label,li,tr") {
      const ok = await evaluate(`(() => {
        const t = ${JSON.stringify(text)};
        const els = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((el) => {
          const b = el.getBoundingClientRect(); if (!b.width || !b.height) return false;
          const s = (el.innerText || el.getAttribute('aria-label') || '').trim();
          return s === t || el.getAttribute('aria-label') === t;
        });
        const el = els[0] || [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => {
          const b = el.getBoundingClientRect(); return b.width && b.height && (el.innerText||'').includes(t);
        });
        if (!el) return false;
        el.scrollIntoView({ block: 'center' });
        window.__clickEl = el;
        return true;
      })()`);
      if (!ok) throw new Error(`click: not found "${text}"`);
      await sleep(200);
      const [x, y] = await evaluate("(() => { const r = window.__clickEl.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()");
      for (const type of ["mousePressed", "mouseReleased"])
        await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      await sleep(250);
    },
    /** click the element returned by a JS expression (for things text alone cannot pick) */
    async clickExpr(expr) {
      const found = await evaluate(`(() => { const el = (${expr}); if (!el) return false; el.scrollIntoView({ block: "center" }); window.__clickEl = el; return true; })()`);
      await sleep(200);
      const pos = found ? await evaluate("(() => { const r = window.__clickEl.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()") : null;
      if (!pos) throw new Error(`clickExpr: not found ${expr}`);
      for (const type of ["mousePressed", "mouseReleased"])
        await send("Input.dispatchMouseEvent", { type, x: pos[0], y: pos[1], button: "left", clickCount: 1 });
      await sleep(250);
    },
    /** type into an input (by id, name or aria-label / placeholder) like a user */
    async fill(field, value) {
      const ok = await evaluate(`(() => {
        const f = ${JSON.stringify(field)};
        const el = document.getElementById(f) || document.querySelector('[name="'+f+'"]') ||
          document.querySelector('[aria-label="'+f+'"]') || document.querySelector('[placeholder="'+f+'"]');
        if (!el) return false;
        el.focus();
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      })()`);
      if (!ok) throw new Error(`fill: not found "${field}"`);
      await send("Input.insertText", { text: value });
      await sleep(80);
    },
    async press(key) {
      await send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: key === "Enter" ? 13 : 0 });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key });
      await sleep(100);
    },
    async login(username, password = "Demo-2026!") {
      await page.goto("/login");
      for (let i = 0; i < 150 && !(await evaluate("!!document.getElementById('username') || !!document.querySelector('[name=username]')")); i++) await sleep(200);
      await page.fill("username", username);
      await page.fill("password", password);
      await page.click("دخول", "button");
      await page.waitForUrl((u) => !u.startsWith("/login"), 15000);
      await page.settle();
    },
    async logout() {
      await send("Network.enable");
      await send("Network.clearBrowserCookies");
    },
    async screenshot() {
      const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: width < 768 });
      return Buffer.from(shot.result.data, "base64");
    },
    close() {
      ws.close();
      chrome.kill();
    },
  };
  return page;
}
