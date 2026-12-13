import { CardListSkeleton } from "@/components/common/states";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div>
      <Skeleton className="mb-6 hidden h-8 w-48 md:block" />
      <CardListSkeleton />
    </div>
  );
}
