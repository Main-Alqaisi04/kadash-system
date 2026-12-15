"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building, EllipsisVertical, PanelRightClose } from "lucide-react";
import { cn } from "@/lib/utils";
import { GROUPS, isActive, type NavItem } from "@/lib/nav";
import { useLabels } from "./labels";
import { MorePanel } from "./more-panel";

function toggleCollapsed() {
  const c = document.documentElement.classList;
  const next = !c.contains("sidebar-collapsed");
  c.toggle("sidebar-collapsed", next);
  try {
    localStorage.setItem("ops-sidebar-collapsed", next ? "1" : "0");
  } catch {}
}

/**
 * Desktop sidebar on the right (RTL), 260px, collapsible to icons. Main-menu items are grouped by screen group;
 * screens placed in المزيد open in a panel from the المزيد item.
 */
export function Sidebar({ items, logoUrl = null }: { items: NavItem[]; logoUrl?: string | null }) {
  const pathname = usePathname();
  const labels = useLabels();
  const [moreOpen, setMoreOpen] = useState(false);
  const all = items.filter((i) => i.sidebar);
  const sideItems = all.filter((i) => i.placement !== "more");
  const moreItems = all.filter((i) => i.placement === "more");
  // Longest matching href wins, so /custody does not light up on /custody/apartments.
  const activeHref = all
    .filter((i) => isActive(pathname, i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const moreActive = moreItems.some((i) => i.href === activeHref);

  const groups = GROUPS.map((g) => ({ ...g, items: sideItems.filter((i) => i.group === g.key) })).filter(
    (g) => g.items.length > 0,
  );

  return (
    <aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 flex-col border-e bg-sidebar transition-[width] md:flex collapsed:w-[76px]">
      <div className="flex h-16 items-center gap-3 border-b px-5 collapsed:justify-center collapsed:px-0">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="size-9 rounded-lg object-contain" />
        ) : (
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Building className="size-5" />
          </span>
        )}
        <span className="text-lg font-bold collapsed:hidden">{labels["app.name"]?.trim() || "منظومة العمليات"}</span>
      </div>

      <nav aria-label="القائمة الرئيسية" className="flex-1 overflow-y-auto p-3">
        {groups.map((g, gi) => (
          <div key={g.key} className={cn(gi > 0 && "mt-4")}>
            <p className="mb-1 px-3 text-[13px] font-medium text-muted-foreground collapsed:hidden">{labels[`group.${g.key}`]?.trim() || g.label}</p>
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
        {moreItems.length > 0 && (
          <div className="mt-4 border-t pt-3">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              title="المزيد"
              aria-haspopup="dialog"
              className={cn(
                "flex h-11 w-full items-center gap-3 rounded-lg px-3 text-base font-medium transition-colors collapsed:justify-center collapsed:px-0",
                moreActive ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-primary-soft hover:text-primary",
              )}
            >
              <EllipsisVertical className="size-5 shrink-0" />
              <span className="flex-1 truncate text-start collapsed:hidden">{labels.more?.trim() || "المزيد"}</span>
              <span className={cn("text-sm collapsed:hidden", moreActive ? "" : "text-muted-foreground")}>{moreItems.length}</span>
            </button>
          </div>
        )}
      </nav>
      <MorePanel open={moreOpen} onOpenChange={setMoreOpen} items={moreItems} mobile={false} />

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
