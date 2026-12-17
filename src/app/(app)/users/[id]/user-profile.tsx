"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { ChevronLeft, Copy, Lock, LockOpen, MoreVertical, Power, PowerOff } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PickUser } from "@/components/admin/user-picker";
import type { DepartmentRow, RoleDefaults, RoleRow, UserOverrides } from "@/lib/data/admin";
import { formatDateTime, formatRelative } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { setActiveAction, unlockAction } from "../actions";
import { ClearanceTab } from "./clearance-tab";
import type { Clearance } from "@/lib/data/clearance";
import { STATUS_UI, type ListUser } from "../users-list";
import { AccountTab } from "./account-tab";
import { CopyDialog } from "./copy-dialog";
import { ListsTab } from "./lists-tab";
import { PermsTab } from "./perms-tab";
import { RoleTab } from "./role-tab";
import { ScreensTab } from "./screens-tab";

export type TeamMember = { id: string; fullName: string; roleName: string; direct: boolean };
export type Person = PickUser & { roleId: string };
export type ActivityItem = { id: string; at: string; text: string; actor: string };

const TAB_LABELS: [string, string][] = [
  ["account", "الحساب"],
  ["role", "الدور والتسلسل"],
  ["screens", "الواجهات"],
  ["perms", "الصلاحيات"],
  ["lists", "قوائم الاختيار"],
  ["custody", "العهدة"],
  ["clearance", "براءة الذمة"],
  ["tasks", "المهام"],
  ["evaluations", "التقييمات"],
  ["activity", "النشاط"],
];

