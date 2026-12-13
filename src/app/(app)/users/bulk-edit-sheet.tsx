"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { BulkPermissionToggles, type BulkPermChoice } from "@/components/admin/permission-toggles";
import { BulkScreenToggles, type BulkChoice } from "@/components/admin/screen-toggles";
import { UserMultiSelect, UserSelect, type PickUser } from "@/components/admin/user-picker";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { RoleRow } from "@/lib/data/admin";
import { cn } from "@/lib/utils";
import { bulkApplyAction, type BulkInput } from "./actions";
import type { ListUser } from "./users-list";

type Part = "screens" | "perms" | "role" | "manager" | "recipients" | "status";

const PARTS: { key: Part; label: string }[] = [
  { key: "screens", label: "الواجهات" },
  { key: "perms", label: "الصلاحيات" },
  { key: "role", label: "الدور" },
  { key: "manager", label: "المدير المباشر" },
  { key: "recipients", label: "قوائم الاختيار" },
  { key: "status", label: "الحالة" },
];

export function BulkEditSheet({
  open,
  onOpenChange,
  userIds,
  users,
  roles,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userIds: string[];
  users: ListUser[];
  roles: RoleRow[];
  onDone: () => void;
}) {
  const [part, setPart] = useState<Part>("screens");
  const [screens, setScreens] = useState<Record<string, BulkChoice>>({});
  const [perms, setPerms] = useState<Record<string, BulkPermChoice>>({});
  const [roleId, setRoleId] = useState("");
  const [managerId, setManagerId] = useState<string | null>(null);
  const [recContext, setRecContext] = useState<"deliver" | "assign">("deliver");
  const [recAdd, setRecAdd] = useState<string[]>([]);
  const [recRemove, setRecRemove] = useState<string[]>([]);
  const [active, setActive] = useState<"activate" | "deactivate" | "">("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, start] = useTransition();

  const n = userIds.length;
  const pickUsers: PickUser[] = users
    .filter((u) => u.isActive)
    .map((u) => ({ id: u.id, fullName: u.fullName, username: u.username, roleName: u.roleName }));

  function reset() {
    setScreens({});
    setPerms({});
    setRoleId("");
    setManagerId(null);
    setRecAdd([]);
    setRecRemove([]);
    setActive("");
  }

  function build(): BulkInput | string {
    const input: BulkInput = { userIds };
    if (part === "screens") {
      const s = Object.fromEntries(Object.entries(screens).filter(([, v]) => v !== "none")) as Record<string, "main" | "more" | "hide">;
      if (!Object.keys(s).length) return "اختر إظهار أو إخفاء لواجهة واحدة على الأقل";
      input.screens = s;
    } else if (part === "perms") {
      const p = Object.fromEntries(Object.entries(perms).filter(([, v]) => v !== "none")) as Record<string, "grant" | "revoke">;
      if (!Object.keys(p).length) return "اختر منح أو سحب لصلاحية واحدة على الأقل";
      input.perms = p;
    } else if (part === "role") {
      if (!roleId) return "اختر الدور";
      input.roleId = roleId;
    } else if (part === "manager") {
      input.managerId = managerId ?? "none";
    } else if (part === "recipients") {
      if (!recAdd.length && !recRemove.length) return "اختر أشخاصاً للإضافة أو الإزالة";
      input.recipients = { context: recContext, add: recAdd, remove: recRemove };
    } else if (part === "status") {
      if (!active) return "اختر تفعيل أو إيقاف";
      input.active = active === "activate";
    }
    return input;
  }

  function apply() {
    const input = build();
    if (typeof input === "string") {
      toast.error(input);
      return;
    }
    start(async () => {
      const res = await bulkApplyAction(input);
      if (res.ok) {
        toast.success(`تم التطبيق على ${res.data} مستخدمين ✓`);
        reset();
        setConfirmOpen(false);
        onDone();
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
        <SheetHeader className="border-b p-4">
          <SheetTitle className="text-lg">تعديل جماعي ({n} مستخدمين)</SheetTitle>
          <SheetDescription>اختر ما تريد تغييره. ما تتركه &quot;بدون تغيير&quot; يبقى كما هو عند كل شخص.</SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div role="radiogroup" aria-label="ما الذي تريد تغييره" className="grid grid-cols-3 gap-2">
            {PARTS.map((p) => (
              <button
                key={p.key}
                type="button"
                role="radio"
                aria-checked={part === p.key}
                onClick={() => setPart(p.key)}
                className={cn(
                  "h-12 rounded-md border text-sm font-medium",
                  part === p.key ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          {part === "screens" && <BulkScreenToggles value={screens} onChange={setScreens} />}
          {part === "perms" && <BulkPermissionToggles value={perms} onChange={setPerms} />}
          {part === "role" && (
            <div className="space-y-2">
              <Label className="text-base">الدور الجديد</Label>
              <Select value={roleId} onValueChange={setRoleId}>
                <SelectTrigger className="w-full">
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
              <p className="text-sm text-muted-foreground">الاستثناءات الفردية لكل شخص تبقى كما هي.</p>
            </div>
          )}
          {part === "manager" && (
            <div className="space-y-2">
              <Label className="text-base">المدير المباشر الجديد</Label>
              <UserSelect users={pickUsers} value={managerId} onChange={setManagerId} none="بدون مدير" />
            </div>
          )}
          {part === "recipients" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {(["deliver", "assign"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setRecContext(c)}
                    aria-pressed={recContext === c}
                    className={cn(
                      "h-12 rounded-md border text-sm font-medium",
                      recContext === c ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted",
                    )}
                  >
                    {c === "deliver" ? "عند التسليم" : "عند الإسناد"}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                <Label className="text-base">إضافة إلى القائمة</Label>
                <UserMultiSelect users={pickUsers} value={recAdd} onChange={setRecAdd} placeholder="اختر أشخاصاً للإضافة" />
              </div>
              <div className="space-y-2">
                <Label className="text-base">إزالة من القائمة</Label>
                <UserMultiSelect users={pickUsers} value={recRemove} onChange={setRecRemove} placeholder="اختر أشخاصاً للإزالة" />
              </div>
            </div>
          )}
          {part === "status" && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActive("activate")}
                aria-pressed={active === "activate"}
                className={cn(
                  "h-14 rounded-md border font-medium",
                  active === "activate" ? "border-success bg-success/12 text-success" : "hover:bg-muted",
                )}
              >
                تفعيل الحسابات
              </button>
              <button
                type="button"
                onClick={() => setActive("deactivate")}
                aria-pressed={active === "deactivate"}
                className={cn(
                  "h-14 rounded-md border font-medium",
                  active === "deactivate" ? "border-danger bg-danger/12 text-danger" : "hover:bg-muted",
                )}
              >
                إيقاف الحسابات
              </button>
            </div>
          )}
        </div>

        <div className="space-y-2 border-t p-4">
          <Button
            size="block"
            disabled={pending}
            onClick={() => (part === "status" && active === "deactivate" ? setConfirmOpen(true) : apply())}
          >
            {pending ? "جارٍ التطبيق…" : `تطبيق على ${n} مستخدمين`}
          </Button>
          <p className="text-center text-sm text-muted-foreground">سيُسجَّل كل تغيير في سجل التعديلات.</p>
        </div>
      </SheetContent>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`إيقاف ${n} حسابات؟`}
        description="لن يستطيعوا الدخول، وسيُسجَّل خروجهم من كل الأجهزة فوراً."
        confirmLabel="إيقاف الحسابات"
        pending={pending}
        onConfirm={apply}
      />
    </Sheet>
  );
}
