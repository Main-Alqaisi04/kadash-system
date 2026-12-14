"use client";

import { useState } from "react";
import { Monitor, Smartphone, Volume2, VolumeX } from "lucide-react";
import { useNotifications } from "@/components/shell/notification-center";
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

/** حسابي → صوت الإشعارات (the same switch as next to the bell). */
export function SoundCard() {
  const { muted, setMuted } = useNotifications();
  return (
    <Card>
      <CardHeader>
        <CardTitle>صوت الإشعارات</CardTitle>
        <CardDescription>يُسمع صوت قصير مع كل إشعار جديد. على الآيفون يلزم لمسة واحدة على الصفحة بعد فتح التطبيق ليسمح المتصفح بالصوت.</CardDescription>
      </CardHeader>
      <CardContent>
        <button type="button" role="switch" aria-checked={!muted} onClick={() => setMuted(!muted)} className="flex h-20 w-full items-center gap-3 rounded-lg border px-4 text-start hover:bg-muted">
          {muted ? <VolumeX className="size-6 shrink-0" /> : <Volume2 className="size-6 shrink-0" />}
          <span className="flex-1">
            <span className="block font-medium">{muted ? "الصوت مكتوم" : "الصوت يعمل"}</span>
            <span className="block text-sm text-muted-foreground">{muted ? "اضغط لتشغيل الصوت" : "اضغط لكتم الصوت"}</span>
          </span>
          <span aria-hidden className={cn("flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors", !muted ? "justify-end bg-success" : "justify-start bg-border")}>
            <span className="size-5 rounded-full bg-white shadow" />
          </span>
        </button>
      </CardContent>
    </Card>
  );
}
