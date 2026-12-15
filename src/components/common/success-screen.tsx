"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Check } from "lucide-react";
import { useNotifications } from "@/components/shell/notification-center";
import { Button } from "@/components/ui/button";

/**
 * V3 R1-E.27: after every operation a big ✓ and a light sound. The only motion on the screen is the ✓ settling in,
 * which answers the person's tap (and is skipped when reduced motion is on).
 */
export function SuccessScreen({
  title,
  detail,
  actions,
}: {
  title: string;
  detail?: string;
  actions: { label: string; href?: string; onClick?: () => void; primary?: boolean }[];
}) {
  const { chime } = useNotifications();
  useEffect(() => {
    chime();
  }, [chime]);
  return (
    <div role="status" className="mx-auto flex max-w-md flex-col items-center gap-5 py-10 text-center">
      <span className="grid size-28 place-items-center rounded-full bg-success text-white motion-safe:animate-[pop_300ms_ease-out]" aria-hidden>
        <Check className="size-16" strokeWidth={3} />
      </span>
      <h2 className="text-2xl font-bold">{title}</h2>
      {detail && <p className="text-lg text-muted-foreground">{detail}</p>}
      <div className="flex w-full flex-col gap-3">
        {actions.map((a) =>
          a.href ? (
            <Button key={a.label} asChild size="block" variant={a.primary ? "success" : "outline"}>
              <Link href={a.href}>{a.label}</Link>
            </Button>
          ) : (
            <Button key={a.label} size="block" variant={a.primary ? "success" : "outline"} onClick={a.onClick}>
              {a.label}
            </Button>
          ),
        )}
      </div>
    </div>
  );
}
