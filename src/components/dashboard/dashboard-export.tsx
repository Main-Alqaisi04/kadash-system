/* eslint-disable @next/next/no-html-link-for-pages -- file downloads, not pages */
"use client";

import { Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SECTION_TITLES } from "@/lib/export-titles";

/** ONE «تنزيل» button on the dashboard: today's summary, or (admin) everything: one Excel sheet per section, or one PDF per section. */
export function DashboardExport({ admin }: { admin: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={buttonVariants({ variant: "success" })} aria-label="تنزيل">
        <Download className="size-5" />
        تنزيل
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>ملخص اللوحة</DropdownMenuLabel>
        <DropdownMenuItem asChild className="h-11 text-base"><a href="/api/dashboard/export?format=xlsx">Excel</a></DropdownMenuItem>
        <DropdownMenuItem asChild className="h-11 text-base"><a href="/api/dashboard/export?format=pdf" target="_blank" rel="noopener">PDF</a></DropdownMenuItem>
        {admin && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>كل الأقسام</DropdownMenuLabel>
            <DropdownMenuItem asChild className="h-11 text-base"><a href="/api/export?section=all&format=xlsx">تنزيل الكل (Excel، ورقة لكل قسم)</a></DropdownMenuItem>
            <DropdownMenuLabel className="text-xs text-muted-foreground">PDF لكل قسم</DropdownMenuLabel>
            {SECTION_TITLES.map(([k, t]) => (
              <DropdownMenuItem key={k} asChild className="h-10 text-base"><a href={`/api/export?section=${k}&format=pdf`} target="_blank" rel="noopener">{t}</a></DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
