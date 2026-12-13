"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { UserPermissionToggles } from "@/components/admin/permission-toggles";
import { Button } from "@/components/ui/button";
import type { Kind } from "@/lib/permissions";
import { useAction } from "@/lib/use-action";
import { saveUserPermsAction } from "../actions";

export function PermsTab({
  userId,
  kind,
  rolePerms,
  overrides,
}: {
  userId: string;
  kind: Kind;
  rolePerms: string[];
  overrides: Record<string, boolean>;
}) {
  const [value, setValue] = useState<Record<string, boolean>>(overrides);
  const [pending, run] = useAction();

  if (kind === "admin") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border bg-card px-6 py-12 text-center">
        <ShieldCheck className="size-10 text-success" />
        <p className="text-lg font-bold">الأدمن يملك كل الصلاحيات</p>
        <p className="max-w-sm text-muted-foreground">لا يمكن سحب صلاحيات من أدمن. لتقييده غيّر دوره أولاً.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">
        المفاتيح تبدأ من صلاحيات الدور. التغيير هنا استثناء لهذا الشخص فقط، ويتقدّم على إعداد الدور.
      </p>
      <UserPermissionToggles rolePerms={rolePerms} value={value} onChange={setValue} />
      <div className="sticky bottom-20 z-10 flex flex-wrap gap-2 rounded-lg border bg-card/95 p-3 shadow-card backdrop-blur md:bottom-4">
        <Button disabled={pending} onClick={() => run(() => saveUserPermsAction(userId, value), "تم حفظ الصلاحيات ✓")} className="max-md:flex-1">
          حفظ
        </Button>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => {
            setValue({});
            run(() => saveUserPermsAction(userId, {}), "تم إرجاع الصلاحيات لإعدادات الدور ✓");
          }}
          className="max-md:flex-1"
        >
          إرجاع لإعدادات الدور
        </Button>
      </div>
    </div>
  );
}
