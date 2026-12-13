"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Phase 0: UI only. Phase 1 wires this to Supabase Auth (username → internal email).
export function LoginForm() {
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});
  const [show, setShow] = useState(false);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const username = String(fd.get("username") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    const next: typeof errors = {};
    if (!username) next.username = "اكتب اسم المستخدم";
    if (!password) next.password = "اكتب كلمة المرور";
    setErrors(next);
    if (Object.keys(next).length) return;
    toast.info("تسجيل الدخول يُفعَّل في المرحلة 1");
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5 rounded-lg border bg-card p-6 shadow-card">
      <div className="space-y-2">
        <Label htmlFor="username" className="text-base">
          اسم المستخدم
        </Label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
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
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            dir="ltr"
            className="pe-12 text-start"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-error" : undefined}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            className="absolute inset-y-0 end-0 flex w-12 items-center justify-center text-muted-foreground"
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

      <Button type="submit" size="block">
        دخول
      </Button>
      <p className="text-center text-sm text-muted-foreground">نسيت كلمة المرور؟ تواصل مع المسؤول.</p>
    </form>
  );
}