export function UserProfile(props: {
  initialTab: string;
  isSelf: boolean;
  user: ListUser;
  roles: RoleRow[];
  departments: DepartmentRow[];
  roleDefaults: RoleDefaults;
  overrides: UserOverrides;
  team: TeamMember[];
  people: Person[];
  managerCandidates: PickUser[];
  allUsers: PickUser[];
  activity: ActivityItem[];
  projects: { id: string; name: string }[];
  userProjectIds: string[];
  clearance: Clearance;
  /** server-rendered custody (CustodyByProject) */
  custody: React.ReactNode;
}) {
  const { user, isSelf } = props;
  const [tab, setTab] = useState(props.initialTab);
  const [confirm, setConfirm] = useState<"deactivate" | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [pending, run] = useAction();
  const [stopping, startStop] = useTransition();
  const status = STATUS_UI[user.status];

  function changeTab(t: string) {
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="space-y-5">
      <Link href="/users" className="inline-flex h-10 items-center gap-1 text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4 rotate-180" />
        المستخدمون
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border bg-card p-4 shadow-card">
        <div className="min-w-0 space-y-2">
          <h1 className="text-2xl font-bold">{user.fullName}</h1>
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <span dir="ltr" className="qty">
              {user.username}
            </span>
            <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[13px] font-medium text-primary">
              {user.roleName}
            </span>
            <StatusBadge tone={status.tone}>
              {status.label}
              {user.status === "locked" && user.lockedUntil ? ` حتى ${formatDateTime(user.lockedUntil)}` : ""}
            </StatusBadge>
          </div>
          <p className="text-sm text-muted-foreground">
            {user.lastLoginAt ? `آخر دخول ${formatRelative(user.lastLoginAt)}` : "لم يدخل بعد"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user.status === "locked" && (
            <Button variant="outline" disabled={pending} onClick={() => run(() => unlockAction(user.id), `تم فتح قفل حساب ${user.fullName} ✓`)}>
              <LockOpen className="size-4" />
              فتح القفل
            </Button>
          )}
          {user.isActive ? (
            <Button variant="danger" disabled={pending} onClick={() => setConfirm("deactivate")}>
              <PowerOff className="size-4" />
              إيقاف الحساب
            </Button>
          ) : (
            <Button
              variant="success"
              disabled={pending}
              onClick={() => run(() => setActiveAction(user.id, true), `تم تفعيل حساب ${user.fullName} ✓`)}
            >
              <Power className="size-4" />
              تفعيل الحساب
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="المزيد">
                <MoreVertical className="size-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="h-11 text-base" onSelect={() => setCopyOpen(true)}>
                <Copy className="size-4" />
                نسخ إعداداته إلى…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Tabs value={tab} onValueChange={changeTab} className="gap-4">
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <TabsList className="w-max">
            {TAB_LABELS.map(([k, label]) => (
              <TabsTrigger key={k} value={k} className="px-3">
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="account">
          <AccountTab user={user} />
        </TabsContent>
        <TabsContent value="role">
          <RoleTab
            user={user}
            roles={props.roles}
            departments={props.departments}
            managers={props.managerCandidates}
            team={props.team}
            projects={props.projects}
            userProjectIds={props.userProjectIds}
          />
        </TabsContent>
        <TabsContent value="screens">
          <ScreensTab
            userId={user.id}
            kind={user.kind}
            isSelf={isSelf}
            roleScreens={props.roleDefaults.screens}
            rolePlacement={props.roleDefaults.placement}
            overrides={props.overrides.screens}
          />
        </TabsContent>
        <TabsContent value="perms">
          <PermsTab userId={user.id} kind={user.kind} rolePerms={props.roleDefaults.perms} overrides={props.overrides.perms} />
        </TabsContent>
        <TabsContent value="lists">
          <ListsTab
            userId={user.id}
            people={props.people}
            roles={props.roles}
            team={props.team}
            initial={props.overrides.recipients}
          />
        </TabsContent>
        <TabsContent value="custody">
          {props.custody}
        </TabsContent>
        <TabsContent value="clearance">
          <ClearanceTab userId={user.id} userName={user.fullName} isActive={user.isActive} data={props.clearance} people={props.allUsers.filter((u) => props.people.some((p) => p.id === u.id))} />
        </TabsContent>
        <TabsContent value="tasks">
          <EmptyState icon={Lock} title="المهام تظهر هنا بعد تفعيل المرحلة 3" description="كل ما ينتظره من تسليم واستلام وصيانة واعتماد." />
        </TabsContent>
        <TabsContent value="evaluations">
          <EmptyState icon={Lock} title="التقييمات تظهر هنا بعد تفعيل المرحلة 7" description="مراحل التقييم الذاتي وتقييم المدير والنتيجة النهائية." />
        </TabsContent>
        <TabsContent value="activity">
          {props.activity.length === 0 ? (
            <EmptyState title="لا يوجد نشاط مسجل بعد" />
          ) : (
            <ol className="divide-y rounded-lg border bg-card">
              {props.activity.map((a) => (
                <li key={a.id} className="space-y-0.5 p-3">
                  <p>{a.text}</p>
                  <p className="text-sm text-muted-foreground">
                    {a.actor} · {formatDateTime(a.at)}
                  </p>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-3 text-sm text-muted-foreground">
            آخر 50 حركة. السجل الكامل في{" "}
            <Link href="/audit" className="text-primary hover:underline">
              سجل التعديلات
            </Link>
            .
          </p>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirm === "deactivate"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`إيقاف حساب ${user.fullName}؟`}
        description="لن يستطيع الدخول، وسيُسجَّل خروجه من كل الأجهزة فوراً. يمكنك تفعيله لاحقاً."
        confirmLabel="إيقاف الحساب"
        pending={pending || stopping}
        onConfirm={() =>
          startStop(async () => {
            const res = await setActiveAction(user.id, false);
            if (res.ok) toast.success(`تم إيقاف حساب ${user.fullName} ✓`);
            else toast.error(res.error);
            setConfirm(null);
            // he still holds custody: take the admin straight to براءة الذمة
            if (!res.ok && res.error.includes("براءة")) changeTab("clearance");
          })
        }
      />
      <CopyDialog open={copyOpen} onOpenChange={setCopyOpen} source={user} users={props.allUsers} />
    </div>
  );
}
