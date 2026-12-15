"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Prompt = Event & { prompt: () => Promise<void> };

/** A phone frame with one highlighted spot: the picture for each step (inline SVG, no image files to load). */
function Step({ n, text, spot }: { n: number; text: string; spot: "menu" | "share" | "add" | "home" }) {
  const hot = (x: number, y: number, w: number, h: number) => <rect x={x} y={y} width={w} height={h} rx={6} className="fill-primary/25 stroke-primary" strokeWidth={2} />;
  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-3">
      <svg viewBox="0 0 60 100" className="h-24 w-14 shrink-0" role="img" aria-label={`الخطوة ${n}`}>
        <rect x={2} y={2} width={56} height={96} rx={8} className="fill-muted stroke-foreground/40" strokeWidth={2} />
        <rect x={8} y={14} width={44} height={66} rx={3} className="fill-background" />
        {spot === "menu" && hot(40, 5, 14, 9)}
        {spot === "share" && hot(22, 84, 16, 10)}
        {spot === "add" && hot(12, 50, 36, 12)}
        {spot === "home" && hot(14, 20, 14, 14)}
      </svg>
      <p className="text-base leading-snug"><span className="me-1 font-bold text-primary">{n}.</span>{text}</p>
    </li>
  );
}

const ANDROID = [
  { text: "افتح الموقع في Chrome ثم اضغط زر القائمة (⋮) أعلى الشاشة.", spot: "menu" as const },
  { text: "اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».", spot: "add" as const },
  { text: "اضغط «تثبيت». ستجد الأيقونة بين تطبيقاتك.", spot: "home" as const },
];
const IPHONE = [
  { text: "افتح الموقع في Safari ثم اضغط زر المشاركة (⬆) أسفل الشاشة.", spot: "share" as const },
  { text: "مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية».", spot: "add" as const },
  { text: "اضغط «إضافة». ستجد الأيقونة بين تطبيقاتك.", spot: "home" as const },
];

export function InstallCard() {
  const [os, setOs] = useState<"android" | "iphone">("android");
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  useEffect(() => {
    const guess = setTimeout(() => setOs(/iPhone|iPad|iPod/i.test(navigator.userAgent) ? "iphone" : "android"), 0);
    const h = (e: Event) => { e.preventDefault(); setPrompt(e as Prompt); };
    window.addEventListener("beforeinstallprompt", h);
    return () => {
      clearTimeout(guess);
      window.removeEventListener("beforeinstallprompt", h);
    };
  }, []);
  const steps = os === "iphone" ? IPHONE : ANDROID;
  return (
    <Card>
      <CardHeader>
        <CardTitle>تثبيت التطبيق على جوالك</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div role="radiogroup" aria-label="نوع الجوال" className="grid grid-cols-2 gap-2">
          {([["android", "أندرويد"], ["iphone", "آيفون"]] as const).map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={os === k} onClick={() => setOs(k)}
              className={cn("h-12 rounded-lg border-2 font-bold", os === k ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}>
              {label}
            </button>
          ))}
        </div>
        {prompt && os === "android" && (
          <Button type="button" variant="success" size="block" onClick={() => { void prompt.prompt(); setPrompt(null); }}>
            <Download />
            تثبيت الآن
          </Button>
        )}
        <ol className="space-y-2">
          {steps.map((s, i) => (
            <Step key={s.text} n={i + 1} text={s.text} spot={s.spot} />
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
