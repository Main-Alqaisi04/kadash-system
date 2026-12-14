"use client";

import { useEffect } from "react";

/**
 * "عرض الهاتف" / "عرض سطح المكتب" (V2 A1). Desktop view gives the phone a 1100px-wide layout viewport,
 * so the desktop styles apply and the page can be pinched and zoomed.
 */
export function ViewModeApplier({ mode }: { mode: "mobile" | "desktop" }) {
  useEffect(() => {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "viewport";
      document.head.appendChild(meta);
    }
    meta.content =
      mode === "desktop"
        ? "width=1100, initial-scale=0.35, minimum-scale=0.25, maximum-scale=5, user-scalable=yes"
        : "width=device-width, initial-scale=1, viewport-fit=cover";
    document.documentElement.dataset.view = mode;
  }, [mode]);
  return null;
}
