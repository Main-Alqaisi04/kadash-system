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
const B = "#9aa3ae";
const s = StyleSheet.create({
  page: { fontFamily: "Plex", fontSize: 9, padding: 24, color: "#111827" },
  head: { borderBottomWidth: 1.5, borderColor: "#1f2937", paddingBottom: 6, textAlign: "right", fontWeight: 700, fontSize: 12 },
  title: { fontSize: 15, fontWeight: 700, textAlign: "center", marginTop: 8 },
  sub: { textAlign: "center", color: "#4b5563", marginBottom: 8 },
  row: { flexDirection: "row-reverse", borderBottomWidth: 1, borderColor: B },
  table: { borderWidth: 1, borderColor: B },
  th: { backgroundColor: "#e5e7eb", fontWeight: 700 },
  c: { padding: 3, borderLeftWidth: 1, borderColor: B, textAlign: "right" },
});

/** One generic landscape table for every list export (the columns share the width equally). */
export function TablePdf({ company, title, date, head, rows }: { company: string; title: string; date: string; head: string[]; rows: (string | number)[][] }) {
  registerFonts();
  const w = `${100 / head.length}%`;
  return (
    <Document title={title}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <Text style={s.head}>{company}</Text>
        <Text style={s.title}>{title}</Text>
        <Text style={s.sub}>{date}</Text>
        <View style={s.table}>
          <View style={[s.row, s.th]} fixed>{head.map((t, i) => <Text key={i} style={[s.c, { width: w }]}>{t}</Text>)}</View>
          {rows.map((r, n) => (
            <View key={n} style={s.row} wrap={false}>{r.map((t, i) => <Text key={i} style={[s.c, { width: w }]}>{String(t)}</Text>)}</View>
          ))}
        </View>
      </Page>
    </Document>
  );
}
