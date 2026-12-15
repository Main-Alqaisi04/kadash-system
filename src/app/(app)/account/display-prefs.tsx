"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, Type } from "lucide-react";
import { saveFontSizeAction } from "./prefs-actions";
import { applyFontSize, type FontSize } from "@/components/shell/font-sync";
import { useAction } from "@/lib/use-action";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function subscribeFont(cb: () => void) {
  window.addEventListener("ops-font-change", cb);
  return () => window.removeEventListener("ops-font-change", cb);
}

const mounted = () => () => {};
const SIZES: { key: FontSize; label: string; sample: string }[] = [
  { key: "normal", label: "عادي", sample: "text-base" },
  { key: "large", label: "كبير", sample: "text-xl" },
  { key: "xlarge", label: "كبير جداً", sample: "text-2xl" },
];

export function DisplayPrefs() {
  const { theme, setTheme } = useTheme();
  const isClient = useSyncExternalStore(mounted, () => true, () => false);
  const size = useSyncExternalStore(
    subscribeFont,
    () => (document.documentElement.classList.contains("font-xlarge") ? "xlarge" : document.documentElement.classList.contains("font-large") ? "large" : "normal"),
    () => "normal",
  ) as FontSize;
  const [, run] = useAction();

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
          <div role="radiogroup" aria-label="حجم الخط" className="grid grid-cols-3 gap-2">
            {SIZES.map((z) => (
              <button key={z.key} type="button" role="radio" aria-checked={size === z.key} onClick={() => setSize(z.key)}
                className={cn("flex h-20 flex-col items-center justify-center gap-1 rounded-lg border-2 font-bold", size === z.key ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}>
                <Type className="size-5" aria-hidden />
                <span>{z.label}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
