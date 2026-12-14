import Link from "next/link";
import { Check, MapPin, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { StatusBadge, type StatusTone } from "./status-badge";

/** V2 A1b shared patterns, taken from design-refs/: titled cards, wide final action, action tiles, KPI cards, stepper, route line. */

const tint: Record<StatusTone, string> = {
  success: "bg-success/12 text-success",
  warning: "bg-warning/15 text-warning",
  danger: "bg-danger/12 text-danger",
  info: "bg-info/12 text-info",
  neutral: "bg-muted text-muted-foreground",
};
const numberColor: Record<StatusTone, string> = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
  neutral: "text-foreground",
};

/** Icon in a soft coloured square. */
export function IconTile({ icon: Icon, tone = "neutral", className }: { icon: LucideIcon; tone?: StatusTone; className?: string }) {
  return (
    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", tint[tone], className)}>
      <Icon className="size-5" />
    </span>
  );
}

/** Card with a soft border and an icon title; optional count pill and action on the far side. */
export function SectionCard({
  title,
  icon,
  tone = "neutral",
  count,
  action,
  children,
  className,
  tint: cardTint,
  "data-testid": testId,
}: {
  title: React.ReactNode;
  icon?: LucideIcon;
  tone?: StatusTone;
  count?: number;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  tint?: StatusTone;
  "data-testid"?: string;
}) {
  const Icon = icon;
  return (
    <section
      data-testid={testId}
      className={cn(
        "rounded-xl border bg-card shadow-card",
        cardTint === "danger" && "border-danger/40 bg-danger/5",
        cardTint === "warning" && "border-warning/50 bg-warning/8",
        cardTint === "success" && "border-success/40 bg-success/5",
        className,
      )}
    >
      <header className="flex items-center gap-2 px-4 pt-4">
        {Icon && <Icon className={cn("size-5 shrink-0", tone === "neutral" ? "text-primary" : numberColor[tone])} />}
        <h2 className="flex-1 truncate text-lg font-bold">{title}</h2>
        {count != null && <StatusBadge tone={tone}>{count}</StatusBadge>}
        {action}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

/** One wide final action button and the grey line under it ("سيتم إرسال إشعار فوري للسائق فلان"). */
export function FlowFooter({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mt-4 space-y-2">
      <div className="[&>*]:w-full [&_button]:w-full">{children}</div>
      {hint && <p className="text-center text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

const tileColor = {
  blue: "bg-info text-white",
  green: "bg-success text-white",
  red: "bg-danger text-white",
  orange: "bg-[#e8851a] text-white",
  navy: "bg-primary text-primary-foreground",
} as const;

/** Big coloured action tile (warehouse keeper's 4 tiles). */
export function ActionTile({ href, icon: Icon, label, color }: { href: string; icon: LucideIcon; label: string; color: keyof typeof tileColor }) {
  return (
    <Link
      href={href}
      className={cn("flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-xl p-3 text-center text-[15px] font-bold leading-snug shadow-card transition-opacity hover:opacity-90 md:min-h-[120px] md:text-base", tileColor[color])}
    >
      <Icon className="size-8" />
      {label}
    </Link>
  );
}

/** KPI card: label, big number in its status colour, icon in a soft square. */
export function KpiCard({ label, value, icon, tone = "neutral", href, suffix }: { label: string; value: React.ReactNode; icon: LucideIcon; tone?: StatusTone; href?: string; suffix?: string }) {
  const body = (
    <div className="flex h-full flex-col justify-between gap-3 rounded-xl border bg-card p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[15px] leading-snug text-muted-foreground">{label}</p>
        <IconTile icon={icon} tone={tone === "neutral" ? "info" : tone} />
      </div>
      <p className={cn("text-3xl font-bold tabular-nums", numberColor[tone])}>
        {value}
        {suffix && <span className="ms-1 text-lg">{suffix}</span>}
      </p>
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full transition-colors hover:[&>div]:border-primary/40">
      {body}
    </Link>
  ) : (
    body
  );
}

export type Step = { title: string; done?: boolean; time?: string | null; children?: React.ReactNode };

/** Vertical numbered stepper (technician): a done step turns green with its time. */
export function Stepper({ steps }: { steps: Step[] }) {
  return (
    <ol className="relative">
      {steps.map((s, i) => (
        <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden className="absolute start-[15px] top-9 bottom-0 w-0.5 bg-border" />}
          <span
            className={cn(
              "z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white",
              s.done ? "bg-success" : "bg-primary/80",
            )}
          >
            {s.done ? <Check className="size-5" /> : i + 1}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="flex flex-wrap items-baseline gap-x-2 text-[17px] font-bold">
              {s.title}
              {s.done && s.time && <span className="text-sm font-normal text-success">{s.time}</span>}
            </h3>
            {s.children && <div className="mt-2">{s.children}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** from → to with two pins and a dotted line (driver's transfer card). */
export function RouteLine({ from, to }: { from: string; to: string }) {
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center py-1">
        <MapPin className="size-5 text-info" />
        <span aria-hidden className="my-1 w-0 flex-1 border-s-2 border-dotted border-muted-foreground/40" />
        <MapPin className="size-5 text-[#e8851a]" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
        <p className="text-[17px] font-bold leading-snug">{from}</p>
        <p className="text-[17px] font-bold leading-snug">{to}</p>
      </div>
    </div>
  );
}
