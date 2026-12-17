import { WhatsAppButton } from "@/components/common/whatsapp-button";
import { TILES } from "@/lib/dashboard/tiles";
import { getDashNumbers } from "@/lib/data/dashboard-v3";
import { formatDate } from "@/lib/format";

/** «الملخص عبر واتساب»: the same numbers as the dashboard tiles, short, one line each (only what is not zero, plus a calm closing line). */
export async function WaSummary() {
  const n = await getDashNumbers();
  const EMOJI: Record<string, string> = { shortages: "📦", transit: "🚚", newRequests: "📝", urgentMaintenance: "🔧", newRatings: "⭐", maintRequests: "🛠️", lateMaintenance: "⏰", lowStock: "📉", newUsers: "👤", todayTransfers: "🔄", oldCustody: "🗂️", openReports: "⚠️", newItems: "🆕" };
  const lines = TILES.map((t) => ({ t, v: t.value(n) })).filter((x) => x.v > 0).map((x) => `${EMOJI[x.t.key] ?? "•"} ${x.t.label}: ${x.v}`);
  const text = [`*ملخص العمليات*`, `📅 ${formatDate(new Date())}`, "", ...(lines.length ? lines : ["✅ لا شيء ينتظر إجراءً الآن"])].join("\n");
  return <WhatsAppButton text={text} label="الملخص عبر واتساب" />;
}
