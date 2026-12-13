"use client";

import { ThemeProvider } from "next-themes";
import { Direction } from "radix-ui";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    // Radix components (tabs, select, menus) default to LTR without this.
    <Direction.Provider dir="rtl">
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        <TooltipProvider delayDuration={300}>
          {children}
          {/* DESIGN.md: toasts at the top, 4 seconds */}
          <Toaster
            position="top-center"
            dir="rtl"
            duration={4000}
            richColors
            closeButton
          />
        </TooltipProvider>
      </ThemeProvider>
    </Direction.Provider>
  );
}
