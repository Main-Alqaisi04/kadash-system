/* eslint-disable @next/next/no-html-link-for-pages -- file downloads, not pages */
"use client";

import { Download } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** ONE «تنزيل» button for every list page: PDF or Excel of what the page shows (the page's own filters are passed along). */
export function ExportMenu({ section, className, extra }: { section: string; className?: string; extra?: Record<string, string> }) {
  const sp = useSearchParams();
  const href = (format: "pdf" | "xlsx") => {
    const q = new URLSearchParams(sp.toString());
    q.set("section", section);
    for (const [k, v] of Object.entries(extra ?? {})) q.set(k, v);
    q.set("format", format);
    return `/api/export?${q}`;
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(buttonVariants({ variant: "outline" }), className)} aria-label="تنزيل">
        <Download className="size-5" />
        تنزيل
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem asChild className="h-11 text-base"><a href={href("xlsx")}>Excel</a></DropdownMenuItem>
        <DropdownMenuItem asChild className="h-11 text-base"><a href={href("pdf")} target="_blank" rel="noopener">PDF</a></DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
