"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CircleUser } from "lucide-react";
import { navFor, titleForPath } from "@/lib/nav";
import { BottomNav } from "./bottom-nav";
import { OfflineBar } from "./offline-bar";
import { SearchDialog } from "./search-dialog";
import { Sidebar } from "./sidebar";

export type ShellUser = { name: string; roleLabel: string };

type Props = {
  /** screen keys the user may see (Phase 1: from role defaults + user_screens) */
  allowedScreens: readonly string[];
  user: ShellUser;
  unreadCount?: number;
  children: React.ReactNode;
};

function BellLink({ count }: { count: number }) {
  return (
    <Link
      href="/notifications"
      aria-label={count > 0 ? `الإشعارات: ${count} غير مقروءة` : "الإشعارات"}
      className="relative flex size-12 items-center justify-center rounded-lg hover:bg-muted md:size-10"
    >
      <Bell className="size-6 md:size-5" />
      {count > 0 && (
        <span className="absolute top-1.5 end-1.5 flex min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

export function AppShell({ allowedScreens, user, unreadCount = 0, children }: Props) {
  const pathname = usePathname();
  const items = navFor(allowedScreens);
  const title = titleForPath(pathname);

  return (
    <div className="flex min-h-dvh">
      <Sidebar items={items} />

      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineBar />

        {/* Desktop top bar: global search, notifications, user */}
        <header className="sticky top-0 z-30 hidden h-16 items-center gap-4 border-b bg-card/95 px-6 backdrop-blur md:flex">
          <SearchDialog items={items} />
          <div className="ms-auto flex items-center gap-2">
            <BellLink count={unreadCount} />
            <Link href="/account" className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-muted">
              <CircleUser className="size-8 text-muted-foreground" />
              <span className="leading-tight">
                <span className="block font-medium">{user.name}</span>
                <span className="block text-[13px] text-muted-foreground">{user.roleLabel}</span>
              </span>
            </Link>
          </div>
        </header>

        {/* Mobile top bar: title + notifications */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card/95 ps-4 pe-1 backdrop-blur md:hidden">
          <span aria-hidden className="truncate text-lg font-bold">{title}</span>
          <BellLink count={unreadCount} />
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-10">
          {children}
        </main>
      </div>

      <BottomNav items={items} />
    </div>
  );
}
