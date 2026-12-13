import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { ShellSkeleton } from "@/components/shell/shell-skeleton";
import { requireUser } from "@/lib/auth";

// The signed-in user is read per request, so the shell streams in behind a Suspense boundary (Cache Components).
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthedShell>{children}</AuthedShell>
    </Suspense>
  );
}

async function AuthedShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell
      mainScreens={user.main}
      moreScreens={user.more}
      user={{ name: user.fullName, roleLabel: user.roleName }}
      showBell={user.isAdmin || user.access.has("tasks.notifications")}
      unreadCount={0}
    >
      {children}
    </AppShell>
  );
}
