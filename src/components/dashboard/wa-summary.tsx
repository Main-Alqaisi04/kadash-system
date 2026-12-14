import { WhatsAppButton } from "@/components/common/whatsapp-button";
import { getKpis } from "@/lib/data/kpis";
import { formatDate } from "@/lib/format";

/** «ملخص اللوحة عبر واتساب»: today's top numbers as text. */
export async function WaSummary() {
  const k = await getKpis();
  const text = [
    `ملخص العمليات - ${formatDate(new Date())}`,
    `الطلبات المعلقة: ${k.pending}`,
    `الحالات الحرجة: ${k.critical}`,
    `مهام الصيانة الجارية: ${k.maintenance}`,
    `بانتظار الاعتماد: ${k.approvals}`,
    `رضا الزبائن: ${k.satisfiedPct == null ? "—" : k.satisfiedPct + "%"}`,
  ].join("\n");
  return <WhatsAppButton text={text} label="الملخص عبر واتساب" />;
}
