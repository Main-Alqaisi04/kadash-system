"use client";

import { useEffect } from "react";
import { westernDigits } from "@/lib/digits";

/** Rewrites Arabic-Indic digits to 0-9 as the user types in any numeric field (works with React controlled inputs). */
export function DigitsFix() {
  useEffect(() => {
    const onInput = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement) || (el.inputMode !== "numeric" && el.inputMode !== "decimal" && el.type !== "tel" && el.type !== "number")) return;
      if (el.type === "number") return; // the browser already refuses non-western digits there
      const fixed = westernDigits(el.value);
      if (fixed === el.value) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(el, fixed);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    document.addEventListener("input", onInput, true);
    return () => document.removeEventListener("input", onInput, true);
  }, []);
  return null;
}
