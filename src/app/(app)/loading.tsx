import { CardListSkeleton } from "@/components/common/states";
import { Skeleton } from "@/components/ui/skeleton";

/** Boundary around every page in the app group: navigation shows this at once while the page's data loads (Cache Components). */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="جارٍ التحميل">
      <Skeleton className="mb-6 h-8 w-48" />
      <CardListSkeleton />
    </div>
  );
}
