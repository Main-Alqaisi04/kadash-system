"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";

/** Arabic camera button + thumbnail (never the browser's English "Choose File / No file chosen"). */
export function PhotoField({ file, onChange, label = "صوّر أو اختر صورة", ariaLabel = "صورة" }: { file: File | null; onChange: (f: File | null) => void; label?: string; ariaLabel?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <div className="flex items-center gap-3">
      <input ref={ref} type="file" accept="image/*" capture="environment" aria-label={ariaLabel} className="sr-only" onChange={(e) => { onChange(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      <button type="button" onClick={() => ref.current?.click()} className="inline-flex h-12 items-center gap-2 rounded-lg border bg-card px-4 font-medium hover:bg-muted">
        <Camera className="size-5" aria-hidden />
        {file ? "تغيير الصورة" : label}
      </button>
      {url && (
        <span className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" className="size-12 rounded-lg border object-cover" />
          <button type="button" aria-label="حذف الصورة" onClick={() => onChange(null)} className="absolute -top-2 -end-2 grid size-6 place-items-center rounded-full bg-danger text-white">
            <X className="size-3.5" />
          </button>
        </span>
      )}
    </div>
  );
}
