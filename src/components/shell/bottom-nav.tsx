"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { EllipsisVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { bottomBarFor, isActive, type NavItem } from "@/lib/nav";
import { useLabels } from "./labels";
import { MorePanel } from "./more-panel";

/** red counter on a bottom-bar icon (hidden at 0) */
function Badge({ n }: { n?: number }) {
  if (!n) return null;
  return <span className="absolute -top-1.5 -end-2.5 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] leading-5 font-bold text-white">{n > 99 ? "99+" : n}</span>;
}

const cell = "relative flex h-16 w-full flex-col items-center justify-center gap-1 text-[13px] font-medium";

/** Mobile bottom bar: up to 3 screens, then المزيد (everything else), then حسابي (decision 50). */
export function BottomNav({ items, counts = {} }: { items: NavItem[]; counts?: Record<string, number> }) {
  const pathname = usePathname();
  const labels = useLabels();
  const [moreOpen, setMoreOpen] = useState(false);
  const { bar, rest } = bottomBarFor(items);
  const account = items.find((i) => !i.sidebar);
  const all = [...bar, ...rest, ...(account ? [account] : [])];
  const activeHref = all
    .filter((i) => isActive(pathname, i.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const moreActive = rest.some((i) => i.href === activeHref);

  const link = (item: NavItem) => {
    const active = item.href === activeHref;
    const Icon = item.icon;
    const danger = item.key === "reports.new";
    return (
      <li key={item.key} className="flex-1">
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          className={cn(cell, active ? "text-primary" : danger ? "text-danger" : "text-muted-foreground")}
        >
          {active && <span className="absolute inset-x-4 top-0 h-[3px] rounded-b bg-primary" />}
          <span className="relative">
            <Icon className="size-6" />
            <Badge n={counts[item.key]} />
          </span>
          <span className="max-w-full truncate px-1">{item.label}</span>
        </Link>
      </li>
    );
  };

  return (
    <nav aria-label="التنقل السفلي" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-safe md:hidden">
      <ul className="mx-auto flex max-w-lg">
        {bar.map(link)}
        {rest.length > 0 && (
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              className={cn(cell, moreActive || moreOpen ? "text-primary" : "text-muted-foreground")}
            >
              {moreActive && <span className="absolute inset-x-4 top-0 h-[3px] rounded-b bg-primary" />}
              <span className="relative">
                <EllipsisVertical className="size-6" />
                <Badge n={rest.reduce((n, i) => n + (counts[i.key] ?? 0), 0)} />
              </span>
              {labels.more?.trim() || "المزيد"}
            </button>
          </li>
        )}
        {account && link(account)}
      </ul>
      <MorePanel open={moreOpen} onOpenChange={setMoreOpen} items={rest} mobile />
    </nav>
  );
}
