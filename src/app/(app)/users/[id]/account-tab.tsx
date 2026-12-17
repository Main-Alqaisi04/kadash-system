"use client";

import { useState } from "react";
import { Copy, LogOut, Wand2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { copyText } from "@/lib/clipboard";
import { formatDateTime } from "@/lib/format";
import { generatePassword, passwordProblem, usernameProblem } from "@/lib/password";
import { useAction } from "@/lib/use-action";
import { forgetDevicesAction } from "@/app/(app)/settings/security-actions";
import { setPasswordAction, signOutEverywhereAction, updateAccountAction } from "../actions";
import type { ListUser } from "../users-list";

export function AccountTab({ user }: { user: ListUser }) {
  const [fullName, setFullName] = useState(user.fullName);
  const [username, setUsername] = useState(user.username);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [contactEmail, setContactEmail] = useState(user.contactEmail ?? "");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ fullName?: string; username?: string; password?: string }>({});
  const [confirmSignout, setConfirmSignout] = useState(false);
  const [pending, run] = useAction();

  function saveAccount(e: React.FormEvent) {
    e.preventDefault();
    const next = {
      fullName: fullName.trim().length < 2 ? "اكتب الاسم الكامل" : undefined,
      username: usernameProblem(username.trim()) ?? undefined,
    };
    setErrors(next);
    if (next.fullName || next.username) return;
    run(() => updateAccountAction(user.id, { fullName, username, phone, contactEmail }), "تم حفظ بيانات الحساب ✓");
  }

  function savePassword(e: React.FormEvent) {
    e.preventDefault();
    const p = passwordProblem(password, user.kind === "admin");
    setErrors({ password: p ?? undefined });
    if (p) return;
    run(() => setPasswordAction(user.id, password), `تم تعيين كلمة مرور جديدة لـ ${user.fullName} ✓`);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>بيانات الحساب</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveAccount} noValidate className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="acc-name" className="text-base">
                الاسم
              </Label>
              <Input id="acc-name" value={fullName} onChange={(e) => setFullName(e.target.value)} aria-invalid={!!errors.fullName} />
              {errors.fullName && <p className="text-sm text-danger">{errors.fullName}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="acc-username" className="text-base">
                اسم المستخدم
              </Label>
              <Input
                id="acc-username"
                dir="auto"
                className="text-start"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                aria-invalid={!!errors.username}
              />
              {errors.username ? (
                <p className="text-sm text-danger">{errors.username}</p>
              ) : (
                <p className="text-[13px] text-muted-foreground">تغييره يغيّر الاسم الذي يدخل به الموظف.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="acc-phone" className="text-base">
                الهاتف
              </Label>
              <Input id="acc-phone" dir="ltr" inputMode="tel" className="text-start" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            {user.kind === "admin" && (
              <div className="space-y-2">
                <Label htmlFor="acc-email" className="text-base">
                  البريد الإلكتروني (لرمز الدخول)
                </Label>
                <Input id="acc-email" type="email" dir="ltr" inputMode="email" className="text-start" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
                <p className="text-[13px] text-muted-foreground">يصله رمز عند الدخول من جهاز جديد إذا فُعّل ذلك من الإعدادات ← الأمان.</p>
              </div>
            )}
            <Button type="submit" disabled={pending} className="max-md:w-full">
              حفظ
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>كلمة المرور</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={savePassword} noValidate className="space-y-3">
              <Label htmlFor="acc-pw" className="text-base">
                كلمة مرور جديدة
              </Label>
              <div className="flex gap-2">
                <Input
                  id="acc-pw"
                  dir="ltr"
                  className="qty text-start"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={!!errors.password}
                />
                <Button type="button" variant="outline" onClick={() => setPassword(generatePassword())}>
                  <Wand2 className="size-4" />
                  توليد
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={!password}
                  onClick={() => copyText(password)}
                  aria-label="نسخ كلمة المرور"
                >
                  <Copy className="size-4" />
                </Button>
              </div>
              {errors.password && <p className="text-sm text-danger">{errors.password}</p>}
              <Button type="submit" disabled={pending} className="max-md:w-full">
                تعيين كلمة المرور
              </Button>
              <p className="text-sm text-muted-foreground">أعطِ الموظف الكلمة الجديدة، ويستطيع تغييرها من حسابي.</p>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>الأجهزة والدخول</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-base">
              <dt className="text-muted-foreground">آخر دخول</dt>
              <dd>{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "لم يدخل بعد"}</dd>
              <dt className="text-muted-foreground">محاولات خاطئة</dt>
              <dd className="qty">{user.failedLoginCount} من {user.kind === "admin" ? 5 : 10}</dd>
              <dt className="text-muted-foreground">مقفل حتى</dt>
              <dd>{user.lockedUntil ? formatDateTime(user.lockedUntil) : "غير مقفل"}</dd>
            </dl>
            <Button variant="outline" disabled={pending} onClick={() => setConfirmSignout(true)} className="max-md:w-full">
              <LogOut className="size-4" />
              تسجيل خروج من كل الأجهزة
            </Button>
            {user.kind === "admin" && (
              <Button variant="outline" disabled={pending} onClick={() => run(() => forgetDevicesAction(user.id), "نُسيت الأجهزة الموثوقة ✓ سيُطلب رمز جديد عند الدخول")} className="max-md:w-full">
                نسيان الأجهزة الموثوقة
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmSignout}
        onOpenChange={setConfirmSignout}
        title={`تسجيل خروج ${user.fullName} من كل الأجهزة؟`}
        description="سيحتاج للدخول من جديد على كل جهاز. حسابه يبقى نشطاً."
        confirmLabel="تسجيل الخروج من كل الأجهزة"
        pending={pending}
        onConfirm={() =>
          run(() => signOutEverywhereAction(user.id), `تم تسجيل خروج ${user.fullName} من كل الأجهزة ✓`, () =>
            setConfirmSignout(false),
          )
        }
      />
    </div>
  );
}
