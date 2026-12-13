import { cn } from "@/lib/utils";

/**
 * Fixed status colors system-wide (CLAUDE.md / DESIGN.md):
 * green = done/normal, yellow = pending/warning, red = late/over/fault, blue = new.
 * Always color + word (never color alone).
 */
export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

export const STATUS_PRESETS = {
  done: { tone: "success", label: "مكتمل" },
  pending: { tone: "warning", label: "معلق" },
  late: { tone: "danger", label: "متأخر" },
  new: { tone: "info", label: "جديد" },
} as const satisfies Record<string, { tone: StatusTone; label: string }>;

const toneClass: Record<StatusTone, string> = {
  success: "bg-success/12 text-success",
  warning: "bg-warning/14 text-[color-mix(in_oklch,var(--warning),black_25%)] dark:text-warning",
  danger: "bg-danger/12 text-danger",
  info: "bg-info/12 text-info",
  neutral: "bg-muted text-muted-foreground",
};

const dotClass: Record<StatusTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
  neutral: "bg-muted-foreground",
};

type Props = {
  tone?: StatusTone;
  status?: keyof typeof STATUS_PRESETS;
  children?: React.ReactNode;
  className?: string;
};

export function StatusBadge({ tone, status, children, className }: Props) {
  const preset = status ? STATUS_PRESETS[status] : undefined;
  const t: StatusTone = tone ?? preset?.tone ?? "neutral";
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium whitespace-nowrap",
        toneClass[t],
        className,
      )}
    >
      <span aria-hidden className={cn("size-2 rounded-full", dotClass[t])} />
      {children ?? preset?.label}
    </span>
  );
}

export const stripeClass: Record<StatusTone, string> = {
  success: "border-s-success",
  warning: "border-s-warning",
  danger: "border-s-danger",
  info: "border-s-info",
  neutral: "border-s-border",
};
