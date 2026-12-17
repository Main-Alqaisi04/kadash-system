"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ShieldCheck, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { RolePermissionToggles } from "@/components/admin/permission-toggles";
import { RoleScreenToggles } from "@/components/admin/screen-toggles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { RoleRow } from "@/lib/data/admin";
import { KIND_LABEL, type Kind, type Placement } from "@/lib/permissions";
import { useAction } from "@/lib/use-action";
import { deleteRoleAction, saveRoleAction } from "../actions";

export function RoleEditor({
  role,
  screens,
  perms,
  memberCount,
}: {
  role: RoleRow;
  screens: Record<string, Placement>;
  perms: string[];
  memberCount: number;
}) {
  const [name, setName] = useState(role.name_ar);
  const [kind, setKind] = useState<Kind>(role.kind);
  const [navMode, setNavMode] = useState<"bottom" | "side" | "none">(role.nav_mode ?? "bottom");
  const [screenMap, setScreenMap] = useState<Record<string, Placement>>(() => screens);
  const [permSet, setPermSet] = useState(() => new Set(perms));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, run] = useAction();
  const router = useRouter();

  return (
    <div className="space-y-5">
      <Link href="/roles" className="inline-flex h-10 items-center gap-1 text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4 rotate-180" />
        الأدوار
      </Link>

      <div className="flex flex-wrap items-end gap-4 rounded-lg border bg-card p-4 shadow-card">
        <div className="min-w-56 flex-1 space-y-2">
          <Label htmlFor="role-name" className="text-base">
            اسم الدور
          </Label>
          <Input id="role-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="w-full space-y-2 sm:w-56">
          <Label className="text-base">النوع</Label>
          {role.is_system ? (
            <div className="flex h-12 items-center rounded-md border bg-muted/40 px-3 md:h-10">
              {KIND_LABEL[role.kind]} <span className="ms-2 text-sm text-muted-foreground">(دور أساسي)</span>
            </div>
          ) : (
            <Select value={kind} onValueChange={(v) => setKind(v as Kind)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="employee">موظف</SelectItem>
                <SelectItem value="manager">مدير</SelectItem>
                <SelectItem value="admin">أدمن</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium" htmlFor="nav-mode">التنقل لهذا الدور</label>
          <Select value={navMode} onValueChange={(v) => setNavMode(v as "bottom" | "side" | "none")}>
            <SelectTrigger id="nav-mode" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="bottom">شريط سفلي (٤ أزرار + المزيد)</SelectItem>
              <SelectItem value="side">قائمة جانبية ☰</SelectItem>
              <SelectItem value="none">بدون شريط (كل شيء من شاشتي)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {!role.is_system && (
          <Button variant="destructive" onClick={() => setConfirmDelete(true)} disabled={pending}>
            <Trash2 className="size-4" />
            حذف الدور
          </Button>
        )}
      </div>

      <Tabs defaultValue="screens" className="gap-4">
        <TabsList>
          <TabsTrigger value="screens" className="px-4">
            الواجهات
          </TabsTrigger>
          <TabsTrigger value="perms" className="px-4">
            الصلاحيات
          </TabsTrigger>
        </TabsList>
        <TabsContent value="screens">
          <RoleScreenToggles kind={kind} value={screenMap} onChange={setScreenMap} />
        </TabsContent>
        <TabsContent value="perms">
          {kind === "admin" ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border bg-card px-6 py-12 text-center">
              <ShieldCheck className="size-10 text-success" />
              <p className="text-lg font-bold">الأدمن يملك كل الصلاحيات</p>
              <p className="text-muted-foreground">صلاحيات هذا الدور مقفلة على الكل.</p>
            </div>
          ) : (
            <RolePermissionToggles value={permSet} onChange={setPermSet} />
          )}
        </TabsContent>
      </Tabs>

      <div className="sticky bottom-20 z-10 space-y-1 rounded-lg border bg-card/95 p-3 shadow-card backdrop-blur md:bottom-4">
        <Button
          disabled={pending}
          className="max-md:w-full"
          onClick={() =>
            run(
              () => saveRoleAction(role.id, { name, kind, navMode, screens: screenMap, perms: [...permSet] }),
              `تم حفظ دور ${name.trim()} ✓`,
            )
          }
        >
          {pending ? "جارٍ الحفظ…" : "حفظ"}
        </Button>
        <p className="text-sm text-muted-foreground">
          سيُطبَّق على {memberCount} مستخدمين في هذا الدور. من لديه استثناء فردي يحتفظ به.
        </p>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`حذف دور ${role.name_ar}؟`}
        description={memberCount ? `فيه ${memberCount} مستخدمين، انقلهم لدور آخر أولاً.` : "لا يمكن التراجع عن الحذف من هنا."}
        confirmLabel="حذف الدور"
        pending={pending}
        onConfirm={() =>
          run(() => deleteRoleAction(role.id), `تم حذف دور ${role.name_ar} ✓`, () => {
            setConfirmDelete(false);
            router.push("/roles");
          })
        }
      />
    </div>
  );
}
