import type { Metadata } from "next";
import Link from "next/link";
import { LayoutList, LogOut } from "lucide-react";
import { PageHeader } from "@/components/common/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { signOutAction } from "@/app/auth/actions";
import { requireUser } from "@/lib/auth";
import { DisplayPrefs } from "./display-prefs";
import { InstallCard } from "./install-card";
import { PasswordCard } from "./password-card";
import { PushCard } from "./push-card";
import { SoundCard, ViewModeCard } from "./view-mode-card";

export const metadata: Metadata = { title: "حسابي" };

export default async function AccountPage() {
  const me = await requireUser();
  return (
    <>
      <PageHeader title="حسابي" description="بياناتك وكلمة المرور وإعدادات العرض على هذا الجهاز." />
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>معلوماتي</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-base">
                <dt className="text-muted-foreground">الاسم</dt>
                <dd className="font-medium">{me.fullName}</dd>
                <dt className="text-muted-foreground">اسم المستخدم</dt>
                <dd dir="ltr" className="text-end">
                  {me.username}
                </dd>
                <dt className="text-muted-foreground">الدور</dt>
                <dd>{me.roleName}</dd>
                <dt className="text-muted-foreground">المدير المباشر</dt>
                <dd>{me.managerName ?? "—"}</dd>
                {me.department && (
                  <>
                    <dt className="text-muted-foreground">القسم</dt>
                    <dd>{me.department}</dd>
                  </>
                )}
              </dl>
              <p className="mt-3 text-sm text-muted-foreground">لتعديل بياناتك تواصل مع الأدمن.</p>
            </CardContent>
          </Card>
          <PasswordCard />
        </div>

        <ViewModeCard initial={me.prefs.viewMode} />

        <SoundCard />

        <PushCard />

        <DisplayPrefs />

        <InstallCard />

        <div className="flex flex-wrap gap-2">
          {me.isAdmin && (
            <Link href={`/users/${me.id}?tab=screens`} className={buttonVariants({ variant: "outline", className: "max-md:w-full" })}>
              <LayoutList className="size-5" />
              تخصيص قائمتي
            </Link>
          )}
          <form action={signOutAction} className="max-md:w-full">
            <Button type="submit" variant="outline" className="w-full text-danger hover:text-danger">
              <LogOut className="size-5" />
              تسجيل الخروج
            </Button>
          </form>
        </div>
      </div>
    </>
  );
}
