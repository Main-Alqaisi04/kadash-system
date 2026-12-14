"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { GROUPS, isActive, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { useLabels } from "./labels";

type Section = { key: string; label: string; items: NavItem[] };

function sectionsOf(items: NavItem[], mainFirst: boolean, labels: Record<string, string>): Section[] {
  const out: Section[] = [];
  const rest = mainFirst ? items.filter((i) => i.placement !== "main") : items;
  if (mainFirst) {
    const main = items.filter((i) => i.placement === "main");
    if (main.length) out.push({ key: "main", label: "القائمة", items: main });
  }
  for (const g of GROUPS) {
    const list = rest.filter((i) => i.group === g.key);
    if (list.length) out.push({ key: g.key, label: labels[`group.${g.key}`]?.trim() || g.label, items: list });
  }
  return out;
}

/**
 * المزيد (V2 A3): a clean list, one row per screen with an icon square, only what the admin placed here.
 * Desktop: side sheet; mobile: bottom sheet.
 */
export function MorePanel({
  open,
  onOpenChange,
  items,
  mobile,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  items: NavItem[];
  mobile: boolean;
}) {
  const pathname = usePathname();
  const labels = useLabels();
  const activeHref = items
    .filter((i) => isActive(pathname, i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const sections = sectionsOf(items, mobile, labels);
  const title = labels.more?.trim() || "المزيد";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={mobile ? "bottom" : "right"}
        className={cn("flex flex-col gap-0 p-0", mobile ? "max-h-[85dvh] rounded-t-2xl" : "w-full sm:max-w-md")}
      >
        <SheetHeader className="border-b p-4">
          <SheetTitle className="text-xl">{title}</SheetTitle>
          <SheetDescription className="sr-only">باقي واجهاتك</SheetDescription>
        </SheetHeader>
        <nav aria-label={title} className="flex-1 space-y-4 overflow-y-auto p-3 pb-safe">
          {sections.map((s) => (
            <section key={s.key} aria-labelledby={`more-${s.key}`}>
              {sections.length > 1 && (
                <h3 id={`more-${s.key}`} className="mb-1 px-2 text-[13px] font-medium text-muted-foreground">
                  {s.label}
                </h3>
              )}
              <ul className="overflow-hidden rounded-xl border bg-card">
                {s.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === activeHref;
                  const danger = item.key === "reports.new";
                  return (
                    <li key={item.key} className="border-b last:border-b-0">
                      <Link
                        href={item.href}
                        onClick={() => onOpenChange(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex min-h-14 items-center gap-3 px-3 py-2 text-base font-medium transition-colors",
                          active ? "bg-primary-soft text-primary" : "hover:bg-muted",
                          danger && !active && "text-danger",
                        )}
                      >
                        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", active ? "bg-primary text-primary-foreground" : "bg-muted")}>
                          <Icon className="size-5" />
                        </span>
                        <span className="flex-1 truncate">{item.label}</span>
                        <ChevronLeft className="size-4 text-muted-foreground" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
