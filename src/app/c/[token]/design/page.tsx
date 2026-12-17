import { Suspense } from "react";
import type { Metadata } from "next";
import { PortalNotice, PortalShell } from "@/components/portal/shell";
import { DesignForm } from "@/components/portal/design-form";
import { companyName, findLink, portalConfig } from "@/lib/portal";

export const metadata: Metadata = { title: "طلب تصميم", robots: { index: false, follow: false } };

async function Content({ params }: { params: PageProps<"/c/[token]/design">["params"] }) {
  const { token } = await params;
  const [link, company] = await Promise.all([findLink(token), companyName()]);
  if (!link || !link.forms.includes("design")) return <PortalNotice company={company} title="الرابط غير صالح" text="هذا الرابط لا يتيح هذا النموذج. اطلب رابطاً مناسباً من الشركة." />;
  const cfg = await portalConfig();
  return (
    <PortalShell company={company}>
      <DesignForm token={token} fixed={link.apartment ?? null} projects={cfg.projects} siteKey={cfg.turnstileSiteKey} />
    </PortalShell>
  );
}

export default function Page({ params }: PageProps<"/c/[token]/design">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-muted/40" />}>
      <Content params={params} />
    </Suspense>
  );
}
