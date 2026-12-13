"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building, PanelRightClose } from "lucide-react";
import { cn } from "@/lib/utils";
import { GROUPS, isActive, type NavItem } from "@/lib/nav";

function toggleCollapsed() {
  const c = document.documentElement.classList;
  const next = !c.contains("sidebar-collapsed");
  c.toggle("sidebar-collapsed", next);
  try {
    localStorage.setItem("ops-sidebar-collapsed", next ? "1" : "0");
  } catch {}
}

/** Desktop sidebar on the right (RTL), 260px, collapsible to icons. Items are grouped by screen group. */
export function Sidebar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const sideItems = items.filter((i) => i.sidebar);
  // Longest matching href wins, so /custody does not light up on /custody/apartments.
  const activeHref = sideItems
    .filter((i) => isActive(pathname, i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const groups = GROUPS.map((g) => ({ ...g, items: sideItems.filter((i) => i.group === g.key) })).filter(
    (g) => g.items.length > 0,
  );

  return (
    <aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 flex-col border-e bg-sidebar transition-[width] md:flex collapsed:w-[76px]">
      <div className="flex h-16 items-center gap-3 border-b px-5 collapsed:justify-center collapsed:px-0">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Building className="size-5" />
        </span>
        <span className="text-lg font-bold collapsed:hidden">منظومة العمليات</span>
      </div>

      <nav aria-label="القائمة الرئيسية" className="flex-1 overflow-y-auto p-3">
        {groups.map((g, gi) => (
          <div key={g.key} className={cn(gi > 0 && "mt-4")}>
            <p className="mb-1 px-3 text-[13px] font-medium text-muted-foreground collapsed:hidden">{g.label}</p>
            {gi > 0 && <hr className="mx-2 mb-2 hidden collapsed:block" />}
            <div className="space-y-1">
              {g.items.map((item) => {
                const active = item.href === activeHref;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    title={item.label}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center gap-3 rounded-lg px-3 text-base font-medium transition-colors collapsed:justify-center collapsed:px-0",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground hover:bg-primary-soft hover:text-primary",
                    )}
                  >
                    <Icon className="size-5 shrink-0" />
                    <span className="truncate collapsed:hidden">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <button
        type="button"
        onClick={toggleCollapsed}
        className="flex h-12 items-center gap-3 border-t px-5 text-sm text-muted-foreground hover:text-foreground collapsed:justify-center collapsed:px-0"
      >
        <PanelRightClose className="size-5 transition-transform collapsed:rotate-180" />
        <span className="collapsed:hidden">طي القائمة</span>
      </button>
    </aside>
  );
}
