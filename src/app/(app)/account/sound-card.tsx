"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useNotifications } from "@/components/shell/notification-center";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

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
