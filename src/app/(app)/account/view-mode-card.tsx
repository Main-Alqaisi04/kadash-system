"use client";

import { useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { saveViewModeAction } from "./prefs-actions";

const MODES = [
  { value: "mobile", label: "عرض الهاتف", hint: "الافتراضي: قوائم مرتبة وأزرار كبيرة", icon: Smartphone },
  { value: "desktop", label: "عرض سطح المكتب", hint: "الصفحة كاملة كما على الكمبيوتر، تقبل التكبير بالأصابع", icon: Monitor },
] as const;

export function ViewModeCard({ initial }: { initial: "mobile" | "desktop" }) {
  const [mode, setMode] = useState(initial);
  const [pending, run] = useAction();
  return (
    <Card>
      <CardHeader>
        <CardTitle>طريقة العرض على الجوال</CardTitle>
        <CardDescription>تُحفظ لحسابك وتنطبق على كل أجهزتك.</CardDescription>
      </CardHeader>
      <CardContent>
        <div role="radiogroup" aria-label="طريقة العرض" className="grid gap-2 sm:grid-cols-2">
          {MODES.map(({ value, label, hint, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              disabled={pending}
              onClick={() => {
                setMode(value);
                run(() => saveViewModeAction(value), value === "desktop" ? "تم التحويل إلى عرض سطح المكتب ✓" : "تم التحويل إلى عرض الهاتف ✓");
              }}
              className={cn("flex min-h-20 items-center gap-3 rounded-lg border px-4 text-start", mode === value ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}
            >
              <Icon className="size-6 shrink-0" />
              <span>
                <span className="block font-medium">{label}</span>
                <span className="block text-sm text-muted-foreground">{hint}</span>
              </span>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
