"use client";

import { toast } from "sonner";

/** Copy text. On plain http the clipboard API is blocked, so fall back to a hidden textarea + execCommand, then to the share sheet. */
export async function copyText(text: string, done = "تم النسخ ✓") {
  try {
    await navigator.clipboard.writeText(text);
    return void toast.success(done);
  } catch {
    /* try the fallbacks */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    ta.remove();
    if (ok) return void toast.success(done);
  } catch {
    /* fall through */
  }
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ text });
      return;
    } catch {
      /* cancelled */
    }
  }
  toast.error("تعذّر النسخ. اضغط مطولاً على الرابط وانسخه، أو أرسله عبر واتساب.");
}
