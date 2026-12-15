"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Warehouse } from "lucide-react";
import { rememberChoiceAction } from "@/lib/choice-actions";
import { cn } from "@/lib/utils";

type W = { id: string; name: string; kind: "main" | "project" };

/** R1-C.16: every warehouse screen says WHICH warehouse it works on; with several, big tiles switch between them. */
export function WarehouseSwitch({ all, currentId }: { all: W[]; currentId: string }) {
  const path = usePathname();
  useEffect(() => {
    void rememberChoiceAction("warehouse", currentId);
  }, [currentId]);
  const current = all.find((w) => w.id === currentId);
  return (
    <nav aria-label="المستودع" className="mb-4">
      {all.length > 1 ? (
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {all.map((w) => (
            <li key={w.id} className="shrink-0">
              <Link
                href={`${path}?w=${w.id}`}
                aria-current={w.id === currentId ? "page" : undefined}
                className={cn(
                  "flex min-h-12 items-center gap-2 rounded-lg border px-4 font-bold",
                  w.id === currentId ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted/50",
                )}
              >
                <Warehouse className="size-5" aria-hidden />
                {w.name}
                <span className="text-xs font-normal opacity-80">{w.kind === "main" ? "رئيسي" : "مشروع"}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 font-bold">
          <Warehouse className="size-5 text-muted-foreground" aria-hidden />
          {current?.name}
        </p>
      )}
    </nav>
  );
}
