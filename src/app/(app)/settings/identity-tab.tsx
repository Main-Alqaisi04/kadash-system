"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Field } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAction } from "@/lib/use-action";
import { removeLogoAction, saveBrandingAction } from "./actions";

/** Settings → الهوية (admin only): the system name and logo shown on the login page, header, tab title, app icon, portal and PDFs. */
export function IdentityTab({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const [value, setValue] = useState(name);
  const [file, setFile] = useState<File | null>(null);
  const [pending, run] = useAction();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Card>
      <CardHeader>
        <CardTitle>هوية النظام</CardTitle>
      </CardHeader>
      <CardContent className="max-w-lg space-y-4">
        <Field label="اسم النظام" hint="يظهر في صفحة الدخول والرأس وعنوان التبويب واسم التطبيق على الجوال.">
          <Input aria-label="اسم النظام" value={value} onChange={(e) => setValue(e.target.value)} maxLength={60} />
        </Field>
        <Field label="الشعار" hint="صورة PNG أو JPG بحجم أقل من 1 ميغابايت. PNG مربّع يصلح أيضاً كأيقونة للتطبيق.">
          <div className="flex items-center gap-3">
            {file || logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={file ? URL.createObjectURL(file) : logoUrl!} alt="الشعار الحالي" className="size-16 rounded-lg border bg-white object-contain p-1" />
            ) : (
              <span className="grid size-16 place-items-center rounded-lg border border-dashed text-muted-foreground"><ImagePlus /></span>
            )}
            <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" aria-label="ملف الشعار" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <Button type="button" variant="outline" onClick={() => ref.current?.click()}>{file ? "تغيير الملف" : logoUrl ? "استبدال الشعار" : "رفع شعار"}</Button>
            {logoUrl && !file && (
              <Button type="button" variant="outline" disabled={pending} onClick={() => run(() => removeLogoAction(), "تم حذف الشعار ✓")}>
                <Trash2 className="text-danger" />
                حذف
              </Button>
            )}
          </div>
        </Field>
        <Button
          type="button"
          variant="success"
          disabled={pending}
          onClick={() => {
            const fd = new FormData();
            fd.set("name", value);
            if (file) fd.set("logo", file);
            run(() => saveBrandingAction(fd), "تم حفظ الهوية ✓", () => setFile(null));
          }}
        >
          حفظ
        </Button>
      </CardContent>
    </Card>
  );
}
