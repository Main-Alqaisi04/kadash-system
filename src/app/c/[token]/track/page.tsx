import { Suspense } from "react";
import type { Metadata } from "next";
import { PortalNotice, PortalShell } from "@/components/portal/shell";
import { TrackForm } from "@/components/portal/track-form";
import { companyName, findLink } from "@/lib/portal";

export const metadata: Metadata = { title: "تتبع الطلب", robots: { index: false, follow: false } };

async function Content({ params }: { params: PageProps<"/c/[token]/track">["params"] }) {
  const { token } = await params;
  const [link, company] = await Promise.all([findLink(token), companyName()]);
  if (!link || !link.forms.includes("maintenance")) return <PortalNotice company={company} title="الرابط غير صالح" text="هذا الرابط غير صالح أو لا يتيح هذا النموذج." />;
  return (
    <PortalShell company={company}>
      <TrackForm token={token} />
    </PortalShell>
  );
}

export default function Page({ params }: PageProps<"/c/[token]/track">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-muted/40" />}>
      <Content params={params} />
    </Suspense>
  );
}
