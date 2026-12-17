"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintBar({ count, project }: { count: number; project: string }) {
  return (
    <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <p className="font-bold">{project}: {count} ملصق (صفحة A5 لكل شقة). الرابط دائم، اطبعه مرة واحدة.</p>
      <Button type="button" variant="success" onClick={() => window.print()}><Printer />طباعة الكل</Button>
    </div>
  );
}
