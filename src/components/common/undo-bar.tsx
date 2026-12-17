"use client";

import { useEffect } from "react";
import { Check } from "lucide-react";

/** FIXES_R1 52: a small "تم ✓ … تراجع" bar for 5 seconds after an operation; no success screen. */
export function UndoBar({ message, onUndo, onClose, busy }: { message: string; onUndo: () => void; onClose: () => void; busy?: boolean }) {
  useEffect(() => {
    const t = setTimeout(onClose, 5000);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-success px-4 py-3 text-white shadow-lg md:bottom-6">
      <Check className="size-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 font-medium">{message}</span>
      <button type="button" disabled={busy} onClick={onUndo} className="h-10 shrink-0 rounded-lg bg-white/20 px-4 font-bold hover:bg-white/30 disabled:opacity-50">
        تراجع
      </button>
    </div>
  );
}
