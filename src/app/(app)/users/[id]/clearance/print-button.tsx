"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  return (
    <Button type="button" variant="success" onClick={() => window.print()}>
      <Printer className="size-5" />
      طباعة
    </Button>
  );
}
