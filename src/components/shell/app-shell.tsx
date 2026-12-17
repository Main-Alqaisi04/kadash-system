"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChevronDown, CircleUser, LogOut, Menu, User } from "lucide-react";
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
import { MorePanel } from "./more-panel";
import { LabelsProvider } from "./labels";
import { BellLink, NotificationCenter, SoundToggle } from "./notification-center";
import { UserHeader } from "./user-header";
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
  /** red counters by screen key (bottom bar), from one cheap call in the layout */
  counts?: Record<string, number>;
  userId: string;
  soundMuted?: boolean;
  impersonation?: { adminName: string } | null;
  labels?: Record<string, string>;
  logoUrl?: string | null;
  homeHref?: string;
  /** bottom bar (default), side menu (☰ in the phone header) or none (everything from شاشتي) */
  navMode?: "bottom" | "side" | "none";
  children: React.ReactNode;
};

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

export function AppShell({ mainScreens, moreScreens = [], user, showBell = true, unreadCount = 0, counts = {}, userId, soundMuted = false, impersonation = null, labels = {}, logoUrl = null, homeHref = "/home", navMode = "bottom", children }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const items = navFor(mainScreens, moreScreens, labels);
  const title = titleForPath(pathname, labels);

  return (
    <NotificationCenter userId={userId} initialMuted={soundMuted} initialUnread={unreadCount}>
    <LabelsProvider labels={labels}>
    <div className="flex min-h-dvh w-full max-w-full overflow-x-clip">
      <Sidebar items={items} logoUrl={logoUrl} />

      <div className="flex min-w-0 flex-1 flex-col">
        {impersonation && <ImpersonationBar adminName={impersonation.adminName} targetName={user.name} />}
        <OfflineBar />

        {/* Desktop top bar: global search, notifications, user */}
        <header className="sticky top-0 z-30 hidden h-16 items-center gap-4 border-b bg-card/95 px-6 backdrop-blur md:flex">
          <SearchDialog items={items} />
          <div className="ms-auto flex items-center gap-2">
            <SoundToggle />
            {showBell && <BellLink />}
            <UserMenu user={user} />
          </div>
        </header>

        {/* Mobile top bar: avatar + page title + role/name + status pill, bell */}
        <header className="sticky top-0 z-30 flex min-h-[68px] items-center justify-between gap-2 border-b bg-card/95 px-3 py-2 backdrop-blur md:hidden">
          {navMode === "side" && (
            <button type="button" aria-label="القائمة" onClick={() => setMenuOpen(true)} className="grid size-11 shrink-0 place-items-center rounded-lg border bg-background">
              <Menu className="size-6" />
            </button>
          )}
          <UserHeader name={user.name} roleLabel={user.roleLabel} field={user.field} title={title} />
          <div className="flex items-center">
            <SoundToggle />
            {showBell && <BellLink />}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-10">
          <BackBar homeHref={homeHref} />
          {children}
        </main>
      </div>

      {navMode === "bottom" && <BottomNav items={items} counts={counts} />}
      {navMode === "side" && <MorePanel open={menuOpen} onOpenChange={setMenuOpen} items={items} mobile />}
    </div>
    </LabelsProvider>
    </NotificationCenter>
  );
}
