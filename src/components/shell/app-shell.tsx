"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ChevronDown, CircleUser, LogOut, User } from "lucide-react";
import { navFor, titleForPath } from "@/lib/nav";
import { signOutAction } from "@/app/auth/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BackBar } from "./back-bar";
import { BottomNav } from "./bottom-nav";
import { LabelsProvider } from "./labels";
import { UserHeader } from "./user-header";
import { ViewModeApplier } from "./view-mode";
import { ImpersonationBar } from "./impersonation-bar";
import { OfflineBar } from "./offline-bar";
import { SearchDialog } from "./search-dialog";
import { Sidebar } from "./sidebar";

export type ShellUser = { name: string; roleLabel: string; field?: boolean };

type Props = {
  /** the user's main-menu screen keys, in order (role defaults + user_screens overrides) */
  mainScreens: readonly string[];
  /** screens placed in المزيد, in order */
  moreScreens?: readonly string[];
  user: ShellUser;
  showBell?: boolean;
  unreadCount?: number;
  impersonation?: { adminName: string } | null;
  labels?: Record<string, string>;
  viewMode?: "mobile" | "desktop";
  homeHref?: string;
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

function UserMenu({ user }: { user: ShellUser }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2 rounded-lg px-2 py-1 text-start hover:bg-muted">
        <CircleUser className="size-8 text-muted-foreground" />
        <span className="leading-tight">
          <span className="block font-medium">{user.name}</span>
          <span className="block text-[13px] text-muted-foreground">{user.roleLabel}</span>
        </span>
        <ChevronDown className="size-4 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem asChild className="h-10 text-base">
          <Link href="/account">
            <User className="size-5" />
            حسابي
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <form action={signOutAction}>
          <DropdownMenuItem asChild className="h-10 w-full text-base">
            <button type="submit">
              <LogOut className="size-5" />
              تسجيل الخروج
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell({ mainScreens, moreScreens = [], user, showBell = true, unreadCount = 0, impersonation = null, labels = {}, viewMode = "mobile", homeHref = "/home", children }: Props) {
  const pathname = usePathname();
  const items = navFor(mainScreens, moreScreens, labels);
  const title = titleForPath(pathname, labels);

  return (
    <LabelsProvider labels={labels}>
    <ViewModeApplier mode={viewMode} />
    <div className="flex min-h-dvh">
      <Sidebar items={items} />

      <div className="flex min-w-0 flex-1 flex-col">
        {impersonation && <ImpersonationBar adminName={impersonation.adminName} targetName={user.name} />}
        <OfflineBar />

        {/* Desktop top bar: global search, notifications, user */}
        <header className="sticky top-0 z-30 hidden h-16 items-center gap-4 border-b bg-card/95 px-6 backdrop-blur md:flex">
          <SearchDialog items={items} />
          <div className="ms-auto flex items-center gap-2">
            {showBell && <BellLink count={unreadCount} />}
            <UserMenu user={user} />
          </div>
        </header>

        {/* Mobile top bar: avatar + page title + role/name + status pill, bell */}
        <header className="sticky top-0 z-30 flex min-h-[68px] items-center justify-between gap-2 border-b bg-card/95 px-3 py-2 backdrop-blur md:hidden">
          <UserHeader name={user.name} roleLabel={user.roleLabel} field={user.field} title={title} />
          {showBell && <BellLink count={unreadCount} />}
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-10">
          <BackBar homeHref={homeHref} />
          {children}
        </main>
      </div>

      <BottomNav items={items} />
    </div>
    </LabelsProvider>
  );
}
