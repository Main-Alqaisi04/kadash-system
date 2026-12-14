"use client";

import { Button } from "@/components/ui/button";
import { useAction } from "@/lib/use-action";
import { archiveHistoryAction } from "./actions";

export function ArchiveButton({ kind, id, on }: { kind: string; id: string; on: boolean }) {
  const [pending, run] = useAction();
  return (
    <Button variant="secondary" disabled={pending} onClick={() => run(() => archiveHistoryAction(kind, id, on), on ? "نُقلت إلى الأرشيف ✓" : "أُعيدت من الأرشيف ✓")}>
      {on ? "أرشفة" : "إلغاء الأرشفة"}
    </Button>
  );
}
