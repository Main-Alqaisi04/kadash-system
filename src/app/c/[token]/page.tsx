import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Palette, ThumbsUp, Wrench } from "lucide-react";
import { PortalNotice, PortalShell } from "@/components/portal/shell";
import { companyName, findLink, type PortalForm } from "@/lib/portal";

export const metadata: Metadata = { title: "خدمة العملاء", robots: { index: false, follow: false } };

const FORM_UI: Record<PortalForm, { path: string; label: string; icon: typeof Wrench; tone: string }> = {
  maintenance: { path: "request", label: "طلب صيانة", icon: Wrench, tone: "text-primary" },
  rating: { path: "rate", label: "تقييم الشقة", icon: ThumbsUp, tone: "text-success" },
  design: { path: "design", label: "طلب تصميم", icon: Palette, tone: "text-info" },
};

async function Content({ params }: { params: PageProps<"/c/[token]">["params"] }) {
  const { token } = await params;
  const [link, company] = await Promise.all([findLink(token), companyName()]);
  if (!link) return <PortalNotice company={company} title="الرابط غير صالح" text="هذا الرابط غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً من الشركة." />;
  const forms = (["maintenance", "rating", "design"] as const).filter((f) => link.forms.includes(f));
  if (forms.length === 1) redirect(`/c/${token}/${FORM_UI[forms[0]].path}`); // one form: open it directly
  const big = "flex min-h-32 flex-col items-center justify-center gap-3 rounded-2xl border-2 bg-card p-6 text-xl font-bold shadow-card hover:bg-muted";
  return (
    <PortalShell company={company}>
      <h1 className="mb-5 text-center text-xl font-bold">كيف نخدمك؟</h1>
      <div className="space-y-4">
        {forms.map((f) => {
          const ui = FORM_UI[f];
          return (
            <Link key={f} href={`/c/${token}/${ui.path}`} className={big}>
              <ui.icon className={`size-10 ${ui.tone}`} aria-hidden />
              {ui.label}
            </Link>
          );
        })}
      </div>
      {link.forms.includes("maintenance") && (
        <p className="mt-6 text-center">
          <Link href={`/c/${token}/track`} className="text-primary underline">
            تتبع طلب صيانة سابق
          </Link>
        </p>
      )}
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
