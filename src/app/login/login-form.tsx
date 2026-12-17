"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginAction, type LoginState } from "./actions";

export function LoginForm({ next, notice }: { next: string; notice?: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const [show, setShow] = useState(false);
  // controlled, so they survive the form reset after a submit (the code step re-sends them)
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const errors = state.fields ?? {};

  return (
    <form action={formAction} noValidate className="space-y-5 rounded-lg border bg-card p-6 shadow-card">
      <input type="hidden" name="next" value={next} />

      {(state.error || notice) && (
        <div
          role="alert"
          className={
            state.error
              ? "flex gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-danger"
              : "rounded-md border border-info/40 bg-info/10 p-3"
          }
        >
          {state.error && <TriangleAlert className="mt-0.5 size-5 shrink-0" />}
          <p>{state.error ?? notice}</p>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="username" className="text-base">
          اسم المستخدم
        </Label>
        <Input
          id="username"
          name="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          dir="auto"
          className="text-start"
          aria-invalid={!!errors.username}
          aria-describedby={errors.username ? "username-error" : undefined}
        />
        {errors.username && (
          <p id="username-error" className="text-sm text-danger">
            {errors.username}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="password" className="text-base">
          كلمة المرور
        </Label>
        <div className="relative" dir="ltr">
          <Input
            id="password"
            name="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type={show ? "text" : "password"}
            autoComplete="current-password"
            dir="ltr"
            className="pr-14 text-left"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-error" : undefined}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
          >
            {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </div>
        {errors.password && (
          <p id="password-error" className="text-sm text-danger">
            {errors.password}
          </p>
        )}
      </div>

      {state.needCode && (
        <div className="space-y-2 rounded-md border border-info/40 bg-info/10 p-3">
          <Label htmlFor="code" className="text-base">
            رمز الدخول
          </Label>
          <p className="text-sm text-muted-foreground">جهاز جديد: أرسلنا رمزاً من 6 أرقام إلى <span dir="ltr">{state.needCode.to}</span>. صالح 10 دقائق.</p>
          <Input id="code" name="code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={8} dir="ltr" className="qty text-center text-xl tracking-widest" />
        </div>
      )}

      <Button type="submit" size="block" disabled={pending}>
        {pending ? "جارٍ الدخول…" : state.needCode ? "تأكيد الرمز" : "دخول"}
      </Button>
      <Link href="/register" className="flex h-12 items-center justify-center rounded-md border font-medium hover:bg-muted">
        تسجيل موظف جديد
      </Link>
      <p className="text-center text-sm text-muted-foreground">نسيت كلمة المرور؟ اطلب من الأدمن تعيين كلمة جديدة.</p>
    </form>
  );
}
