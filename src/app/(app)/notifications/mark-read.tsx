"use client";

import { Button } from "@/components/ui/button";
import { markNotificationsReadAction } from "@/app/(app)/custody/actions";
import { useAction } from "@/lib/use-action";

export function MarkRead() {
  const [pending, run] = useAction();
  return (
    <Button variant="outline" disabled={pending} onClick={() => run(markNotificationsReadAction, "تم تعليم الكل كمقروء.")}>
      تعليم الكل كمقروء
    </Button>
  );
}
