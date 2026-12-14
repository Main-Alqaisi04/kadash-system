import "server-only";
import path from "node:path";
import { Document, Font, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

const FONT_DIR = path.join(process.cwd(), "src", "assets", "fonts");
let registered = false;
function registerFonts() {
  if (registered) return;
  Font.register({ family: "Plex", fonts: [{ src: path.join(FONT_DIR, "IBMPlexSansArabic-Regular.ttf") }, { src: path.join(FONT_DIR, "IBMPlexSansArabic-Bold.ttf"), fontWeight: 700 }] });
  Font.registerHyphenationCallback((w) => [w]);
  registered = true;
}

export type HistoryPdf = { company: string; title: string; date: string; rows: { kind: string; ref: string; title: string; closed: string; detail: string }[] };
const B = "#9aa3ae";
const s = StyleSheet.create({
  page: { fontFamily: "Plex", fontSize: 10, padding: 28, color: "#111827" },
  head: { borderBottomWidth: 1.5, borderColor: "#1f2937", paddingBottom: 6, textAlign: "right", fontWeight: 700, fontSize: 13 },
  title: { fontSize: 16, fontWeight: 700, textAlign: "center", marginTop: 10 },
  sub: { textAlign: "center", color: "#4b5563", marginBottom: 8 },
  row: { flexDirection: "row-reverse", borderBottomWidth: 1, borderColor: B },
  table: { borderWidth: 1, borderColor: B },
  th: { backgroundColor: "#e5e7eb", fontWeight: 700 },
  c: { padding: 3, borderLeftWidth: 1, borderColor: B, textAlign: "right" },
});
const W = ["14%", "16%", "18%", "14%", "38%"];

export function HistoryList({ data }: { data: HistoryPdf }) {
  registerFonts();
  const cols = (r: HistoryPdf["rows"][number] | null) =>
    (r ? [r.kind, r.ref, r.title, r.closed, r.detail] : ["النوع", "الرقم", "الوصف", "تاريخ الإغلاق", "التفاصيل"]);
  return (
    <Document title={data.title}>
      <Page size="A4" style={s.page}>
        <Text style={s.head}>{data.company}</Text>
        <Text style={s.title}>{data.title}</Text>
        <Text style={s.sub}>{data.date}</Text>
        <View style={s.table}>
          <View style={[s.row, s.th]} fixed>{cols(null).map((t, i) => <Text key={i} style={[s.c, { width: W[i] }]}>{t}</Text>)}</View>
          {data.rows.map((r, n) => (
            <View key={n} style={s.row} wrap={false}>{cols(r).map((t, i) => <Text key={i} style={[s.c, { width: W[i] }]}>{t}</Text>)}</View>
          ))}
        </View>
      </Page>
    </Document>
  );
}
