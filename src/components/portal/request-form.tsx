"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Camera, CheckCircle2, DoorClosed, Droplets, Fan, PaintRoller, Wrench, Zap } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { submitRequestAction } from "@/app/c/actions";
import { BotFields } from "./bot-fields";
import { DetailsFields, detailsError, emptyDetails, type Details } from "./details-fields";
import { prepareImage } from "@/lib/image";

const typeIcon = (t: string) => (/ماء|سباك|تسريب/.test(t) ? Droplets : /كهرب/.test(t) ? Zap : /باب|نافذ|شباك|قفل/.test(t) ? DoorClosed : /تكييف|تبريد|مكيف/.test(t) ? Fan : /دهان|طلاء|بلاط|جبس/.test(t) ? PaintRoller : Wrench);

export function RequestForm({ token, projects, problemTypes, siteKey, fixed }: { token: string; projects: { id: string; name: string }[]; problemTypes: string[]; siteKey: string | null; fixed?: { projectId: string; projectName: string; number: string } | null }) {
  const [d, setD] = useState<Details>(fixed ? { ...emptyDetails, project: fixed.projectId, apartment: fixed.number } : emptyDetails);
  const [problem, setProblem] = useState("");
  const [desc, setDesc] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (ticket) {
    return (
      <div className="rounded-xl border bg-card p-6 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
        <h1 className="mt-3 text-xl font-bold">وصلنا طلبك</h1>
        <p className="mt-4 text-muted-foreground">رقم التذكرة</p>
        <p className="mt-1 text-4xl font-bold tracking-wide" dir="ltr" data-ticket-no>
          {ticket}
        </p>
        <p className="mt-4 text-muted-foreground">احتفظ بالرقم لتتبع الطلب برقم الهاتف الذي كتبته.</p>
        <Link href={`/c/${token}/track`} className={`${buttonVariants({ variant: "default" })} mt-5 w-full`}>
          تتبع الطلب
        </Link>
      </div>
    );
  }

  function submit(form: HTMLFormElement) {
    setError(null);
    const e = detailsError(d) ?? (!problem ? "اختر نوع العطل." : !desc.trim() ? "اكتب وصف العطل." : null);
    if (e) return setError(e);
    const fd = new FormData(form);
    fd.set("name", d.name);
    fd.set("phone", d.phone);
    fd.set("project", d.project);
    fd.set("apartment", d.apartment);
    fd.set("address", d.address);
    fd.set("problem", problem);
    fd.set("description", desc);
    fd.delete("photos");
    start(async () => {
      for (const f of files) {
        const p = await prepareImage(f);
        fd.append("photos", p.photo);
        fd.append("thumbs", p.thumb);
      }
      const res = await submitRequestAction(token, fd);
      if (!res.ok) return setError(res.error);
      setTicket(res.data!.ticketNo);
    });
  }

  return (
    <form
      className="relative space-y-5 rounded-xl border bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
    >
      <h1 className="text-xl font-bold">طلب صيانة</h1>
      <DetailsFields value={d} onChange={setD} projects={projects} fixed={fixed} />
      <div className="space-y-1.5">
        <span className="text-base font-medium">نوع العطل</span>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="نوع العطل">
          {problemTypes.map((t) => {
            const Icon = typeIcon(t);
            return (
              <button key={t} type="button" role="radio" aria-checked={problem === t} onClick={() => setProblem(t)} className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border-2 p-2 text-center text-base font-medium ${problem === t ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"}`}>
                <Icon className="size-7" aria-hidden />
                {t}
              </button>
            );
          })}
        </div>
      </div>
      <label className="block space-y-1.5">
        <span className="text-base font-medium">وصف العطل</span>
        <Textarea rows={4} aria-label="وصف العطل" value={desc} onChange={(e) => setDesc(e.target.value)} />
      </label>
      <div className="space-y-1.5">
        <span className="text-base font-medium">صور (اختياري، حتى 5)</span>
        <label className="flex h-12 cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 text-base text-muted-foreground hover:bg-muted">
          <Camera className="size-5" />
          <span className="truncate">{files.length ? `${files.length} صور` : "التقاط أو اختيار صور"}</span>
          <input type="file" accept="image/*" multiple aria-label="صور العطل" className="sr-only" onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))} />
        </label>
      </div>
      <BotFields siteKey={siteKey} />
      {error && (
        <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">
          {error}
        </p>
      )}
      <Button type="submit" variant="success" className="w-full" disabled={pending}>
        {pending ? "جارٍ الإرسال…" : "إرسال الطلب"}
      </Button>
    </form>
  );
}
