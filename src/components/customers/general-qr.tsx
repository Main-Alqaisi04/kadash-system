"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";

/** R1B 10: the general portal link (customer picks project and apartment) as a printable QR. No new logic: it encodes the same link. */
export function GeneralQr({ url, company }: { url: string; company?: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toString(url, { type: "svg", margin: 1, width: 260, errorCorrectionLevel: "M" }).then((s) => live && setSvg(s));
    return () => { live = false; };
  }, [url]);
  if (!svg) return null;
  return (
    <div className="space-y-2">
      <section className="qr-general rounded-xl border bg-white p-4 text-center text-black">
        {company && <p className="text-lg font-bold">{company}</p>}
        <div className="mx-auto my-2 w-56 [&>svg]:h-auto [&>svg]:w-full" role="img" aria-label="رمز الرابط العام" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="text-lg">امسح الرمز لتقييم شقتك أو لطلب صيانة</p>
      </section>
      <Button type="button" variant="outline" onClick={() => window.print()}><Printer className="size-5" />طباعة QR العام</Button>
      <style>{`@media print{body *{visibility:hidden}.qr-general,.qr-general *{visibility:visible}.qr-general{position:absolute;inset:0;border:none;padding-top:12vh}@page{size:A5;margin:10mm}}`}</style>
    </div>
  );
}
