"use client";

import { toast } from "sonner";

export async function copyText(text: string, done = "تم النسخ ✓") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("لم يتم النسخ. انسخ النص يدوياً.");
  }
}
