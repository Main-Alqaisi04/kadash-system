"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { ROOT_PATHS, SCREENS } from "@/lib/nav";

const KNOWN = new Set<string>(SCREENS.map((s) => s.href));

/** The screen above this one: drop path segments until one is a known screen, else the home screen. */
function parentOf(pathname: string, home: string): string {
  const parts = pathname.split("/").filter(Boolean);
  while (parts.length > 1) {
    parts.pop();
    const p = "/" + parts.join("/");
    if (KNOWN.has(p)) return p;
  }
  return home;
}

/**
 * «رجوع» at the top of every page except the landing screens. It goes back to the screen the user came from (like the
 * browser back); with no previous in-app screen (opened from a notification or a link) it goes to the parent screen, then home.
 */
export function BackBar({ homeHref }: { homeHref: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const moves = useRef(-1); // in-app page changes since this tab loaded (the first render is not a move)
  useEffect(() => {
    moves.current += 1;
  }, [pathname]);
  if (ROOT_PATHS.includes(pathname)) return null;
  return (
    <button
      type="button"
      onClick={() => (moves.current > 0 ? router.back() : router.push(parentOf(pathname, homeHref)))}
      className="mb-3 inline-flex h-10 items-center gap-2 rounded-lg border bg-card px-3 text-[15px] font-medium text-foreground shadow-card hover:bg-muted"
    >
      <ArrowRight className="size-5" />
      رجوع
    </button>
  );
}
