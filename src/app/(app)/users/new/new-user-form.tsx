"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CircleCheckBig, Copy, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { UserSelect, type PickUser } from "@/components/admin/user-picker";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DepartmentRow, RoleRow } from "@/lib/data/admin";
import { copyText } from "@/lib/clipboard";
import { generatePassword } from "@/lib/password";
import { createUserAction, type CreateUserInput } from "../actions";

type Fields = Partial<Record<keyof CreateUserInput, string>>;

function FieldError({ id, msg }: { id: string; msg?: string }) {
  return msg ? (
    <p id={id} className="text-sm text-danger">
      {msg}
    </p>
  ) : null;
}

export function NewUserForm({
  roles,
  departments,
  managers,
}: {
  roles: RoleRow[];
  departments: DepartmentRow[];
  managers: PickUser[];
}) {
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [roleId, setRoleId] = useState("");
  const [managerId, setManagerId] = useState<string | null>(null);
  const [departmentId, setDepartmentId] = useState("none");
  const [fields, setFields] = useState<Fields>({});
  const [created, setCreated] = useState<{ id: string; username: string; password: string; name: string } | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await createUserAction({
        fullName,
        username,
        password,
        phone,
        roleId,
        managerId,
        departmentId: departmentId === "none" ? null : departmentId,
      });
      if (res.ok) {
        setCreated({ id: res.id, username: res.username, password: res.password, name: fullName.trim() });
        toast.success(`تم إنشاء حساب ${fullName.trim()} ✓`);
      } else {
        setFields(res.fields ?? {});
        if (res.error) toast.error(res.error);
      }
    });
  }

  if (created) {
    const text = `اسم المستخدم: ${created.username}\nكلمة المرور: ${created.password}`;
    return (
      <Card className="max-w-xl border-success/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-success">
            <CircleCheckBig className="size-6" />
            تم إنشاء حساب {created.name}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground">أعطِ الموظف هذه البيانات. كلمة المرور لا تظهر مرة أخرى.</p>
          <dl className="space-y-2 rounded-md border bg-muted/40 p-4">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">اسم المستخدم</dt>
              <dd dir="ltr" className="qty font-medium">
                {created.username}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">كلمة المرور</dt>
              <dd dir="ltr" className="qty font-medium">
                {created.password}
              </dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => copyText(text)}>
              <Copy className="size-4" />
              نسخ
            </Button>
            <Link href={`/users/${created.id}`} className={buttonVariants()}>
              فتح ملف المستخدم
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="max-w-2xl space-y-5 rounded-lg border bg-card p-4 shadow-card md:p-6">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="fullName" className="text-base">
            الاسم الكامل *
          </Label>
          <Input
            id="fullName"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            aria-invalid={!!fields.fullName}
            aria-describedby="fullName-err"
          />
          <FieldError id="fullName-err" msg={fields.fullName} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="username" className="text-base">
            اسم المستخدم *
          </Label>
          <Input
            id="username"
            dir="ltr"
            className="text-start"
            value={username}
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
            aria-invalid={!!fields.username}
            aria-describedby="username-hint username-err"
          />
          <p id="username-hint" className="text-[13px] text-muted-foreground">
            أحرف إنجليزية صغيرة وأرقام و . _ - (مثل ahmad.k)
          </p>
          <FieldError id="username-err" msg={fields.username} />
        </div>

        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="password" className="text-base">
            كلمة المرور المؤقتة *
          </Label>
          <div className="flex gap-2">
            <Input
              id="password"
              dir="ltr"
              className="qty text-start"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={!!fields.password}
              aria-describedby="password-err"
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
          <FieldError id="password-err" msg={fields.password} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="phone" className="text-base">
            الهاتف
          </Label>
          <Input id="phone" dir="ltr" inputMode="tel" className="text-start" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>

        <div className="space-y-2">
          <Label className="text-base">الدور *</Label>
          <Select value={roleId} onValueChange={setRoleId}>
            <SelectTrigger className="w-full" aria-invalid={!!fields.roleId}>
              <SelectValue placeholder="اختر الدور" />
            </SelectTrigger>
            <SelectContent>
              {roles.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name_ar}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError id="role-err" msg={fields.roleId} />
        </div>

        <div className="space-y-2">
          <Label className="text-base">المدير المباشر</Label>
          <UserSelect users={managers} value={managerId} onChange={setManagerId} none="بدون مدير" />
        </div>

        <div className="space-y-2">
          <Label className="text-base">القسم</Label>
          <Select value={departmentId} onValueChange={setDepartmentId}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">بدون قسم</SelectItem>
              {departments.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-2">
        <Button type="submit" disabled={pending} className="max-md:w-full">
          {pending ? "جارٍ الإنشاء…" : "إنشاء الحساب"}
        </Button>
        <Link href="/users" className={buttonVariants({ variant: "secondary", className: "max-md:w-full" })}>
          إلغاء
        </Link>
      </div>
    </form>
  );
}
