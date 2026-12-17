import { Suspense } from "react";
import type { Metadata } from "next";
import { PortalNotice, PortalShell } from "@/components/portal/shell";
import { RequestForm } from "@/components/portal/request-form";
import { companyName, findLink, portalConfig } from "@/lib/portal";

export const metadata: Metadata = { title: "طلب صيانة", robots: { index: false, follow: false } };

async function Content({ params }: { params: PageProps<"/c/[token]/request">["params"] }) {
  const { token } = await params;
  const [link, company] = await Promise.all([findLink(token), companyName()]);
  if (!link || !link.forms.includes("maintenance")) return <PortalNotice company={company} title="الرابط غير صالح" text="هذا الرابط غير صالح أو لا يتيح هذا النموذج." />;
  const cfg = await portalConfig();
  const fixed = link.apartment ?? null;
  return (
    <PortalShell company={company}>
      <RequestForm token={token} fixed={fixed} projects={cfg.projects} problemTypes={cfg.problemTypes} siteKey={cfg.turnstileSiteKey} />
    </PortalShell>
  );
}

export default function Page({ params }: PageProps<"/c/[token]/request">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-muted/40" />}>
      <Content params={params} />
    </Suspense>
  );
}
