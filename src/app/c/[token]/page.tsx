import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ThumbsUp, Wrench } from "lucide-react";
import { PortalNotice, PortalShell } from "@/components/portal/shell";
import { companyName, findLink } from "@/lib/portal";

export const metadata: Metadata = { title: "خدمة العملاء", robots: { index: false, follow: false } };

async function Content({ params }: { params: PageProps<"/c/[token]">["params"] }) {
  const { token } = await params;
  const [link, company] = await Promise.all([findLink(token), companyName()]);
  if (!link) return <PortalNotice company={company} title="الرابط غير صالح" text="هذا الرابط غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً من الشركة." />;
  const big = "flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border-2 bg-card p-6 text-xl font-bold shadow-card hover:bg-muted";
  return (
    <PortalShell company={company}>
      <h1 className="mb-5 text-center text-xl font-bold">كيف نخدمك؟</h1>
      <div className="space-y-4">
        <Link href={`/c/${token}/rate`} className={big}>
          <ThumbsUp className="size-10 text-success" aria-hidden />
          تقييم الشقة
        </Link>
        <Link href={`/c/${token}/request`} className={big}>
          <Wrench className="size-10 text-primary" aria-hidden />
          طلب صيانة
        </Link>
      </div>
      <p className="mt-6 text-center">
        <Link href={`/c/${token}/track`} className="text-primary underline">
          تتبع طلب صيانة سابق
        </Link>
      </p>
    </PortalShell>
  );
}

export default function Page({ params }: PageProps<"/c/[token]">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-muted/40" />}>
      <Content params={params} />
    </Suspense>
  );
}
