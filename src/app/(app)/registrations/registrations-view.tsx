"use client";

import { useState } from "react";
import { Check, Trash2, UserPlus, X } from "lucide-react";
import { ChipMulti } from "@/components/admin/chip-multi";
import { UserMultiSelect, type PickUser } from "@/components/admin/user-picker";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { DepartmentRow, Registration, RoleRow } from "@/lib/data/admin";
import { formatRelative } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { approveRegistrationAction, deleteRegistrationAction, rejectRegistrationAction } from "./actions";

type Named = { id: string; name: string };

export function RegistrationsView({
  requests, roles, departments, managers, projects, warehouses,
}: { requests: Registration[]; roles: RoleRow[]; departments: DepartmentRow[]; managers: PickUser[]; projects: Named[]; warehouses: Named[] }) {
  const [approving, setApproving] = useState<Registration | null>(null);
  const [rejecting, setRejecting] = useState<Registration | null>(null);
  const [deleting, setDeleting] = useState<Registration | null>(null);
  const [pending, run] = useAction();

  if (!requests.length) return <EmptyState icon={UserPlus} title="لا توجد طلبات تسجيل" description="عندما يسجّل موظف جديد من صفحة الدخول يظهر طلبه هنا." />;
  return (
    <>
      <ul className="space-y-3">
        {requests.map((r) => (
          <li key={r.id} className="space-y-3 rounded-lg border bg-card p-4 shadow-card" data-registration={r.username}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-lg font-bold">{r.fullName}</p>
                <p className="truncate text-sm text-muted-foreground">
                  اسم المستخدم: <span dir="auto">{r.username}</span>
                  {r.phone ? <> · <span dir="ltr">{r.phone}</span></> : null}
                </p>
                <p className="text-sm text-muted-foreground">{formatRelative(r.createdAt)}</p>
              </div>
              <StatusBadge tone={r.status === "pending" ? "warning" : "danger"}>{r.status === "pending" ? "بانتظار الموافقة" : "مرفوض"}</StatusBadge>
            </div>
            {r.status === "rejected" && r.rejectReason && <p className="text-sm text-muted-foreground">سبب الرفض: {r.rejectReason}</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="success" onClick={() => setApproving(r)}>
                <Check className="size-5" />
                {r.status === "pending" ? "موافقة" : "موافقة بعد الرفض"}
              </Button>
              {r.status === "pending" ? (
                <Button variant="danger" onClick={() => setRejecting(r)}>
                  <X className="size-5" />
                  رفض
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setDeleting(r)}>
                  <Trash2 className="size-5" />
                  حذف الطلب
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <ApproveSheet
        key={approving?.id ?? "none"}
        request={approving}
        roles={roles} departments={departments} managers={managers} projects={projects} warehouses={warehouses}
        pending={pending}
        onClose={() => setApproving(null)}
        onApprove={(input) => approving && run(() => approveRegistrationAction(approving.id, input), `تمت الموافقة على ${approving.fullName} ✓`, () => setApproving(null))}
      />
      <RejectSheet
        key={`r-${rejecting?.id ?? "none"}`}
        request={rejecting}
        pending={pending}
        onClose={() => setRejecting(null)}
        onReject={(reason) => rejecting && run(() => rejectRegistrationAction(rejecting.id, reason), `تم رفض طلب ${rejecting.fullName}`, () => setRejecting(null))}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`حذف طلب ${deleting?.fullName ?? ""}؟`}
        description="يُحذف الطلب وحساب الدخول المرتبط به نهائياً."
        confirmLabel="حذف الطلب"
        pending={pending}
        onConfirm={() => deleting && run(() => deleteRegistrationAction(deleting.id), "تم حذف الطلب ✓", () => setDeleting(null))}
      />
    </>
  );
}

function ApproveSheet({
  request, roles, departments, managers, projects, warehouses, pending, onClose, onApprove,
}: {
  request: Registration | null; roles: RoleRow[]; departments: DepartmentRow[]; managers: PickUser[]; projects: Named[]; warehouses: Named[];
  pending: boolean; onClose: () => void;
  onApprove: (i: { roleIds: string[]; managerIds: string[]; departmentIds: string[]; projectIds: string[]; warehouseIds: string[] }) => void;
}) {
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [managerIds, setManagerIds] = useState<string[]>([]);
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [warehouseIds, setWarehouseIds] = useState<string[]>([]);
  return (
    <FormSheet
      open={!!request}
      onOpenChange={(o) => !o && onClose()}
      title={request ? `موافقة على ${request.fullName}` : "موافقة"}
      description="اختر كل شيء هنا مرة واحدة. يمكنك تعديله لاحقاً من ملف المستخدم."
      onSubmit={() => onApprove({ roleIds, managerIds, departmentIds, projectIds, warehouseIds })}
      pending={pending}
      submitLabel="موافقة وفتح الحساب"
    >
      <Field label="الأدوار" required hint="يمكن اختيار أكثر من دور.">
        <ChipMulti label="الأدوار" options={roles.map((r) => ({ id: r.id, label: r.name_ar }))} value={roleIds} onChange={setRoleIds} />
      </Field>
      <Field label="المدراء المباشرون">
        <UserMultiSelect users={managers} value={managerIds} onChange={setManagerIds} placeholder="اختر مديراً أو أكثر" />
      </Field>
      {departments.length > 0 && (
        <Field label="الأقسام">
          <ChipMulti label="الأقسام" options={departments.map((d) => ({ id: d.id, label: d.name }))} value={departmentIds} onChange={setDepartmentIds} />
        </Field>
      )}
      {projects.length > 0 && (
        <Field label="المشاريع المرتبطة">
          <ChipMulti label="المشاريع" options={projects.map((p) => ({ id: p.id, label: p.name }))} value={projectIds} onChange={setProjectIds} />
        </Field>
      )}
      {warehouses.length > 0 && (
        <Field label="أمين مستودع على" hint="اتركه فارغاً إن لم يكن أميناً.">
          <ChipMulti label="المستودعات" options={warehouses.map((w) => ({ id: w.id, label: w.name }))} value={warehouseIds} onChange={setWarehouseIds} />
        </Field>
      )}
    </FormSheet>
  );
}

function RejectSheet({ request, pending, onClose, onReject }: { request: Registration | null; pending: boolean; onClose: () => void; onReject: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <FormSheet
      open={!!request}
      onOpenChange={(o) => !o && onClose()}
      title={request ? `رفض طلب ${request.fullName}` : "رفض"}
      onSubmit={() => onReject(reason)}
      pending={pending}
      submitLabel="رفض الطلب"
      submitVariant="danger"
    >
      <Field label="السبب (اختياري)">
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
      </Field>
    </FormSheet>
  );
}
