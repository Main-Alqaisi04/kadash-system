"use client";

import { useState } from "react";
import Link from "next/link";
import { Undo2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { selectClass } from "@/components/custody/line-picker";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type SurplusLine = { itemName: string; unit: string; expected: number | null; received: number; returnedOk: number; greenPct: number; yellowPct: number };
export type SurplusRequest = { id: string; label: string; lines: SurplusLine[] };

/** "إرجاع فائض المواد إلى المستودع": shows الاستهلاك الفعلي المحسوب live (received − returned) in its colour. */
export function SurplusCard({ requests }: { requests: SurplusRequest[] }) {
  const [reqId, setReqId] = useState(requests[0]?.id ?? "");
  const [lineIdx, setLineIdx] = useState(0);
  const [qty, setQty] = useState("");
  const req = requests.find((r) => r.id === reqId);
  const line = req?.lines[lineIdx] ?? req?.lines[0];
  if (!req || !line) return <p className="text-muted-foreground">لا توجد طلبات مستلمة جارية للإرجاع.</p>;
  const consumed = Math.max(0, line.received - line.returnedOk - (Number(qty) || 0));
  const pct = line.expected ? (consumed / line.expected) * 100 : null;
  const color = pct == null ? "none" : pct <= line.greenPct ? "green" : pct <= line.yellowPct ? "yellow" : "red";
  const cls = { green: "border-success/40 bg-success/10 text-success", yellow: "border-warning/50 bg-warning/12 text-warning", red: "border-danger/40 bg-danger/10 text-danger", none: "bg-muted text-muted-foreground" }[color];
  const word = { green: "أخضر", yellow: "أصفر", red: "أحمر", none: "بدون قاعدة" }[color];
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label className="text-base">الطلب</Label>
        <select className={selectClass} aria-label="الطلب" value={reqId} onChange={(e) => { setReqId(e.target.value); setLineIdx(0); }}>
          {requests.map((r) => (
            <option key={r.id} value={r.id}>إرجاع فائض {r.label}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label className="text-base">المادة</Label>
        <select className={selectClass} aria-label="المادة" value={lineIdx} onChange={(e) => setLineIdx(Number(e.target.value))}>
          {req.lines.map((l, i) => (
            <option key={i} value={i}>{l.itemName}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label className="text-base">كمية مرتجعة ({line.unit})</Label>
        <Input type="number" inputMode="decimal" min={0} step="any" aria-label="كمية مرتجعة" value={qty} onChange={(e) => setQty(e.target.value)} />
      </div>
      <p className={cn("rounded-lg border p-3", cls)} aria-live="polite" data-color={color}>
        الاستهلاك الفعلي المحسوب:
        <br />
        <b>
          {formatNumber(consumed)} {line.unit} ({word})
        </b>
        {line.expected != null && <span className="block text-sm opacity-80">الحد المتوقع {formatNumber(line.expected)}</span>}
      </p>
      <Link href={`/requests/${req.id}`} className={buttonVariants({ variant: "outline", className: "w-full" })}>
        <Undo2 className="size-5" />
        تسجيل الإرجاع في الطلب
      </Link>
    </div>
  );
}
