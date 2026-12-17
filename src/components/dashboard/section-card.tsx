import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import type { DashboardCard, Tone } from "@/lib/dashboard/cards";
import { formatNumber, formatRelative } from "@/lib/format";
import type { CardData } from "@/lib/data/dashboard";
import { cn } from "@/lib/utils";

const TONE_TEXT: Record<Tone, string> = {
  info: "text-info",
  warning: "text-[color-mix(in_oklch,var(--warning),black_20%)] dark:text-warning",
  danger: "text-danger",
  success: "text-success",
  neutral: "text-foreground",
};
const TONE_DOT: Record<Tone, string> = {
  info: "bg-info",
  warning: "bg-warning",
  danger: "bg-danger",
  success: "bg-success",
  neutral: "bg-muted-foreground",
};

function Shell({
  card,
  href,
  children,
}: {
  card: DashboardCard;
  href?: string;
  children: React.ReactNode;
}) {
  const Icon = card.icon;
  return (
    <section aria-labelledby={`card-${card.key}`} className="flex flex-col rounded-lg border bg-card shadow-card">
      <header className="flex min-h-11 items-center gap-2 border-b px-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <Icon className="size-4" />
        </span>
        <h2 id={`card-${card.key}`} className="flex-1 text-base font-bold">
          {card.title}
        </h2>
        {href && (
          <Link
            href={href}
            className="flex h-10 items-center gap-1 rounded-md px-2 text-sm font-medium text-primary hover:bg-primary-soft"
          >
            عرض الكل
            <ArrowLeft className="size-4" />
          </Link>
        )}
      </header>
      <div className="flex flex-1 flex-col gap-3 p-3">{children}</div>
    </section>
  );
}

function Metrics({ metrics, muted, fallbackHref }: { metrics: { label: string; value?: number | string; tone?: Tone; href?: string }[]; muted?: boolean; fallbackHref?: string }) {
  return (
    <dl className={cn("grid gap-2", metrics.length === 4 ? "grid-cols-2" : "grid-cols-3")}>
      {metrics.map((m) => {
        const tone = m.tone ?? "neutral";
        const to = !muted ? (m.href ?? fallbackHref) : undefined;
        const box = "rounded-md bg-muted/50 px-2.5 py-1.5";
        const Box = ({ children }: { children: React.ReactNode }) => (to ? <Link href={to} className={cn(box, "block hover:bg-muted")}>{children}</Link> : <div className={box}>{children}</div>);
        return (
          <Box key={m.label}>
            <dd
              className={cn(
                "text-xl leading-tight font-bold tabular-nums",
                muted ? "text-muted-foreground/50" : TONE_TEXT[tone],
              )}
            >
              {muted ? "—" : typeof m.value === "number" ? formatNumber(m.value) : m.value}
            </dd>
            <dt className="flex items-start gap-1.5 text-[13px] leading-snug text-muted-foreground">
              {!muted && m.tone && <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", TONE_DOT[tone])} />}
              <span className="line-clamp-2">{m.label}</span>
            </dt>
          </Box>
        );
      })}
    </dl>
  );
}

function RowLink({ href, className, children }: { href?: string; className?: string; children: React.ReactNode }) {
  return href ? <Link href={href} className={cn(className, "hover:bg-muted/40")}>{children}</Link> : <div className={className}>{children}</div>;
}

/** A filled card: key numbers + the latest items as readable lines. */
export function SectionCard({ card, data, href }: { card: DashboardCard; data: CardData; href?: string }) {
  return (
    <Shell card={card} href={href}>
      <Metrics metrics={data.metrics} fallbackHref={href} />
      {data.items.length === 0 ? (
        <p className="py-2 text-center text-muted-foreground">لا يوجد شيء الآن</p>
      ) : (
        <ul className="divide-y">
          {data.items.map((it) => (
            <li key={it.id}>
              <RowLink href={it.href ?? href} className="flex items-start gap-2 py-1.5">
                {it.tone && <span aria-hidden className={cn("mt-2 size-2 shrink-0 rounded-full", TONE_DOT[it.tone])} />}
                <p className="line-clamp-2 flex-1 text-[15px]">{it.text}</p>
                {it.at && <time className="shrink-0 pt-0.5 text-xs text-muted-foreground">{formatRelative(it.at)}</time>}
              </RowLink>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}

/** A card whose phase is not built yet: same header, greyed numbers, "قريباً · المرحلة N". */
export function ComingSoonCard({ card }: { card: DashboardCard }) {
  return (
    <Shell card={card}>
      <Metrics metrics={card.metrics} muted />
      <p className="flex items-center justify-center gap-2 rounded-md border border-dashed py-3 text-muted-foreground">
        <Clock className="size-4" />
        قريباً · المرحلة {card.phase}
      </p>
    </Shell>
  );
}

export function SectionCardSkeleton({ card }: { card: DashboardCard }) {
  return (
    <Shell card={card}>
      <div className="grid grid-cols-3 gap-2">
        {card.metrics.slice(0, 3).map((m) => (
          <Skeleton key={m.label} className="h-16" />
        ))}
      </div>
      <Skeleton className="h-5 w-4/5" />
      <Skeleton className="h-5 w-3/5" />
    </Shell>
  );
}
