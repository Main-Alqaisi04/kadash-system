/* eslint-disable jsx-a11y/alt-text -- react-pdf Image, not an <img> */
import "server-only";
import path from "node:path";
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

/** Cycle report: a summary page, then one page per person with all four stages (never merged). Company name from settings. */

const FONT_DIR = path.join(process.cwd(), "src", "assets", "fonts");
let registered = false;
function registerFonts() {
  if (registered) return;
  Font.register({
    family: "Plex",
    fonts: [{ src: path.join(FONT_DIR, "IBMPlexSansArabic-Regular.ttf") }, { src: path.join(FONT_DIR, "IBMPlexSansArabic-Bold.ttf"), fontWeight: 700 }],
  });
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}

export type ReportStage = { label: string; score: string; color: string; colorLabel: string; by: string; comment: string | null; items: { label: string; value: string }[] };
export type ReportPerson = { name: string; evaluator: string; status: string; final: string; finalColor: string; finalLabel: string; stages: ReportStage[]; cells: string[] };
export type Report = { company: { ar: string; en: string; logo?: string | null }; title: string; period: string; date: string; stageLabels: string[]; people: ReportPerson[] };

const HEX: Record<string, string> = { green: "#16a34a", yellow: "#ca8a04", red: "#dc2626", none: "#6b7280" };
const BORDER = "#9aa3ae";
const s = StyleSheet.create({
  page: { fontFamily: "Plex", fontSize: 10.5, paddingTop: 28, paddingBottom: 44, paddingHorizontal: 30, color: "#111827" },
  company: { flexDirection: "row-reverse", justifyContent: "space-between", borderBottomWidth: 1.5, borderColor: "#1f2937", paddingBottom: 6 },
  companyAr: { fontSize: 14, fontWeight: 700, textAlign: "right" },
  companyEn: { fontSize: 11, fontWeight: 700, textAlign: "left" },
  title: { fontSize: 17, fontWeight: 700, textAlign: "center", marginTop: 12 },
  sub: { textAlign: "center", color: "#4b5563", marginBottom: 10, marginTop: 2 },
  row: { flexDirection: "row-reverse", borderBottomWidth: 1, borderColor: BORDER, minHeight: 20 },
  table: { borderWidth: 1, borderColor: BORDER, marginTop: 6 },
  head: { backgroundColor: "#e5e7eb", fontWeight: 700 },
  cell: { paddingVertical: 3, paddingHorizontal: 4, borderLeftWidth: 1, borderColor: BORDER, textAlign: "right" },
  box: { borderWidth: 1, borderColor: BORDER, padding: 8, marginTop: 8 },
  boxHead: { flexDirection: "row-reverse", justifyContent: "space-between", fontWeight: 700, marginBottom: 4 },
  right: { textAlign: "right" },
  footer: { position: "absolute", bottom: 18, left: 30, right: 30, flexDirection: "row-reverse", justifyContent: "space-between", fontSize: 8.5, color: "#6b7280" },
});

function Header({ r }: { r: Report }) {
  return (
    <>
      <View style={s.company}>
        {r.company.logo ? <Image src={r.company.logo} style={{ height: 28, maxWidth: 90, objectFit: "contain" }} /> : null}
        <Text style={s.companyAr}>{r.company.ar}</Text>
        <Text style={s.companyEn}>{r.company.en}</Text>
      </View>
      <Text style={s.title}>{r.title}</Text>
      <Text style={s.sub}>{r.period}</Text>
    </>
  );
}
const Footer = ({ r }: { r: Report }) => (
  <View style={s.footer} fixed>
    <Text>{r.date}</Text>
    <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
  </View>
);

export function EvaluationReport({ report }: { report: Report }) {
  registerFonts();
  const w = (100 - 24) / report.stageLabels.length;
  return (
    <Document title={report.title}>
      <Page size="A4" style={s.page}>
        <Header r={report} />
        <View style={s.table}>
          <View style={[s.row, s.head]}>
            <Text style={[s.cell, { width: "24%" }]}>الموظف</Text>
            {report.stageLabels.map((l) => (
              <Text key={l} style={[s.cell, { width: `${w}%` }]}>{l}</Text>
            ))}
            <Text style={[s.cell, { width: "12%" }]}>النهائية</Text>
          </View>
          {report.people.map((p) => (
            <View key={p.name} style={s.row} wrap={false}>
              <Text style={[s.cell, { width: "24%" }]}>{p.name}</Text>
              {p.cells.map((c, i) => (
                <Text key={i} style={[s.cell, { width: `${w}%` }]}>{c}</Text>
              ))}
              <Text style={[s.cell, { width: "12%", color: HEX[p.finalColor], fontWeight: 700 }]}>{p.final}</Text>
            </View>
          ))}
        </View>
        <Footer r={report} />
      </Page>
      {report.people.map((p) => (
        <Page key={p.name} size="A4" style={s.page}>
          <Header r={report} />
          <Text style={[s.right, { fontSize: 13, fontWeight: 700, marginBottom: 2 }]}>{p.name}</Text>
          <Text style={[s.right, { color: "#4b5563" }]}>المقيّم: {p.evaluator} · الحالة: {p.status}</Text>
          <Text style={[s.right, { marginTop: 4, fontWeight: 700, color: HEX[p.finalColor] }]}>النتيجة النهائية: {p.final} {p.finalLabel}</Text>
          {p.stages.map((st) => (
            <View key={st.label} style={s.box} wrap={false}>
              <View style={s.boxHead}>
                <Text>{st.label}</Text>
                <Text style={{ color: HEX[st.color] }}>{st.score} · {st.colorLabel}</Text>
              </View>
              <Text style={[s.right, { color: "#4b5563" }]}>{st.by}</Text>
              {st.items.map((it) => (
                <View key={it.label} style={{ flexDirection: "row-reverse", justifyContent: "space-between", marginTop: 2 }}>
                  <Text>{it.label}</Text>
                  <Text>{it.value}</Text>
                </View>
              ))}
              {st.comment && <Text style={[s.right, { marginTop: 4 }]}>ملاحظات: {st.comment}</Text>}
            </View>
          ))}
          <Footer r={report} />
        </Page>
      ))}
    </Document>
  );
}
