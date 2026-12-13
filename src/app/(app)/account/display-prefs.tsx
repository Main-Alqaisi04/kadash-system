"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, Type } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const FONT_KEY = "ops-font-large";

function subscribeFont(cb: () => void) {
  window.addEventListener("ops-font-change", cb);
  return () => window.removeEventListener("ops-font-change", cb);
}

const mounted = () => () => {};

export function DisplayPrefs() {
  const { theme, setTheme } = useTheme();
  const isClient = useSyncExternalStore(mounted, () => true, () => false);
  const large = useSyncExternalStore(
    subscribeFont,
    () => document.documentElement.classList.contains("font-large"),
    () => false,
  );

  function setLarge(next: boolean) {
    document.documentElement.classList.toggle("font-large", next);
    try {
      localStorage.setItem(FONT_KEY, next ? "1" : "0");
    } catch {}
    window.dispatchEvent(new Event("ops-font-change"));
    toast.success(next ? "تم تكبير الخط ✓" : "تم إرجاع الخط للحجم العادي ✓");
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
          <button
            type="button"
            role="switch"
            aria-checked={large}
            onClick={() => setLarge(!large)}
            className="flex h-20 w-full items-center gap-3 rounded-lg border px-4 text-start hover:bg-muted"
          >
            <Type className="size-6 shrink-0" />
            <span className="flex-1">
              <span className="block font-medium">خط كبير</span>
              <span className="block text-sm text-muted-foreground">يكبّر كل النصوص 15%</span>
            </span>
            <span
              aria-hidden
              className={cn(
                "flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors",
                large ? "justify-end bg-success" : "justify-start bg-border",
              )}
            >
              <span className="size-5 rounded-full bg-white shadow" />
            </span>
          </button>
        </CardContent>
      </Card>
    </div>
  );
}
