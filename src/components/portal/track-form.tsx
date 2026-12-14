"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trackAction, type TrackData } from "@/app/c/actions";
import { cn } from "@/lib/utils";

const STEPS = [
  { key: "new", label: "استُلم الطلب" },
  { key: "assigned", label: "أُسند لفني" },
  { key: "in_progress", label: "قيد التنفيذ" },
  { key: "done", label: "تمت الصيانة" },
];
const rank = (s: string) => (s === "closed" ? 3 : Math.max(0, STEPS.findIndex((x) => x.key === s)));

export function TrackForm({ token, initialNo = "" }: { token: string; initialNo?: string }) {
  const [no, setNo] = useState(initialNo);
  const [phone, setPhone] = useState("");
  const [data, setData] = useState<TrackData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function search() {
    setError(null);
    setData(null);
    if (!no.trim() || phone.replace(/\D/g, "").length < 7) return setError("اكتب رقم التذكرة ورقم الهاتف.");
    start(async () => {
      const res = await trackAction(token, no, phone);
      if (!res.ok) return setError(res.error);
      if (!res.data) return setError("لم نجد طلباً بهذه البيانات. تأكد من الرقم ومن الهاتف المكتوب في الطلب.");
      setData(res.data);
    });
  }

  return (
    <div className="space-y-4">
      <form
        className="space-y-4 rounded-xl border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <h1 className="text-xl font-bold">تتبع طلب الصيانة</h1>
        <label className="block space-y-1.5">
          <span className="text-base font-medium">رقم التذكرة</span>
          <Input dir="ltr" className="text-start" aria-label="رقم التذكرة" value={no} onChange={(e) => setNo(e.target.value)} placeholder="TKT-2026-00001" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-base font-medium">رقم الهاتف</span>
          <Input type="tel" inputMode="tel" dir="ltr" className="text-start" aria-label="رقم الهاتف" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "جارٍ البحث…" : "بحث"}
        </Button>
      </form>
      {data && (
        <section className="rounded-xl border bg-card p-5" data-track-status={data.status}>
          <p className="text-sm text-muted-foreground">{data.problem}</p>
          <ol className="mt-3 space-y-3">
            {STEPS.map((s, i) => {
              const on = i <= rank(data.status);
              return (
                <li key={s.key} className={cn("flex items-center gap-3 text-lg", on ? "font-bold" : "text-muted-foreground")}>
                  <span className={cn("grid size-8 place-items-center rounded-full border-2", on ? "border-success bg-success text-white" : "border-border")}>{on ? <Check className="size-5" aria-hidden /> : i + 1}</span>
                  {s.label}
                </li>
              );
            })}
          </ol>
          {data.ratingToken && (
            <Link href={`/f/${data.ratingToken}`} className={`${buttonVariants({ variant: "success" })} mt-5 w-full`}>
              قيّم الصيانة
            </Link>
          )}
        </section>
      )}
    </div>
  );
}
