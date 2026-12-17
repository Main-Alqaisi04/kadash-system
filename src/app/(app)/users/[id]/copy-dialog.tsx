"use client";

import { useState } from "react";
import { UserMultiSelect, type PickUser } from "@/components/admin/user-picker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useAction } from "@/lib/use-action";
import { copySettingsAction, type CopyParts } from "../actions";
import type { ListUser } from "../users-list";

const PARTS: { key: keyof CopyParts; label: string }[] = [
  { key: "screens", label: "الواجهات" },
  { key: "perms", label: "الصلاحيات" },
  { key: "recipients", label: "قوائم الاختيار" },
  { key: "role", label: "الأدوار" },
  { key: "manager", label: "المدراء المباشرون" },
  { key: "department", label: "الأقسام" },
];

export function CopyDialog({
  open,
  onOpenChange,
  source,
  users,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  source: ListUser;
  users: PickUser[];
}) {
  const [targets, setTargets] = useState<string[]>([]);
  const [parts, setParts] = useState<CopyParts>({ screens: true, perms: true, recipients: false, role: false, manager: false, department: false });
  const [pending, run] = useAction();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg">نسخ إعدادات {source.fullName}</DialogTitle>
          <DialogDescription className="text-base">ما تختاره يحل محل إعدادات الأشخاص المختارين.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-base">إلى</Label>
            <UserMultiSelect users={users} value={targets} onChange={setTargets} placeholder="اختر المستخدمين" />
          </div>
          <fieldset className="space-y-1">
            <legend className="mb-1 text-base font-medium">ماذا تنسخ</legend>
            {PARTS.map((p) => (
              <label key={p.key} className="flex h-11 cursor-pointer items-center gap-3">
                <Checkbox checked={parts[p.key]} onCheckedChange={(v) => setParts((s) => ({ ...s, [p.key]: v === true }))} />
                <span className="text-base">{p.label}</span>
              </label>
            ))}
          </fieldset>
        </div>
        <DialogFooter className="gap-2 sm:justify-start">
          <Button
            disabled={pending}
            onClick={() =>
              run(() => copySettingsAction(source.id, targets, parts), (n) => `تم النسخ إلى ${n} مستخدمين ✓`, () => {
                setTargets([]);
                onOpenChange(false);
              })
            }
          >
            {pending ? "جارٍ النسخ…" : `نسخ إلى ${targets.length} مستخدمين`}
          </Button>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            إلغاء
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
