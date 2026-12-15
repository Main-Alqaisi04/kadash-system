"use client";

import { useEffect } from "react";

export type FontSize = "normal" | "large" | "xlarge";

export function applyFontSize(size: FontSize) {
  const c = document.documentElement.classList;
  c.toggle("font-large", size === "large");
  c.toggle("font-xlarge", size === "xlarge");
  try {
    localStorage.setItem("ops-font-size", size);
  } catch {}
  window.dispatchEvent(new Event("ops-font-change"));
}

/** Brings the font size saved on the account to this device (a new phone gets the same size without choosing again). */
export function FontSync({ size }: { size: FontSize }) {
  useEffect(() => {
    applyFontSize(size);
  }, [size]);
  return null;
}
