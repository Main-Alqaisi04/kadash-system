import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { Building } from "lucide-react";
import { getBranding } from "@/lib/branding";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "تسجيل موظف جديد" };

async function Brand() {
  const b = await getBranding();
  return (
    <div className="mb-8 flex flex-col items-center gap-3 text-center">
      {b.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={b.logoUrl} alt={b.name} className="h-16 w-auto max-w-[12rem] object-contain" />
      ) : (
        <span className="flex size-14 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Building className="size-8" />
        </span>
      )}
      <h1 className="text-2xl font-bold">تسجيل موظف جديد</h1>
      <p className="text-muted-foreground">اكتب بياناتك. تفتح الإدارة حسابك وتحدد دورك بعد المراجعة.</p>
    </div>
  );
}

async function Form() {
  await connection(); // the form carries the time it was opened (bot check): never prerender it
  return <RegisterForm siteKey={process.env.TURNSTILE_SITE_KEY || null} />;
}

export default function RegisterPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <Suspense fallback={null}>
          <Brand />
        </Suspense>
        <Suspense fallback={null}>
          <Form />
        </Suspense>
      </div>
    </main>
  );
}
