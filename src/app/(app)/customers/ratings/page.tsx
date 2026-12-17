import { ExportMenu } from "@/components/common/export-menu";
import type { Metadata } from "next";
import Link from "next/link";
import { ArchiveLink } from "@/components/common/archive-link";
import { PageHeader } from "@/components/common/states";
import { FeedbackBoard } from "@/components/customers/feedback-board";
import { buttonVariants } from "@/components/ui/button";
import { requireScreen } from "@/lib/auth";
import { listFeedback } from "@/lib/data/customers";
import { listProjects } from "@/lib/data/projects";
import { getRequestTargets } from "@/lib/data/waste";

export const metadata: Metadata = { title: "تقييمات الشقق" };

export default async function Page({ searchParams }: PageProps<"/customers/ratings">) {
  const user = await requireScreen("customers.ratings");
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const [rows, projects, targets] = await Promise.all([
    listFeedback("apartment", { project: one("project"), satisfied: one("satisfied"), apartment: one("apartment"), from: one("from"), to: one("to"), unread: one("unread"), id: one("id"), archived: one("archived") === "1" }),
    listProjects(),
    getRequestTargets(),
  ]);
  const canEdit = user.isAdmin || user.permissions.has("customers.edit");
  return (
    <>
      <PageHeader title="تقييمات الشقق" description="تقييمات الزبائن القادمة من البوابة." actions={<ExportMenu section="ratings" />} />
      <ArchiveLink base="/customers/ratings" on={one("archived") === "1"} />
      <form className="my-3 flex flex-wrap items-end gap-2" action="/customers/ratings">
        <select name="project" defaultValue={one("project")} aria-label="المشروع" className="h-12 rounded-md border bg-transparent px-3 md:h-10">
          <option value="">كل المشاريع</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input name="apartment" defaultValue={one("apartment")} placeholder="رقم الشقة" aria-label="رقم الشقة" className="h-12 w-32 rounded-md border bg-transparent px-3 md:h-10" />
        <select name="satisfied" defaultValue={one("satisfied")} aria-label="الرضا" className="h-12 rounded-md border bg-transparent px-3 md:h-10">
          <option value="">راضٍ وغير راضٍ</option>
          <option value="yes">راضٍ</option>
          <option value="no">غير راضٍ</option>
        </select>
        <input type="date" name="from" defaultValue={one("from")} aria-label="من تاريخ" className="h-12 rounded-md border bg-transparent px-3 md:h-10" dir="ltr" />
        <input type="date" name="to" defaultValue={one("to")} aria-label="إلى تاريخ" className="h-12 rounded-md border bg-transparent px-3 md:h-10" dir="ltr" />
        <button type="submit" className={buttonVariants({ variant: "default" })}>
          تصفية
        </button>
        <Link href="/customers/ratings" className={buttonVariants({ variant: "ghost" })}>
          مسح
        </Link>
      </form>
      <FeedbackBoard rows={rows} apartments={targets.filter((t) => t.scope === "apartment").map((t) => ({ id: t.id, label: t.label }))} canEdit={canEdit} kind="apartment" />
    </>
  );
}
