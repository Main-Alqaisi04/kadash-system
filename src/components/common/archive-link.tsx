import Link from "next/link";
import { Archive } from "lucide-react";

/** «المؤرشف» filter of a list page: archived rows are hidden from the screens and the dashboard counters but kept (restore from تنظيف البيانات). */
export function ArchiveLink({ base, on }: { base: string; on: boolean }) {
  return (
    <p className="mb-2">
      <Link href={on ? base : `${base}?archived=1`} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <Archive className="size-4" aria-hidden />
        {on ? "الرجوع إلى القائمة الحالية" : "المؤرشف"}
      </Link>
    </p>
  );
}
