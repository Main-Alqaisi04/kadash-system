"use client";

import { usePathname, useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { ROOT_PATHS } from "@/lib/nav";

/** رجوع للخطوة السابقة: at the top of every page except the landing screens (V2 A1). */
export function BackBar({ homeHref }: { homeHref: string }) {
  const pathname = usePathname();
  const router = useRouter();
  if (ROOT_PATHS.includes(pathname)) return null;
  return (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(homeHref))}
      className="mb-3 inline-flex h-10 items-center gap-2 rounded-lg border bg-card px-3 text-[15px] font-medium text-foreground shadow-card hover:bg-muted"
    >
      <ArrowRight className="size-5" />
      رجوع للخطوة السابقة
    </button>
  );
}
