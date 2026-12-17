import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, ClipboardList, Hammer, PackageCheck, PackagePlus, Star, Truck, Undo2, Warehouse, type LucideIcon } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** R1B 5: شاشتي by kind of employee. A block shows only when it has something (no empty sections). */
export type HomeKind = "warehouse" | "driver" | "worker";

type Tile = { key: string; label: string; href: string; icon: LucideIcon; tone: string; count?: number };

function Tiles({ tiles, label }: { tiles: Tile[]; label: string }) {
  if (!tiles.length) return null;
  return (
    <nav aria-label={label} className={cn("grid gap-2", tiles.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
      {tiles.map((a) => (
        <Link key={a.key} href={a.href} className={cn("relative flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-center text-lg font-bold shadow-card", a.tone)}>
          <a.icon className="size-8" aria-hidden />
          {a.label}
          {a.count ? <span className="absolute end-2 top-2 grid min-w-7 place-items-center rounded-full bg-white px-1.5 text-sm font-bold text-danger">{formatNumber(a.count)}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

const P = "bg-primary text-primary-foreground";
const G = "bg-success text-white";
const B = "bg-info text-white";

/** Warehouse staff: the warehouse actions directly (deliver, receive from supplier / employee / warehouse, return), requests and shipments waiting. */
export function WarehouseTiles({ access, isAdmin, pendingReceive, newRequests }: { access: Set<string>; isAdmin: boolean; pendingReceive: number; newRequests: number }) {
  const has = (k: string) => isAdmin || access.has(k);
  const tiles: Tile[] = [
    ...(pendingReceive > 0 ? [{ key: "rcv", label: "شحنات تنتظر تأكيدي", href: "#handover", icon: ArrowDownToLine, tone: G, count: pendingReceive }] : []),
    ...(has("warehouse.issue") ? [{ key: "issue", label: "تسليم بضاعة", href: "/warehouse/issue", icon: Truck, tone: P }] : []),
    ...(has("warehouse.receive")
      ? [
          { key: "in-s", label: "استلام من مورّد", href: "/warehouse/receive", icon: PackageCheck, tone: G },
          { key: "in-p", label: "استلام من موظف", href: "/warehouse/receive?from=person", icon: Undo2, tone: G },
          { key: "in-w", label: "استلام من مستودع", href: "/warehouse/receive?from=warehouse", icon: Warehouse, tone: G },
        ]
      : []),
    ...(has("warehouse.returns") ? [{ key: "ret", label: "استلام إرجاع", href: "/warehouse/returns", icon: Undo2, tone: B }] : []),
    ...(has("projects.requests") && newRequests > 0 ? [{ key: "req", label: "طلبات مواد بانتظارك", href: "/requests?tab=all&status=approved", icon: ClipboardList, tone: B, count: newRequests }] : []),
  ];
  return <Tiles tiles={tiles} label="إجراءات المستودع" />;
}

/** Driver: his own custody only (everything opens /custody, which lists his holders). */
export function DriverTiles({ access, isAdmin, pendingReceive, inTransit }: { access: Set<string>; isAdmin: boolean; pendingReceive: number; inTransit: number }) {
  const has = (k: string) => isAdmin || access.has(k);
  const tiles: Tile[] = [
    ...(pendingReceive > 0 ? [{ key: "rcv", label: "استلمت", href: "#handover", icon: ArrowDownToLine, tone: G, count: pendingReceive }] : []),
    ...(has("custody.mine") ? [{ key: "give", label: "سلّمت لفلان", href: "/custody", icon: ArrowUpFromLine, tone: P }, { key: "ret", label: "إرجاع", href: "/custody", icon: Undo2, tone: P }] : []),
    ...(has("projects.requests") ? [{ key: "req", label: "طلب مواد", href: "/requests", icon: PackagePlus, tone: B }] : []),
    ...(inTransit > 0 ? [{ key: "tr", label: "بالطريق", href: "/custody", icon: Truck, tone: B, count: inTransit }] : []),
  ];
  return <Tiles tiles={tiles} label="إجراءاتي" />;
}

/** Everyone else: a personal dashboard — my evaluation, receive when custody is coming, deliver/return only if I hold custody. */
export function WorkerTiles({ access, isAdmin, pendingReceive, holdsCustody, evalWaiting, evalLatest }: { access: Set<string>; isAdmin: boolean; pendingReceive: number; holdsCustody: boolean; evalWaiting: number; evalLatest: { name: string; score: number | null } | null }) {
  const has = (k: string) => isAdmin || access.has(k);
  const tiles: Tile[] = [
    ...(pendingReceive > 0 ? [{ key: "rcv", label: "استلمت", href: "#handover", icon: ArrowDownToLine, tone: G, count: pendingReceive }] : []),
    ...(evalWaiting > 0 && has("evaluations.mine") ? [{ key: "eval", label: "تقييمي بانتظارك", href: "/evaluations", icon: Star, tone: B, count: evalWaiting }] : []),
    ...(holdsCustody && has("custody.mine") ? [{ key: "give", label: "سلّمت", href: "/custody", icon: ArrowUpFromLine, tone: P }, { key: "ret", label: "إرجاع", href: "/custody", icon: Undo2, tone: P }] : []),
    ...(has("maintenance.jobs") ? [{ key: "job", label: "مهام الصيانة", href: "/maintenance/jobs", icon: Hammer, tone: B }] : []),
    ...(has("projects.requests") ? [{ key: "req", label: "طلب مواد", href: "/requests", icon: PackagePlus, tone: B }] : []),
  ].slice(0, 4);
  return (
    <>
      <Tiles tiles={tiles} label="إجراءاتي" />
      {evalWaiting === 0 && evalLatest && has("evaluations.mine") && (
        <Link href="/evaluations" className="flex items-center justify-between gap-2 rounded-xl border bg-card p-3 shadow-card">
          <span className="flex items-center gap-2 font-medium"><Star className="size-5 text-info" aria-hidden />آخر تقييم لي: {evalLatest.name}</span>
          {evalLatest.score != null && <span className="font-bold tabular-nums">{formatNumber(evalLatest.score)}</span>}
        </Link>
      )}
    </>
  );
}

/** What I hold now, in one line (only when I hold something). */
export function CustodySummary({ items, holders }: { items: number; holders: number }) {
  if (!items) return null;
  return (
    <Link href="/custody" className="flex items-center justify-between gap-2 rounded-xl border bg-card p-3 shadow-card">
      <span className="flex items-center gap-2 font-medium"><Hammer className="size-5 text-primary" aria-hidden />عهدتي الآن</span>
      <span className="text-sm text-muted-foreground">{formatNumber(items)} صنف{holders > 1 ? ` عند ${formatNumber(holders)} جهات` : ""}</span>
    </Link>
  );
}
