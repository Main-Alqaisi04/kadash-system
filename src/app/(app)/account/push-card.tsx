"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { savePushSubscriptionAction } from "./actions";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function b64(buf: ArrayBuffer | null) {
  return buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "";
}
function keyBytes(s: string) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** حسابي: turn urgent push notifications on or off for this device. */
export function PushCard() {
  const [state, setState] = useState<"loading" | "unsupported" | "off" | "on" | "blocked">("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!KEY || !("serviceWorker" in navigator) || !("PushManager" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function turnOn() {
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== "granted") return setState("blocked");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
      const res = await savePushSubscriptionAction({ endpoint: sub.endpoint, p256dh: b64(sub.getKey("p256dh")), auth: b64(sub.getKey("auth")) });
      if (!res.ok) throw new Error(res.error);
      setState("on");
      toast.success("تم تفعيل التنبيهات العاجلة على هذا الجهاز ✓");
    } catch {
      toast.error("تعذّر تفعيل التنبيهات. جرّب من جديد.");
    } finally {
      setBusy(false);
    }
  }
  async function turnOff() {
    setBusy(true);
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await savePushSubscriptionAction(null, sub.endpoint);
      await sub.unsubscribe();
    }
    setState("off");
    setBusy(false);
    toast.success("تم إيقاف التنبيهات على هذا الجهاز.");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><BellRing className="size-5" /> التنبيهات العاجلة على الجوال</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-muted-foreground">تصلك فقط الأمور العاجلة: تلف، فقدان، نقص، رفض، تأخير. الحركات العادية تظهر في التطبيق بدون إشعار.</p>
        {state === "unsupported" && (
          <p className="text-warning">
            {typeof window !== "undefined" && !window.isSecureContext
              ? "التنبيهات تحتاج الموقع بصيغة https أو التطبيق المثبّت على الشاشة الرئيسية. جوالك سليم، افتح الرابط الآمن أو ثبّت التطبيق."
              : "على الآيفون ثبّت التطبيق على الشاشة الرئيسية أولاً لتصلك التنبيهات."}
          </p>
        )}
        {state === "blocked" && <p className="text-danger">التنبيهات محظورة من إعدادات المتصفح لهذا الموقع.</p>}
        {state === "off" && <Button variant="success" disabled={busy} onClick={turnOn}>تفعيل التنبيهات</Button>}
        {state === "on" && <Button variant="outline" disabled={busy} onClick={turnOff}>إيقاف التنبيهات على هذا الجهاز</Button>}
      </CardContent>
    </Card>
  );
}
