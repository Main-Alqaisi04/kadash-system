"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isActive, type NavItem } from "@/lib/nav";

/** Mobile bottom bar: مهامي، عهدتي، بلاغ سريع، حسابي (only those the user may see). */
export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const mobileItems = items.filter((i) => i.mobile);
  if (mobileItems.length === 0) return null;

  return (
    <nav
      aria-label="التنقل السفلي"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-safe md:hidden"
    >
      <ul className="mx-auto flex max-w-lg">
        {mobileItems.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          const danger = item.key === "reports.new";
          return (
            <li key={item.key} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-16 flex-col items-center justify-center gap-1 text-[13px] font-medium",
                  active ? "text-primary" : danger ? "text-danger" : "text-muted-foreground",
                )}
              >
                {active && <span className="absolute inset-x-4 top-0 h-[3px] rounded-b bg-primary" />}
                <Icon className="size-6" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
