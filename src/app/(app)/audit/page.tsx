import type { Metadata } from "next";
import { PageHeader } from "@/components/common/states";
import { requireAdmin } from "@/lib/auth";
import { describe, diffOf, TABLE_LABELS } from "@/lib/audit-format";
import { getAudit, getNames, latestSeqByRecord, listUsers } from "@/lib/data/admin";
import { AuditList, type AuditItem } from "./audit-list";

export const metadata: Metadata = { title: "سجل التعديلات" };

const REVERTIBLE_TABLES = new Set([
  "roles", "departments", "users", "reporting_lines", "role_screens", "user_screens",
  "role_permissions", "user_permission_overrides", "allowed_recipients", "settings",
]);
const REVERTIBLE_ACTIONS = new Set(["insert", "update", "delete", "revert", "lock", "unlock"]);

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  await requireAdmin();
  const sp = await searchParams;
  const filters = {
    actor: str(sp.actor),
    action: str(sp.action),
    table: str(sp.table),
    from: str(sp.from),
    to: str(sp.to),
    hideSystem: sp.system !== "1",
  };
  const users = await listUsers();
  const [rows, names] = await Promise.all([getAudit(filters), getNames(users)]);
  const latest = await latestSeqByRecord(rows);

  const items: AuditItem[] = rows.map((r) => {
    let blocked: string | null = null;
    if (r.reverted_at) blocked = "تم التراجع عن هذا التعديل من قبل.";
    else if (!REVERTIBLE_ACTIONS.has(r.action) || !REVERTIBLE_TABLES.has(r.table_name))
      blocked = "لا يمكن التراجع عن هذا النوع من العمليات.";
    else if (r.table_name === "users" && (!r.before || !r.after))
      blocked = "لا يمكن التراجع عن إنشاء أو حذف حساب. أوقف الحساب بدلاً من ذلك.";
    else if ((latest.get(`${r.table_name}:${r.record_id}`) ?? 0) > r.seq)
      blocked = "تم تعديل هذا السجل بعد ذلك. تراجع عن التعديل الأحدث أولاً.";
    return {
      id: r.id,
      at: r.created_at,
      action: r.action,
      table: r.table_name,
      tableLabel: TABLE_LABELS[r.table_name] ?? r.table_name,
      actor: r.actor_id ? names.users[r.actor_id] ?? "مستخدم" : "النظام",
      text: describe(r, names),
      reason: r.reason,
      reverted: !!r.reverted_at,
      changes: diffOf(r, names),
      blocked,
    };
  });

  return (
    <>
      <PageHeader title="سجل التعديلات" description="كل إنشاء وتعديل وحذف: من، ماذا، القيمة قبل وبعد، والوقت." />
      <AuditList
        items={items}
        filters={{ ...filters, system: !filters.hideSystem }}
        users={users.map((u) => ({ id: u.id, name: u.fullName }))}
      />
    </>
  );
}
