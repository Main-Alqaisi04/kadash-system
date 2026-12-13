"use client";

import { ErrorState } from "@/components/common/states";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorState>
      <Button onClick={reset}>إعادة المحاولة</Button>
    </ErrorState>
  );
}
