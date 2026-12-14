"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Hidden honeypot + the time the form was opened (bots fill instantly). When Cloudflare Turnstile keys are set
 * (`TURNSTILE_SITE_KEY`) the widget is added too; without keys only the first two run (and the daily limit).
 */
export function BotFields({ siteKey, widget = true }: { siteKey: string | null; widget?: boolean }) {
  const [started] = useState(() => String(Date.now()));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!siteKey || !widget || !box.current) return;
    const el = box.current;
    const render = () => (window as unknown as { turnstile?: { render: (e: HTMLElement, o: object) => void } }).turnstile?.render(el, { sitekey: siteKey });
    if ((window as unknown as { turnstile?: unknown }).turnstile) return render();
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = render;
    document.head.appendChild(s);
  }, [siteKey, widget]);
  return (
    <>
      <input type="hidden" name="started" value={started} />
      <div aria-hidden className="absolute -start-[9999px] h-0 w-0 overflow-hidden">
        <label>
          الموقع
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {siteKey && widget && <div ref={box} className="flex justify-center" />}
    </>
  );
}
