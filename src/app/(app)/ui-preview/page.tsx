import type { Metadata } from "next";
import { CardListSkeleton, EmptyState, ErrorState, PageHeader } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { TaskCard } from "@/components/common/task-card";
import { ToastDemo } from "./toast-demo";

export const metadata: Metadata = { title: "معاينة المكونات" };

// Internal page to review the design system (Phase 0 checkpoint). Removed before production (Phase 12).
export default function UiPreviewPage() {
  return (
    <div className="space-y-10">
      <PageHeader title="معاينة المكونات" description="شكل المكونات الأساسية حسب DESIGN.md." />

      <section className="space-y-3">
        <h2 className="text-lg font-bold">شارات الحالة</h2>
        <div className="flex flex-wrap gap-2">
          <StatusBadge status="done" />
          <StatusBadge status="pending" />
          <StatusBadge status="late" />
          <StatusBadge status="new" />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">بطاقات المهام</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <TaskCard href="#" status="late" time="قبل ساعتين" title="استلام مواد من أمين المستودع" details="12 صنف · سند TR-2027-00042" actionLabel="مراجعة" />
          <TaskCard href="#" status="pending" time="قبل 20 دقيقة" title="تسليم شحنة لشقة 204" details="4 أصناف · بانتظار تأكيد المهندس سامي" actionLabel="فتح" />
          <TaskCard href="#" status="new" time="الآن" title="طلب صيانة: تسريب في الحمام" details="شقة 305 · تذكرة MT-2027-00012" actionLabel="بدء" />
          <TaskCard href="#" status="done" time="أمس" title="اعتماد طلب مواد شقة 201" details="تم الاعتماد" actionLabel="عرض" />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">الأزرار والتنبيهات</h2>
        <ToastDemo />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">الحالة الفارغة</h2>
        <EmptyState />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">التحميل</h2>
        <CardListSkeleton count={1} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">الخطأ</h2>
        <ErrorState />
      </section>
    </div>
  );
}
