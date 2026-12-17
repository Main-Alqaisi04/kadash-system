"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changeOwnPasswordAction, type PasswordFields } from "./actions";

const FIELDS: { key: keyof PasswordFields; label: string; auto: string }[] = [
  { key: "current", label: "كلمة المرور الحالية", auto: "current-password" },
  { key: "next", label: "كلمة المرور الجديدة", auto: "new-password" },
  { key: "confirm", label: "تأكيد كلمة المرور الجديدة", auto: "new-password" },
];

export function PasswordCard() {
  const [values, setValues] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<PasswordFields>({});
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await changeOwnPasswordAction(values.current, values.next, values.confirm);
      if (res.ok) {
        toast.success("تم تغيير كلمة المرور ✓");
        setValues({ current: "", next: "", confirm: "" });
        setErrors({});
      } else {
        setErrors(res.fields ?? {});
        if (!res.fields) toast.error(res.error);
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>تغيير كلمة المرور</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate className="space-y-3">
          {FIELDS.map((f) => (
            <div key={f.key} className="space-y-1">
              <Label htmlFor={`pw-${f.key}`} className="text-base">
                {f.label}
              </Label>
              <Input
                id={`pw-${f.key}`}
                type="password"
                dir="ltr"
                className="text-start"
                autoComplete={f.auto}
                value={values[f.key]}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                aria-invalid={!!errors[f.key]}
              />
              {errors[f.key] && <p className="text-sm text-danger">{errors[f.key]}</p>}
            </div>
          ))}
          <p className="text-[13px] text-muted-foreground">بلا شروط. (حساب الأدمن: 8 أحرف على الأقل.)</p>
          <Button type="submit" disabled={pending} className="max-md:w-full">
            {pending ? "جارٍ الحفظ…" : "حفظ كلمة المرور"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
