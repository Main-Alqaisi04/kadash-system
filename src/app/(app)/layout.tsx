import { DEFAULT_NAME, getBranding } from "@/lib/branding";
import { FontSync, type FontSize } from "@/components/shell/font-sync";
import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { ShellSkeleton } from "@/components/shell/shell-skeleton";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { homeFor, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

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
  const supabase = await createClient();
  const brand = await getBranding();
  const [{ count }, { data: fp }] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("read_at", null),
    supabase.from("user_prefs").select("font_size, sun_mode").eq("user_id", user.id).maybeSingle(),
  ]);
  return (
    <AppShell
      mainScreens={user.main}
      moreScreens={user.more}
      user={{ name: user.fullName, roleLabel: user.roleName, field: ["driver", "driver_secondary", "maintenance_tech", "engineer"].includes(user.roleKey) }}
      labels={{ ...(user.labels ?? {}), "app.name": brand.name !== DEFAULT_NAME ? brand.name : (user.labels?.["app.name"]?.trim() || DEFAULT_NAME) }}
      logoUrl={brand.logoUrl}
      homeHref={homeFor(user)}
      navMode={user.navMode}
      showBell={user.isAdmin || user.access.has("tasks.notifications")}
      unreadCount={count ?? 0}
      userId={user.id}
      soundMuted={user.prefs.soundMuted}
      impersonation={user.impersonatedBy ? { adminName: user.impersonatedBy.name } : null}
    >
      <FontSync size={((fp?.font_size as FontSize | undefined) ?? "normal")} sun={!!fp?.sun_mode} />
      <LiveRefresh tables={["notifications"]} silent />
      {children}
    </AppShell>
  );
}
