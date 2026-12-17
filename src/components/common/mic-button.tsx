"use client";

import { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { cn } from "@/lib/utils";

type Rec = { lang: string; interimResults: boolean; onresult: ((e: { results: { 0: { 0: { transcript: string } } } }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start(): void; stop(): void };

/** Voice search (R1 63): the browser's own speech recognition (Arabic, Jordan). Hidden when the browser has none; nothing is sent to our server. */
export function MicButton({ onText, className }: { onText: (t: string) => void; className?: string }) {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);
  const rec = useRef<Rec | null>(null);
  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    setSupported(!!(w.SpeechRecognition ?? w.webkitSpeechRecognition));
    return () => rec.current?.stop();
  }, []);
  if (!supported) return null;
  function toggle() {
    if (on) return rec.current?.stop();
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const R = w.SpeechRecognition ?? w.webkitSpeechRecognition!;
    const r = new R();
    r.lang = "ar-JO";
    r.interimResults = false;
    r.onresult = (e) => onText(e.results[0][0].transcript);
    r.onend = () => setOn(false);
    r.onerror = () => setOn(false);
    rec.current = r;
    setOn(true);
    r.start();
  }
  return (
    <button type="button" aria-label={on ? "إيقاف الاستماع" : "بحث بالصوت"} aria-pressed={on} onClick={toggle} className={cn("grid size-10 place-items-center rounded-md hover:bg-muted", on && "bg-danger/10 text-danger", className)}>
      <Mic className="size-5" />
    </button>
  );
}
