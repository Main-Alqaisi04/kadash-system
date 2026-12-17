"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser } from "lucide-react";

/** A small drawing pad: the customer signs with a finger. `onChange` gets the PNG (or null when empty). */
export function SignaturePad({ onChange }: { onChange: (png: Blob | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#111";
  }, []);

  function pos(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * ref.current!.width, y: ((e.clientY - r.top) / r.height) * ref.current!.height };
  }
  function down(e: React.PointerEvent) {
    drawing.current = true;
    ref.current!.setPointerCapture(e.pointerId);
    const ctx = ref.current!.getContext("2d")!;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }
  function move(e: React.PointerEvent) {
    if (!drawing.current) return;
    const ctx = ref.current!.getContext("2d")!;
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (empty) setEmpty(false);
  }
  function up() {
    if (!drawing.current) return;
    drawing.current = false;
    ref.current!.toBlob((b) => onChange(b), "image/png");
  }
  function clear() {
    const c = ref.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setEmpty(true);
    onChange(null);
  }
  return (
    <div className="space-y-2">
      <canvas ref={ref} width={600} height={240} aria-label="توقيع الزبون" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="h-40 w-full touch-none rounded-lg border-2 border-dashed bg-white" />
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{empty ? "وقّع بإصبعك داخل المربع" : "تم التوقيع ✓"}</span>
        <button type="button" onClick={clear} className="inline-flex min-h-10 items-center gap-1 font-medium text-primary"><Eraser className="size-4" />مسح</button>
      </div>
    </div>
  );
}
