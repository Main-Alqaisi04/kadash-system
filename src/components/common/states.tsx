import { CircleCheckBig, TriangleAlert, type LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageTitle } from "./page-title";
import { cn } from "@/lib/utils";

/** Empty state: icon + one clear sentence (DESIGN.md §4). */
export function EmptyState({
  icon: Icon = CircleCheckBig,
  title = "لا يوجد شيء بانتظارك الآن ✓",
  description,
  children,
  className,
}: {
  icon?: LucideIcon;
  title?: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card px-6 py-12 text-center",
        className,
      )}
    >
      <span className="flex size-14 items-center justify-center rounded-full bg-success/12 text-success">
        <Icon className="size-7" />
      </span>
      <p className="text-lg font-bold">{title}</p>
      {description && <p className="max-w-sm text-muted-foreground">{description}</p>}
      {children}
    </div>
  );
}

/** Error state: says what happened and what to do. */
export function ErrorState({
  title = "حدث خطأ أثناء تحميل الصفحة",
  description = "تأكد من اتصالك بالإنترنت ثم أعد المحاولة.",
  children,
}: {
  title?: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 rounded-lg border border-danger/40 bg-danger/10 px-6 py-12 text-center"
    >
      <TriangleAlert className="size-8 text-danger" />
      <p className="text-lg font-bold text-danger">{title}</p>
      <p className="max-w-sm">{description}</p>
      {children}
    </div>
  );
}

/** Loading: gray skeletons shaped like the content, never spinners. */
export function CardListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="جارٍ التحميل">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-lg border border-s-4 bg-card p-4">
          <div className="flex justify-between">
            <Skeleton className="h-7 w-20 rounded-full" />
            <Skeleton className="h-5 w-16" />
          </div>
          <Skeleton className="mt-3 h-6 w-3/4" />
          <Skeleton className="mt-2 h-4 w-1/2" />
          <Skeleton className="mt-4 h-12 w-full md:w-32" />
        </div>
      ))}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold max-md:sr-only"><PageTitle text={title} /></h1>
        {description && <p className="mt-1 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
