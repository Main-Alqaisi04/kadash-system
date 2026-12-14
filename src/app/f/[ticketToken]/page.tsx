import { Suspense } from "react";
import type { Metadata } from "next";
import { PortalNotice, PortalShell } from "@/components/portal/shell";
import { RatingWizard } from "@/components/portal/rating-wizard";
import { companyName, portalConfig } from "@/lib/portal";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "تقييم الصيانة", robots: { index: false, follow: false } };

async function Content({ params }: { params: PageProps<"/f/[ticketToken]">["params"] }) {
  const { ticketToken } = await params;
  const company = await companyName();
  const ok = /^[a-f0-9]{64}$/.test(ticketToken);
  const { data: t } = ok ? await createAdminClient().from("maintenance_tickets").select("id, status").eq("feedback_token", ticketToken).maybeSingle() : { data: null };
  if (!t) return <PortalNotice company={company} title="الرابط غير صالح" text="هذا الرابط غير صالح. اطلب رابط التقييم من الشركة." />;
  if (t.status !== "done" && t.status !== "closed") return <PortalNotice company={company} title="لم تكتمل الصيانة بعد" text="يمكنك التقييم بعد إنجاز الصيانة." />;
  const { data: rated } = await createAdminClient().from("customer_feedback").select("id").eq("ticket_id", t.id).eq("kind", "maintenance").maybeSingle();
  if (rated) return <PortalNotice company={company} title="شكراً لك" text="تم تقييم هذا الطلب من قبل." />;
  const cfg = await portalConfig();
  return (
    <PortalShell company={company}>
      <RatingWizard mode={{ kind: "maintenance", ticketToken }} criteria={cfg.criteria.filter((c) => c.kind === "maintenance")} siteKey={cfg.turnstileSiteKey} />
    </PortalShell>
  );
}

export default function Page({ params }: PageProps<"/f/[ticketToken]">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-muted/40" />}>
      <Content params={params} />
    </Suspense>
  );
}
