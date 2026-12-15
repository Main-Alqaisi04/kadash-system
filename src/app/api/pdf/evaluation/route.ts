import { pdfLogo } from "@/lib/branding";
import { createElement } from "react";
import { connection, NextResponse, type NextRequest } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { getCurrentUser } from "@/lib/auth";
import { getEvaluation, listCycles, listEvaluations } from "@/lib/data/evaluations";
import { COLOR_LABEL, EVAL_STATUS_UI, STAGE_LABEL, STAGE_ORDER, scaleMax, scoreText } from "@/lib/evaluations";
import { formatDate } from "@/lib/format";
import { EvaluationReport, type Report } from "@/lib/pdf/evaluation-report";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f-]{36}$/i;

/** GET /api/pdf/evaluation?cycle=<id>. Runs as the signed-in user: RLS limits a manager to his team. */
export async function GET(req: NextRequest) {
  await connection();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "انتهت الجلسة" }, { status: 401 });
  if (!user.isAdmin && !user.permissions.has("evaluations.export")) return NextResponse.json({ error: "لا تملك صلاحية التصدير" }, { status: 403 });
  const id = req.nextUrl.searchParams.get("cycle");
  if (!id || !UUID.test(id)) return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });

  const [cycles, rows] = await Promise.all([listCycles(), listEvaluations({ cycleId: id })]);
  const cycle = cycles.find((c) => c.id === id);
  if (!cycle || !rows.length) return NextResponse.json({ error: "لا توجد نتائج لهذه الدورة" }, { status: 404 });
  rows.sort((a, b) => a.employeeName.localeCompare(b.employeeName, "ar"));

  const supabase = await createClient();
  const { data: setting } = await supabase.from("settings").select("value").eq("key", "company").maybeSingle();
  const company = (setting?.value ?? {}) as { name_ar?: string; name_en?: string };
  const detail = await getEvaluation(rows[0].id);
  const labels = new Map((detail?.template.criteria ?? []).map((c) => [c.id, c.label]));

  const report: Report = {
    company: { ar: company.name_ar ?? "", en: company.name_en ?? "", logo: await pdfLogo() },
    title: `نتائج التقييم: ${cycle.name}`,
    period: `${formatDate(cycle.startsOn)} – ${formatDate(cycle.endsOn)}`,
    date: formatDate(new Date()),
    stageLabels: STAGE_ORDER.map((k) => STAGE_LABEL[k]),
    people: rows.map((e) => ({
      name: e.employeeName,
      evaluator: e.evaluatorName ?? "—",
      status: EVAL_STATUS_UI[e.status].label,
      final: e.finalScore == null ? "—" : scoreText(e.finalScore, e.scale),
      finalColor: e.finalColor ?? "none",
      finalLabel: e.finalColor ? COLOR_LABEL[e.finalColor] : "",
      cells: STAGE_ORDER.map((k) => {
        const st = e.stages.find((x) => x.stage === k);
        return st ? String(st.score) : "—";
      }),
      stages: e.stages.map((st) => ({
        label: STAGE_LABEL[st.stage],
        score: scoreText(st.score, e.scale),
        color: st.color,
        colorLabel: COLOR_LABEL[st.color],
        by: `${st.byName ?? ""} · ${formatDate(st.submittedAt)}`,
        comment: st.comment,
        items: Object.entries(st.scores).map(([cid, v]) => ({ label: labels.get(cid) ?? "بند", value: `${v} / ${scaleMax(e.scale)}` })),
      })),
    })),
  };
  const doc = createElement(EvaluationReport, { report }) as unknown as React.ReactElement<DocumentProps>;
  const pdf = await renderToBuffer(doc);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent("evaluation-" + cycle.name)}.pdf`,
      "Cache-Control": "private, no-store",
    },
  });
}
