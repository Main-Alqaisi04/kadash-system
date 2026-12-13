"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { UserScreenToggles, type ScreenOverrideMap } from "@/components/admin/screen-toggles";
import { Button } from "@/components/ui/button";
import type { Kind, Placement, UserScreenRow } from "@/lib/permissions";
import { useAction } from "@/lib/use-action";
import { saveUserScreensAction } from "../actions";

function toMap(rows: UserScreenRow[]): ScreenOverrideMap {
  return Object.fromEntries(rows.map((r) => [r.key, { visible: r.visible, sort: r.sort, placement: r.placement ?? null }]));
}

export function ScreensTab({
  userId,
  kind,
  isSelf,
  roleScreens,
  rolePlacement,
  overrides,
}: {
  userId: string;
  kind: Kind;
  isSelf: boolean;
  roleScreens: Record<string, boolean>;
  rolePlacement: Record<string, Placement>;
  overrides: UserScreenRow[];
}) {
  const [value, setValue] = useState<ScreenOverrideMap>(() => toMap(overrides));
  const [pending, run] = useAction();

  function save(next: ScreenOverrideMap, msg: string) {
    const rows = Object.entries(next).map(([key, v]) => ({ key, visible: v.visible, sort: v.sort, placement: v.placement }));
    run(() => saveUserScreensAction(userId, rows), msg);
  }

  return (
    <div className="space-y-4">
      <p className="flex gap-2 rounded-md border border-info/30 bg-info/8 p-3 text-base">
        <Info className="mt-0.5 size-5 shrink-0 text-info" />
        {kind === "admin"
          ? isSelf
            ? "الإخفاء والنقل إلى المزيد يغيّران قائمتك فقط، وتبقى صلاحياتك كاملة وتستطيع فتح أي صفحة."
            : "هذا أدمن: الإخفاء والنقل إلى المزيد يغيّران قائمته فقط، وصلاحياته تبقى كاملة."
          : "المفاتيح تبدأ من إعدادات الدور. أي تغيير هنا (إظهار، إخفاء، القائمة أو المزيد) يصير استثناءً لهذا الشخص فقط (مخصص)."}
      </p>

      <UserScreenToggles
        kind={kind}
        roleScreens={roleScreens}
        rolePlacement={rolePlacement}
        value={value}
        onChange={setValue}
      />

      <div className="sticky bottom-20 z-10 flex flex-wrap gap-2 rounded-lg border bg-card/95 p-3 shadow-card backdrop-blur md:bottom-4">
        <Button disabled={pending} onClick={() => save(value, "تم حفظ الواجهات ✓")} className="max-md:flex-1">
          حفظ
        </Button>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => {
            setValue({});
            save({}, "تم إرجاع الواجهات لإعدادات الدور ✓");
          }}
          className="max-md:flex-1"
        >
          إرجاع كل شيء لإعدادات الدور
        </Button>
      </div>
    </div>
  );
}
