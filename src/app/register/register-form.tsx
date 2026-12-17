"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { CircleCheckBig, Eye, EyeOff, TriangleAlert } from "lucide-react";
import { BotFields } from "@/components/portal/bot-fields";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerAction, type RegisterState } from "./actions";

export function RegisterForm({ siteKey }: { siteKey: string | null }) {
  const [state, formAction, pending] = useActionState<RegisterState, FormData>(registerAction, {});
  const [show, setShow] = useState(false);
  const f = state.fields ?? {};

  if (state.done) {
    return (
      <div className="space-y-4 rounded-lg border border-success/40 bg-card p-6 text-center shadow-card">
        <CircleCheckBig className="mx-auto size-12 text-success" />
        <h2 className="text-xl font-bold">تم استلام طلبك</h2>
        <p className="text-muted-foreground">طلبك بانتظار موافقة الإدارة. عندما تفتح الإدارة حسابك ادخل باسم المستخدم وكلمة المرور التي كتبتها.</p>
        <Link href="/login" className={buttonVariants({ size: "block" })}>
          العودة لتسجيل الدخول
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} noValidate className="relative space-y-5 rounded-lg border bg-card p-6 shadow-card">
      {state.error && (
        <div role="alert" className="flex gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-danger">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" />
          <p>{state.error}</p>
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="fullName" className="text-base">الاسم الكامل *</Label>
        <Input id="fullName" name="fullName" defaultValue={state.values?.fullName} autoComplete="name" aria-invalid={!!f.fullName} />
        {f.fullName && <p className="text-sm text-danger">{f.fullName}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="username" className="text-base">اسم المستخدم *</Label>
        <Input id="username" name="username" defaultValue={state.values?.username} autoComplete="username" autoCapitalize="none" spellCheck={false} dir="auto" className="text-start" aria-invalid={!!f.username} />
        <p className="text-[13px] text-muted-foreground">بلا شروط: عربي أو إنجليزي أو أرقام.</p>
        {f.username && <p className="text-sm text-danger">{f.username}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="password" className="text-base">كلمة المرور *</Label>
        <div className="relative" dir="ltr">
          <Input id="password" name="password" type={show ? "text" : "password"} autoComplete="new-password" dir="ltr" className="pr-14 text-left" aria-invalid={!!f.password} />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-md text-muted-foreground hover:text-foreground">
            {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </div>
        {f.password && <p className="text-sm text-danger">{f.password}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="phone" className="text-base">الهاتف (اختياري)</Label>
        <Input id="phone" name="phone" defaultValue={state.values?.phone} inputMode="tel" autoComplete="tel" dir="ltr" className="text-start" />
      </div>
      <BotFields siteKey={siteKey} />
      <Button type="submit" size="block" disabled={pending}>{pending ? "جارٍ الإرسال…" : "إرسال الطلب"}</Button>
      <Link href="/login" className="block text-center text-sm text-muted-foreground hover:underline">لدي حساب: تسجيل الدخول</Link>
    </form>
  );
}
