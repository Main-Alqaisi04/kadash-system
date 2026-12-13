import { AppShell } from "@/components/shell/app-shell";
import { SCREEN_KEYS } from "@/lib/nav";

// Phase 0: every screen is visible and the user is a placeholder.
// Phase 1 replaces this with the signed-in user, their role defaults and user_screens overrides.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell allowedScreens={SCREEN_KEYS} user={{ name: "مستخدم تجريبي", roleLabel: "قبل تفعيل الدخول" }} unreadCount={3}>
      {children}
    </AppShell>
  );
}
