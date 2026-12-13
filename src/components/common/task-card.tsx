import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { StatusBadge, stripeClass, STATUS_PRESETS } from "./status-badge";

type Props = {
  href: string;
  status: keyof typeof STATUS_PRESETS;
  statusLabel?: string;
  /** relative time, e.g. "قبل ساعتين" */
  time: string;
  title: string;
  details?: string;
  actionLabel: string;
};

/**
 * The most important component (DESIGN.md §4): 4px status stripe on the right,
 * badge + time, 18px title, 14px details, one action. The whole card opens the task.
 */
export function TaskCard({ href, status, statusLabel, time, title, details, actionLabel }: Props) {
  const tone = STATUS_PRESETS[status].tone;
  return (
    <Link
      href={href}
      className={cn(
        "block rounded-lg border border-s-4 bg-card p-4 shadow-card transition-colors hover:border-primary/30",
        stripeClass[tone],
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <StatusBadge status={status}>{statusLabel}</StatusBadge>
        <span className="text-sm text-muted-foreground">{time}</span>
      </div>
      <h3 className="mt-3 text-lg font-bold">{title}</h3>
      {details && <p className="mt-1 text-sm text-muted-foreground">{details}</p>}
      <span className={cn(buttonVariants({ variant: "default" }), "mt-4 w-full md:w-auto")}>
        {actionLabel}
      </span>
    </Link>
  );
}
