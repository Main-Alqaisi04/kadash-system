"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PROJECT_STATUS_UI, type ProjectStatus } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { saveProjectAction } from "./actions";

const NONE = "none";

export type ProjectFormValue = {
  id?: string;
  name: string;
  code: string;
  location: string;
  status: ProjectStatus;
  managerId: string | null;
};

const EMPTY: ProjectFormValue = { name: "", code: "", location: "", status: "active", managerId: null };

export function ProjectForm({
  open,
  onOpenChange,
  managers,
  initial,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  managers: { id: string; name: string }[];
  initial?: ProjectFormValue;
}) {
  const router = useRouter();
  const [v, setV] = useState<ProjectFormValue>(initial ?? EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useAction();
  const set = <K extends keyof ProjectFormValue>(k: K, val: ProjectFormValue[K]) => setV((p) => ({ ...p, [k]: val }));

  function submit() {
    if (!v.name.trim()) {
      setError("اكتب اسم المشروع");
      return;
    }
    setError(null);
    run(
      () => saveProjectAction(v),
      initial?.id ? "تم حفظ المشروع" : `تمت إضافة المشروع "${v.name.trim()}"`,
      (id) => {
        onOpenChange(false);
        if (!initial?.id && id) router.push(`/projects/${id}`);
        else setV(initial ?? EMPTY);
      },
    );
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => {
        if (o) setV(initial ?? EMPTY);
        onOpenChange(o);
      }}
      title={initial?.id ? `تعديل ${initial.name}` : "إضافة مشروع"}
      description="مدير المشروع يرى عهدة فريق مشروعه وتقاريره."
      onSubmit={submit}
      pending={pending}
    >
      <Field id="p-name" label="اسم المشروع" required error={error}>
        <Input id="p-name" value={v.name} onChange={(e) => set("name", e.target.value)} placeholder="مثال: بركة 27" aria-invalid={!!error} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="p-code" label="الرمز">
          <Input id="p-code" value={v.code} onChange={(e) => set("code", e.target.value)} placeholder="BRK-27" dir="ltr" />
        </Field>
        <Field id="p-status" label="الحالة">
          <Select value={v.status} onValueChange={(s) => set("status", s as ProjectStatus)}>
            <SelectTrigger id="p-status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PROJECT_STATUS_UI) as ProjectStatus[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {PROJECT_STATUS_UI[k].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field id="p-loc" label="الموقع">
        <Input id="p-loc" value={v.location} onChange={(e) => set("location", e.target.value)} placeholder="الحي، المدينة" />
      </Field>
      <Field id="p-mgr" label="مدير المشروع" hint={managers.length ? undefined : "لا يوجد مستخدم بدور مدير مشروع بعد. أنشئه من المستخدمين."}>
        <Select value={v.managerId ?? NONE} onValueChange={(m) => set("managerId", m === NONE ? null : m)}>
          <SelectTrigger id="p-mgr" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>بدون مدير</SelectItem>
            {managers.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </FormSheet>
  );
}
