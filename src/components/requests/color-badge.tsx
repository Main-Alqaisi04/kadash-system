import { StatusBadge } from "@/components/common/status-badge";
import { COLOR_UI, type RequestColor } from "@/lib/ui-labels";

/** The consumption color: always a word next to the dot (never color alone). */
export function ColorBadge({ color, pct }: { color: RequestColor; pct?: number | null }) {
  const ui = COLOR_UI[color];
  return (
    <StatusBadge tone={ui.tone}>
      {ui.label}
      {pct != null && ` · ${Math.round(pct)}%`}
    </StatusBadge>
  );
}
