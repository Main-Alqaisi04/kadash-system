/* eslint-disable jsx-a11y/alt-text -- react-pdf Image, not an <img> */
import "server-only";
import path from "node:path";
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

/**
 * "إستلام عهدة": one receipt per holder (person / contractor / warehouse) per project,
 * in the layout of the company's paper form. The company name comes from settings (decision 64).
 */

const FONT_DIR = path.join(process.cwd(), "src", "assets", "fonts");
let registered = false;
function registerFonts() {
  if (registered) return;
  Font.register({
    family: "Plex",
    fonts: [
      { src: path.join(FONT_DIR, "IBMPlexSansArabic-Regular.ttf") },
      { src: path.join(FONT_DIR, "IBMPlexSansArabic-Bold.ttf"), fontWeight: 700 },
    ],
  });
  // Arabic words must never be split with hyphens.
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}

export type ReceiptLine = { name: string; qty: string; unit: string; condition: string };
export type Receipt = {
  holderName: string;
  roleName: string;
  projectName: string | null;
  lines: ReceiptLine[];
  /** set on the receipt of one handover (سند التسليم) */
  docNo?: string;
  fromName?: string;
};

const BORDER = "#9aa3ae";
const s = StyleSheet.create({
  page: { fontFamily: "Plex", fontSize: 10.5, paddingTop: 28, paddingBottom: 44, paddingHorizontal: 30, color: "#111827" },
  company: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", borderBottomWidth: 1.5, borderColor: "#1f2937", paddingBottom: 6 },
  companyAr: { fontSize: 14, fontWeight: 700, textAlign: "right" },
  companyEn: { fontSize: 11, fontWeight: 700, textAlign: "left" },
  title: { fontSize: 17, fontWeight: 700, textAlign: "center", marginTop: 12, marginBottom: 10 },
  infoRow: { flexDirection: "row-reverse", justifyContent: "space-between", marginBottom: 4 },
  info: { textAlign: "right" },
  label: { color: "#4b5563" },
  section: { fontSize: 11, fontWeight: 700, textAlign: "right", marginTop: 8, marginBottom: 4 },
  table: { borderWidth: 1, borderColor: BORDER },
  row: { flexDirection: "row-reverse", borderBottomWidth: 1, borderColor: BORDER, minHeight: 20 },
  head: { backgroundColor: "#e5e7eb", fontWeight: 700 },
  cell: { paddingVertical: 3, paddingHorizontal: 4, borderLeftWidth: 1, borderColor: BORDER, textAlign: "right" },
  sign: { flexDirection: "row-reverse", justifyContent: "space-between", marginTop: 28 },
  signBox: { width: "42%", borderTopWidth: 1, borderColor: "#1f2937", paddingTop: 4, textAlign: "center" },
  footer: { position: "absolute", bottom: 18, left: 30, right: 30, flexDirection: "row-reverse", justifyContent: "space-between", fontSize: 8.5, color: "#6b7280" },
});

const COLS = [
  { key: "n", title: "الرقم", width: "8%" },
  { key: "name", title: "الوصف", width: "52%" },
  { key: "qty", title: "الكمية", width: "12%" },
  { key: "unit", title: "الوحدة", width: "12%" },
  { key: "condition", title: "الحالة", width: "16%" },
] as const;

function ReceiptPage({ r, company, date }: { r: Receipt; company: { ar: string; en: string; logo?: string | null }; date: string }) {
  return (
    <Page size="A4" style={s.page}>
      {(company.ar || company.en || company.logo) && (
        <View style={s.company} fixed>
          {company.logo ? <Image src={company.logo} style={{ height: 28, maxWidth: 90, objectFit: "contain" }} /> : null}
          <Text style={s.companyAr}>{company.ar}</Text>
          <Text style={s.companyEn}>{company.en}</Text>
        </View>
      )}
      <Text style={s.title}>إستلام عهدة</Text>
      <View style={s.infoRow}>
        <Text style={s.info}>
          <Text style={s.label}>مسؤول العهدة: </Text>
          {r.holderName}
          {r.roleName ? ` — ${r.roleName}` : ""}
        </Text>
        <Text style={s.info}>
          <Text style={s.label}>التاريخ: </Text>
          {date}
        </Text>
      </View>
      {r.docNo && (
        <View style={s.infoRow}>
          <Text style={s.info}>
            <Text style={s.label}>رقم السند: </Text>
            {r.docNo}
          </Text>
          <Text style={s.info}>
            <Text style={s.label}>المسلِّم: </Text>
            {r.fromName || "—"}
          </Text>
        </View>
      )}
      <View style={s.infoRow}>
        <Text style={s.info}>
          <Text style={s.label}>المشروع: </Text>
          {r.projectName ?? "—"}
        </Text>
        <Text style={s.info}>
          <Text style={s.label}>عدد البنود: </Text>
          {r.lines.length}
        </Text>
      </View>

      <Text style={s.section}>بيانات العهدة</Text>
      <View style={s.table}>
        <View style={[s.row, s.head]} fixed>
          {COLS.map((c, i) => (
            <Text key={c.key} style={[s.cell, { width: c.width }, i === COLS.length - 1 ? { borderLeftWidth: 0 } : {}]}>
              {c.title}
            </Text>
          ))}
        </View>
        {r.lines.map((l, idx) => (
          <View key={idx} style={s.row} wrap={false}>
            {[String(idx + 1), l.name, l.qty, l.unit, l.condition].map((v, i) => (
              <Text key={i} style={[s.cell, { width: COLS[i].width }, i === COLS.length - 1 ? { borderLeftWidth: 0 } : {}]}>
                {v}
              </Text>
            ))}
          </View>
        ))}
      </View>

      <View style={s.sign} wrap={false}>
        <Text style={s.signBox}>توقيع المستلم: {r.holderName}</Text>
        <Text style={s.signBox}>توقيع المسلِّم{r.fromName ? `: ${r.fromName}` : ""}</Text>
      </View>

      <View style={s.footer} fixed>
        <Text>
          {r.holderName}
          {r.projectName ? ` · ${r.projectName}` : ""}
        </Text>
        <Text render={({ pageNumber, totalPages }) => `صفحة ${pageNumber} من ${totalPages}`} />
      </View>
    </Page>
  );
}

export function CustodyReceiptDocument({ receipts, company, date }: { receipts: Receipt[]; company: { ar: string; en: string; logo?: string | null }; date: string }) {
  registerFonts();
  return (
    <Document title="إستلام عهدة" language="ar" creator="ops-system">
      {receipts.map((r, i) => (
        <ReceiptPage key={i} r={r} company={company} date={date} />
      ))}
    </Document>
  );
}
