import { Skeleton } from "@/components/ui/skeleton";
import { CardListSkeleton } from "@/components/common/states";

/** Shown while the signed-in user loads: same frame as the shell, gray blocks only. */
export function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh" aria-busy="true" aria-label="جارٍ التحميل">
      <aside className="hidden h-dvh w-[260px] shrink-0 flex-col gap-2 border-e bg-sidebar p-3 md:flex collapsed:w-[76px]">
        <Skeleton className="mb-4 h-10 w-full" />
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-11 w-full" />
        ))}
      </aside>
      <div className="flex-1">
        <div className="h-14 border-b bg-card md:h-16" />
        <div className="mx-auto max-w-[1280px] px-4 pt-4 md:px-8 md:pt-6">
          <Skeleton className="mb-6 h-8 w-48" />
          <CardListSkeleton />
        </div>
      </div>
    </div>
  );
}
