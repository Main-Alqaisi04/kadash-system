import Link from "next/link";
import { Building2, ArrowDownToLine, ArrowUpFromLine, Hammer, PackageCheck, PackagePlus, TriangleAlert, Truck, Wrench, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Action = { key: string; label: string; href: string; icon: LucideIcon; tone: string; count?: number };

/**
 * شاشتي (R1 59): 3-4 big buttons for the worker's daily actions, chosen from the screens his role has (priority order),
 * then his tasks below. «استلمت» always comes first when something waits to be received.
 */
export function QuickActions({ access, isAdmin, pendingReceive }: { access: Set<string>; isAdmin: boolean; pendingReceive: number }) {
  const has = (k: string) => isAdmin || access.has(k);
  const all: Action[] = [
    ...(pendingReceive > 0 ? [{ key: "receive", label: "استلمت", href: "#handover", icon: ArrowDownToLine, tone: "bg-success text-white", count: pendingReceive }] : []),
    ...(has("custody.mine") ? [{ key: "give", label: "سلّمت", href: "/custody", icon: ArrowUpFromLine, tone: "bg-primary text-primary-foreground" }] : []),
    ...(has("warehouse.issue") ? [{ key: "issue", label: "تسليم بضاعة", href: "/warehouse/issue", icon: Truck, tone: "bg-primary text-primary-foreground" }] : []),
    ...(has("warehouse.receive") ? [{ key: "in", label: "استلام بضاعة", href: "/warehouse/receive", icon: PackageCheck, tone: "bg-success text-white" }] : []),
    ...(has("projects.requests") ? [{ key: "req", label: "طلب مواد", href: "/requests", icon: PackagePlus, tone: "bg-info text-white" }] : []),
    ...(has("maintenance.jobs") ? [{ key: "job", label: "مهام الصيانة", href: "/maintenance/jobs", icon: Wrench, tone: "bg-info text-white" }] : []),
    ...(has("projects.requests") && !isAdmin ? [{ key: "proj", label: "مشروعي", href: "/my-project", icon: Building2, tone: "bg-info text-white" }] : []),
    ...(has("projects.tools") ? [{ key: "tools", label: "العدة", href: "/tools", icon: Hammer, tone: "bg-info text-white" }] : []),
    ...(has("reports.new") ? [{ key: "report", label: "بلاغ", href: "/report", icon: TriangleAlert, tone: "bg-danger text-white" }] : []),
  ];
  const list = all.slice(0, 4);
  if (!list.length) return null;
  return (
    <nav aria-label="إجراءاتي" className={cn("grid gap-2", list.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
      {list.map((a) => (
        <Link key={a.key} href={a.href} className={cn("relative flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-center text-lg font-bold shadow-card", a.tone)}>
          <a.icon className="size-8" aria-hidden />
          {a.label}
          {a.count ? <span className="absolute end-2 top-2 grid min-w-7 place-items-center rounded-full bg-white px-1.5 text-sm font-bold text-danger">{a.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
