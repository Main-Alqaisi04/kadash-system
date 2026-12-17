import { Suspense } from "react";
import type { Metadata } from "next";
import { PortalNotice, PortalShell } from "@/components/portal/shell";
import { RatingWizard } from "@/components/portal/rating-wizard";
import { companyName, findLink, portalConfig } from "@/lib/portal";

export const metadata: Metadata = { title: "تقييم الشقة", robots: { index: false, follow: false } };

async function Content({ params }: { params: PageProps<"/c/[token]/rate">["params"] }) {
  const { token } = await params;
  const [link, company] = await Promise.all([findLink(token), companyName()]);
  if (!link || !link.forms.includes("rating")) return <PortalNotice company={company} title="الرابط غير صالح" text="هذا الرابط غير صالح أو لا يتيح هذا النموذج." />;
  const cfg = await portalConfig();
  const fixed = link.apartment ?? null;
  return (
    <PortalShell company={company}>
      <RatingWizard mode={{ kind: "apartment", token, projects: cfg.projects, fixed }} criteria={cfg.criteria.filter((c) => c.kind === "apartment")} siteKey={cfg.turnstileSiteKey} />
    </PortalShell>
  );
}

export default function Page({ params }: PageProps<"/c/[token]/rate">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-muted/40" />}>
      <Content params={params} />
    </Suspense>
  );
}
