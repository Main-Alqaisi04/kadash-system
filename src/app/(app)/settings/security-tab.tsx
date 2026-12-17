"use client";

import { CircleCheckBig, Mail, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { sendTestMailAction, setEmailCodeAction } from "./security-actions";

export type SecurityInfo = { emailCode: boolean; testedAt: string | null; mailReady: boolean; admins: { id: string; name: string; hasEmail: boolean }[] };

export function SecurityTab({ info }: { info: SecurityInfo }) {
  const [pending, run] = useAction();
  const missing = info.admins.filter((a) => !a.hasEmail);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>القفل بعد المحاولات الخاطئة</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-base">
          <p>حسابات الأدمن تُقفل 15 دقيقة بعد 5 محاولات خاطئة. بقية الحسابات بعد 10.</p>
          <p className="text-muted-foreground">الأدمن يفتح القفل من ملف المستخدم ← «فتح القفل».</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>رمز على البريد عند الدخول من جهاز جديد (للأدمن)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="space-y-1.5 text-base">
            <Row ok={info.mailReady} text={info.mailReady ? "خدمة البريد مضبوطة" : "خدمة البريد غير مضبوطة: أضف RESEND_API_KEY و MAIL_FROM في .env.local وفي Vercel"} />
            <Row ok={!!info.testedAt} text={info.testedAt ? `رسالة التجربة وصلت (${formatDateTime(info.testedAt)})` : "لم تُرسل رسالة تجربة بعد"} />
            <Row ok={missing.length === 0} text={missing.length === 0 ? "لكل أدمن بريد محفوظ" : `بلا بريد (لن يُطلب منهم رمز): ${missing.map((a) => a.name).join("، ")}`} />
          </ul>
          <Button variant="outline" disabled={pending || !info.mailReady} onClick={() => run(sendTestMailAction, "أُرسلت رسالة تجربة إلى بريدك ✓")} className="max-md:w-full">
            <Mail className="size-5" />
            إرسال رسالة تجربة إلى بريدي
          </Button>
          <div className="flex min-h-14 items-center gap-3 rounded-md border px-3 py-2">
            <label htmlFor="email-code" className="flex-1 cursor-pointer">
              <span className="block text-base">طلب الرمز عند الدخول من جهاز جديد</span>
              <span className="block text-[13px] text-muted-foreground">بعد النجاح يُحفظ الجهاز ولا يُسأل عنه ثانية. لا يعمل إلا بعد رسالة تجربة ناجحة وبريدك محفوظ.</span>
            </label>
            <Switch
              id="email-code"
              checked={info.emailCode}
              disabled={pending}
              onCheckedChange={(on) => run(() => setEmailCodeAction(on), on ? "تم تشغيل رمز البريد ✓" : "تم إيقاف رمز البريد ✓")}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ ok, text }: { ok: boolean; text: string }) {
  return (
    <li className="flex items-start gap-2">
      {ok ? <CircleCheckBig className="mt-0.5 size-5 shrink-0 text-success" /> : <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" />}
      <span>{text}</span>
    </li>
  );
}
