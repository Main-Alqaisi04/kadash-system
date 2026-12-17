"use client";

import { useEffect } from "react";

export type FontSize = "small" | "normal" | "large" | "xlarge";

export function applyFontSize(size: FontSize) {
  const c = document.documentElement.classList;
  c.toggle("font-small", size === "small");
  c.toggle("font-large", size === "large");
  c.toggle("font-xlarge", size === "xlarge");
  try {
    localStorage.setItem("ops-font-size", size);
  } catch {}
  window.dispatchEvent(new Event("ops-font-change"));
}

export function applySun(on: boolean) {
  document.documentElement.classList.toggle("sun", on);
  try {
    localStorage.setItem("ops-sun", on ? "1" : "0");
  } catch {}
  window.dispatchEvent(new Event("ops-font-change"));
}

/** Brings the font size saved on the account to this device (a new phone gets the same size without choosing again). */
export function FontSync({ size, sun }: { size: FontSize; sun: boolean }) {
  useEffect(() => {
    applyFontSize(size);
    applySun(sun);
  }, [size, sun]);
  return null;
}
