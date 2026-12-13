"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { GROUPS, isActive, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";

type Section = { key: string; label: string; items: NavItem[] };

/** Group the panel's screens: on mobile the main-menu screens come first under "القائمة", then each group. */
function sectionsOf(items: NavItem[], mainFirst: boolean): Section[] {
  const out: Section[] = [];
  const rest = mainFirst ? items.filter((i) => i.placement !== "main") : items;
  if (mainFirst) {
    const main = items.filter((i) => i.placement === "main");
    if (main.length) out.push({ key: "main", label: "القائمة", items: main });
  }
  for (const g of GROUPS) {
    const list = rest.filter((i) => i.group === g.key);
    if (list.length) out.push({ key: g.key, label: g.label, items: list });
  }
  return out;
}

/** المزيد: large icon tiles in group sections (desktop: side sheet; mobile: bottom sheet). */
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
  const activeHref = items
    .filter((i) => isActive(pathname, i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const sections = sectionsOf(items, mobile);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={mobile ? "bottom" : "right"}
        className={cn("flex flex-col gap-0 p-0", mobile ? "max-h-[85dvh] rounded-t-2xl" : "w-full sm:max-w-xl")}
      >
        <SheetHeader className="border-b p-4">
          <SheetTitle className="text-xl">المزيد</SheetTitle>
          <SheetDescription>كل واجهاتك الأخرى</SheetDescription>
        </SheetHeader>
        <nav aria-label="المزيد" className="flex-1 space-y-5 overflow-y-auto p-4 pb-safe">
          {sections.map((s) => (
            <section key={s.key} aria-labelledby={`more-${s.key}`}>
              <h3 id={`more-${s.key}`} className="mb-2 text-sm font-medium text-muted-foreground">
                {s.label}
              </h3>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {s.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === activeHref;
                  const danger = item.key === "reports.new";
                  return (
                    <li key={item.key}>
                      <Link
                        href={item.href}
                        onClick={() => onOpenChange(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-xl border p-2 text-center text-sm font-medium leading-tight transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-card hover:border-primary/40 hover:bg-primary-soft hover:text-primary",
                          danger && !active && "text-danger",
                        )}
                      >
                        <Icon className="size-7 shrink-0" />
                        {item.label}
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
