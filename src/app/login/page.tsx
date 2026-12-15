import { Suspense } from "react";
import type { Metadata } from "next";
import { Building } from "lucide-react";
import { getBranding } from "@/lib/branding";
import { Skeleton } from "@/components/ui/skeleton";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "تسجيل الدخول" };

const NOTICES: Record<string, string> = {
  session: "انتهت جلستك أو تم إيقاف الحساب. ادخل من جديد.",
  signout: "تم تسجيل الخروج ✓",
  password: "تم تغيير كلمة المرور. ادخل بالكلمة الجديدة.",
};

async function LoginFormWithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/";
  const reason = typeof sp.reason === "string" ? sp.reason : undefined;
  return <LoginForm next={next} notice={reason ? NOTICES[reason] : undefined} />;
}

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
      <h1 className="text-2xl font-bold">{b.name}</h1>
      <p className="text-muted-foreground">ادخل باسم المستخدم وكلمة المرور التي أعطاك إياها المسؤول.</p>
    </div>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <Suspense fallback={null}>
          <Brand />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-80 w-full rounded-lg" />}>
          <LoginFormWithParams searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
