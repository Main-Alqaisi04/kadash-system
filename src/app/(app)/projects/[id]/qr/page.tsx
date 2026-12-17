import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireAdmin } from "@/lib/auth";
import { getProject } from "@/lib/data/projects";
import { companyName } from "@/lib/portal";
import { createClient } from "@/lib/supabase/server";
import { appBaseUrl } from "@/lib/app-url";
import { cleanForms, formsSentence } from "@/lib/portal-forms";
import { PrintBar, SheetTools } from "./print-bar";

export const metadata: Metadata = { title: "ملصقات QR للشقق" };

/** One sheet (A5) per apartment: company, apartment number, QR (permanent link), short text. The admin prints the whole project once. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ only?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const { only } = await searchParams;
  const project = await getProject(id);
  if (!project) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("project_qr", { p_project: id, p_rotate: null }); // reading never changes a link; «رمز جديد» is a button with a confirmation
  if (error) throw error;
  const all = (data ?? []) as { apartment_id: string; number: string; floor_number: number; building: string; token: string }[];
  const { data: tf } = await supabase.from("apartment_tokens").select("apartment_id, forms").in("apartment_id", all.map((r) => r.apartment_id));
  const formsOf = new Map((tf ?? []).map((t) => [t.apartment_id as string, cleanForms(t.forms)]));
  const rows = only ? all.filter((r) => r.apartment_id === only) : all;
  const h = await headers();
  const origin = appBaseUrl(`${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`);
  const company = await companyName();
  const sheets = await Promise.all(rows.map(async (r) => ({ ...r, svg: await QRCode.toString(`${origin}/c/${r.token}`, { type: "svg", margin: 1, width: 260, errorCorrectionLevel: "M" }) })));
  return (
    <div className="qr-sheets">
      <PrintBar count={sheets.length} project={project.name} back={only ? `/projects/${id}/qr` : undefined} projectId={id} forms={formsOf.get(sheets[0]?.apartment_id) ?? []} all={!only} />
      {sheets.map((r) => (
        <section key={r.apartment_id} className="qr-sheet">
          {company && <p className="qr-company">{company}</p>}
          <h1 className="qr-title">{project.name}</h1>
          <p className="qr-apt">شقة {r.number}</p>
          <div className="qr-code" dangerouslySetInnerHTML={{ __html: r.svg }} aria-label={`رمز الشقة ${r.number}`} />
          <p className="qr-text">{formsSentence(formsOf.get(r.apartment_id) ?? [])}</p>
          <SheetTools projectId={id} apartmentId={r.apartment_id} number={r.number} single={!!only} forms={formsOf.get(r.apartment_id) ?? []} />
        </section>
      ))}
      <style>{`
        .qr-sheets{display:grid;gap:16px}
        .qr-sheet{border:1px solid #ccc;border-radius:12px;padding:24px;text-align:center;background:#fff;color:#111;break-after:page;page-break-after:always}
        .qr-company{font-size:20px;font-weight:700}.qr-title{font-size:26px;font-weight:700;margin-top:6px}.qr-apt{font-size:44px;font-weight:800;margin:8px 0}
        .qr-code{width:260px;margin:0 auto}.qr-code svg{width:100%;height:auto}.qr-text{font-size:22px;margin-top:14px}
        @media print{body *{visibility:hidden}.qr-sheets,.qr-sheets *{visibility:visible}.qr-sheets{position:absolute;inset:0;display:block}.qr-sheet{border:none;border-radius:0;min-height:100vh;padding-top:12vh}.no-print{display:none!important}}
        @page{size:A5;margin:10mm}
      `}</style>
    </div>
  );
}
