import type { Metadata } from "next";
import { Building } from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "تسجيل الدخول" };

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <span className="flex size-14 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Building className="size-8" />
          </span>
          <h1 className="text-2xl font-bold">منظومة العمليات</h1>
          <p className="text-muted-foreground">ادخل باسم المستخدم وكلمة المرور التي أعطاك إياها المسؤول.</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
