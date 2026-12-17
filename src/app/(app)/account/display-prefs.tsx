"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, SunMedium, Type } from "lucide-react";
import { saveFontSizeAction, saveSunModeAction } from "./prefs-actions";
import { applyFontSize, applySun, type FontSize } from "@/components/shell/font-sync";
import { useAction } from "@/lib/use-action";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function subscribeFont(cb: () => void) {
  window.addEventListener("ops-font-change", cb);
  return () => window.removeEventListener("ops-font-change", cb);
}

const mounted = () => () => {};
const SIZES: { key: FontSize; label: string; sample: string }[] = [
  { key: "small", label: "صغير", sample: "text-sm" },
  { key: "normal", label: "عادي", sample: "text-base" },
  { key: "large", label: "كبير", sample: "text-xl" },
  { key: "xlarge", label: "كبير جداً", sample: "text-2xl" },
];

export function DisplayPrefs() {
  const { theme, setTheme } = useTheme();
  const isClient = useSyncExternalStore(mounted, () => true, () => false);
  const size = useSyncExternalStore(
    subscribeFont,
    () => (document.documentElement.classList.contains("font-xlarge") ? "xlarge" : document.documentElement.classList.contains("font-large") ? "large" : document.documentElement.classList.contains("font-small") ? "small" : "normal"),
    () => "normal",
  ) as FontSize;
  const sun = useSyncExternalStore(subscribeFont, () => document.documentElement.classList.contains("sun"), () => false);
  const [, run] = useAction();
  function setSun(on: boolean) {
    applySun(on);
    run(() => saveSunModeAction(on), on ? "تم تفعيل وضع الشمس ✓" : "تم إيقاف وضع الشمس");
  }

  function setSize(next: FontSize) {
    applyFontSize(next);
    run(() => saveFontSizeAction(next), "تم حفظ حجم الخط ✓");
  }

  const themes = [
    { value: "system", label: "حسب الجهاز", icon: Monitor },
    { value: "light", label: "فاتح", icon: Sun },
    { value: "dark", label: "ليلي", icon: Moon },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>الوضع الليلي</CardTitle>
        </CardHeader>
        <CardContent>
          <div role="radiogroup" aria-label="الوضع الليلي" className="grid grid-cols-3 gap-2">
            {themes.map(({ value, label, icon: Icon }) => {
              const active = isClient && theme === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTheme(value)}
                  className={cn(
                    "flex h-20 flex-col items-center justify-center gap-1 rounded-lg border text-base font-medium",
                    active ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted",
                  )}
                >
                  <Icon className="size-6" />
                  {label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>حجم الخط</CardTitle>
        </CardHeader>
        <CardContent>
          <div role="radiogroup" aria-label="حجم الخط" className="grid grid-cols-4 gap-2">
            {SIZES.map((z) => (
              <button key={z.key} type="button" role="radio" aria-checked={size === z.key} onClick={() => setSize(z.key)}
                className={cn("flex h-20 flex-col items-center justify-center gap-1 rounded-lg border-2 font-bold", size === z.key ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}>
                <Type className="size-5" aria-hidden />
                <span>{z.label}</span>
              </button>
            ))}
          </div>
          <button type="button" role="switch" aria-checked={sun} onClick={() => setSun(!sun)}
            className={cn("mt-3 flex h-14 w-full items-center gap-3 rounded-lg border-2 px-3 text-start font-bold", sun ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}>
            <SunMedium className="size-6 shrink-0" aria-hidden />
            <span className="flex-1">
              وضع الشمس
              <span className="block text-sm font-normal text-muted-foreground">تباين أعلى وخط أثقل وأزرار أكبر للاستخدام في الخارج</span>
            </span>
            <span className={cn("rounded-full px-3 py-1 text-sm", sun ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{sun ? "مفعّل" : "متوقف"}</span>
          </button>
        </CardContent>
      </Card>
    </div>
  );
}
