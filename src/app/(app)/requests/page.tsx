import { ExportMenu } from "@/components/common/export-menu";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClipboardList } from "lucide-react";
import { CardListSkeleton, EmptyState, PageHeader } from "@/components/common/states";
import { StatusBadge, stripeClass } from "@/components/common/status-badge";
import { LiveRefresh } from "@/components/dashboard/live-refresh";
import { NewRequest } from "@/components/requests/new-request";
import { ColorBadge } from "@/components/requests/color-badge";
import { buttonVariants } from "@/components/ui/button";
import { requireScreen } from "@/lib/auth";
import { getReceivers } from "@/lib/data/transfers";
import { getItemOptions, getRequestTargets, listRequests } from "@/lib/data/waste";
import { formatRelative } from "@/lib/format";
import { COLOR_UI, REQUEST_STATUS_UI } from "@/lib/ui-labels";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "طلبات المواد" };

async function List({ tab, userId, canNew, status }: { tab: string; userId: string; canNew: boolean; status: string }) {
  const supabase = await createClient();
  const [all, { data: mine }] = await Promise.all([
    listRequests(),
    supabase.from("tasks").select("ref_id").eq("assignee_id", userId).eq("type", "approval").eq("status", "open"),
  ]);
  const toApprove = new Set((mine ?? []).map((t) => t.ref_id as string));
  const base = tab === "approve" ? all.filter((r) => toApprove.has(r.id)) : tab === "all" ? all : all.filter((r) => r.requesterId === userId);
  const rows = status ? base.filter((r) => r.status === status) : base;
  if (!rows.length) {
    return <EmptyState icon={ClipboardList} title={tab === "approve" ? "لا طلبات بانتظار اعتمادك" : "لا توجد طلبات"} description={canNew ? "أنشئ طلب مواد لمشروعك: اختر المشروع ثم المواد (وكم تريد من كل مادة)." : "تظهر هنا الطلبات عند وصولها."} />;
  }
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <Link key={r.id} href={`/requests/${r.id}`} className={cn("block rounded-lg border border-s-4 bg-card p-4 shadow-card hover:bg-muted/40", stripeClass[COLOR_UI[r.color].tone])}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <StatusBadge tone={REQUEST_STATUS_UI[r.status].tone}>{REQUEST_STATUS_UI[r.status].label}</StatusBadge>
              {r.color !== "none" && <ColorBadge color={r.color} />}
            </div>
            <span className="text-sm text-muted-foreground" suppressHydrationWarning>
              {r.docNo} · {formatRelative(r.createdAt)}
            </span>
          </div>
          <h3 className="mt-2 text-lg font-bold">{r.label}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {r.requesterName ?? "—"} · {r.lines.map((l) => l.itemName).join("، ")}
          </p>
        </Link>
      ))}
    </div>
  );
}

export default async function Page({ searchParams }: PageProps<"/requests">) {
  const user = await requireScreen("projects.requests");
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "mine";
  const canNew = user.isAdmin || user.access.has("projects.requests");
  const supabase = await createClient();
  const [[targets, items, receivers, { data: whs }], { data: ap }, { count: waiting }] = await Promise.all([
    canNew ? Promise.all([getRequestTargets(), getItemOptions(true), getReceivers(), supabase.from("warehouses").select("id, name, kind, keeper_id, warehouse_keepers(user_id)").eq("active", true).order("name")]) : Promise.resolve([[] as Awaited<ReturnType<typeof getRequestTargets>>, [] as Awaited<ReturnType<typeof getItemOptions>>, [] as Awaited<ReturnType<typeof getReceivers>>, { data: [] as { id: string; name: string; kind: string; keeper_id: string | null; warehouse_keepers: { user_id: string }[] }[] }] as const),
    supabase.from("settings").select("value").eq("key", "approvals").maybeSingle(),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("assignee_id", user.id).eq("type", "approval").eq("status", "open"),
  ]);
  // «بانتظار اعتمادي» only matters when material requests need an approval (or something already waits for this user)
  const rule = (ap?.value as { ops?: { material_request?: { required?: boolean } }; material_requests?: { green_auto?: boolean } } | null) ?? {};
  const needsApproval = (rule.ops?.material_request?.required ?? true) && !(rule.material_requests?.green_auto ?? true);
  const TABS = [
    ["mine", "طلباتي"],
    ...(needsApproval || (waiting ?? 0) > 0 ? [["approve", "بانتظار اعتمادي"]] : []),
    ["all", "الكل"],
  ];
  const sendTo = {
    warehouses: ((whs ?? []) as unknown as { id: string; name: string; kind: string; keeper_id: string | null; warehouse_keepers: { user_id: string }[] }[]).map((w) => ({ id: w.warehouse_keepers[0]?.user_id ?? w.keeper_id ?? "", label: w.name, main: w.kind === "main" })).filter((w) => w.id),
    people: receivers.filter((r) => r.kind === "user").map((r) => ({ id: r.ref, name: r.label, role: r.sub })),
  };
  return (
    <>
      <PageHeader title="طلبات المواد" description="اختر المشروع ثم الطابق (اختياري) ثم المواد. اللون يقارن الكمية بالمعدل المتوقع." actions={<div className="flex flex-wrap gap-2"><ExportMenu section="requests" />{canNew && targets.length > 0 ? <NewRequest targets={targets} items={items} sendTo={sendTo} /> : null}</div>} />
      <div className="mb-3 space-y-3">
        <LiveRefresh tables={["material_requests", "tasks"]} />
        <div className="flex flex-wrap gap-2" role="tablist">
          {TABS.map(([k, label]) => (
            <Link key={k} href={`/requests?tab=${k}`} role="tab" aria-selected={tab === k} className={buttonVariants({ variant: tab === k ? "default" : "outline" })}>
              {label}
            </Link>
          ))}
        </div>
      </div>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <List tab={tab} userId={user.id} canNew={canNew} status={typeof sp.status === "string" ? sp.status : ""} />
      </Suspense>
    </>
  );
}
