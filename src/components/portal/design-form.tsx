"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Camera, CheckCircle2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { submitDesignAction } from "@/app/c/actions";
import { prepareImage } from "@/lib/image";
import { BotFields } from "./bot-fields";
import { DetailsFields, detailsError, emptyDetails, placeFields, type Details } from "./details-fields";

/** طلب تصميم: name, phone, project (or «أخرى» + address), apartment, area, map link, description, photos. */
export function DesignForm({ token, projects, siteKey, fixed }: { token: string; projects: { id: string; name: string }[]; siteKey: string | null; fixed?: { projectId: string; projectName: string; number: string } | null }) {
  const [d, setD] = useState<Details>(fixed ? { ...emptyDetails, project: fixed.projectId, apartment: fixed.number } : emptyDetails);
  const [area, setArea] = useState("");
  const [desc, setDesc] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [no, setNo] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (no) {
    return (
      <div className="rounded-xl border bg-card p-6 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
        <h1 className="mt-3 text-xl font-bold">وصلنا طلب التصميم</h1>
        <p className="mt-4 text-muted-foreground">رقم الطلب</p>
        <p className="mt-1 text-3xl font-bold tracking-wide" dir="ltr" data-request-no>{no}</p>
        <p className="mt-4 text-muted-foreground">سيتواصل معك فريق التصميم قريباً.</p>
        <Link href={`/c/${token}`} className={`${buttonVariants({ variant: "outline" })} mt-5 w-full`}>الرئيسية</Link>
      </div>
    );
  }

  function submit(form: HTMLFormElement) {
    setError(null);
    const e = detailsError(d) ?? (!desc.trim() ? "اكتب وصف ما تريده." : area.trim() && !(Number(area.replace(",", ".")) > 0) ? "المساحة رقم أكبر من صفر." : null);
    if (e) return setError(e);
    const fd = new FormData(form);
    placeFields(fd, d);
    fd.set("area", area);
    fd.set("description", desc);
    fd.delete("photos");
    start(async () => {
      for (const f of files) {
        const p = await prepareImage(f);
        fd.append("photos", p.photo);
        fd.append("thumbs", p.thumb);
      }
      const res = await submitDesignAction(token, fd);
      if (!res.ok) return setError(res.error);
      setNo(res.data!.requestNo);
    });
  }

  return (
    <form className="relative space-y-5 rounded-xl border bg-card p-5" onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget); }}>
      <h1 className="text-xl font-bold">طلب تصميم</h1>
      <DetailsFields value={d} onChange={setD} projects={projects} fixed={fixed} />
      <label className="block space-y-1.5">
        <span className="text-base font-medium">المساحة بالمتر المربع (اختياري)</span>
        <Input inputMode="decimal" dir="ltr" className="text-start" aria-label="المساحة" value={area} onChange={(e) => setArea(e.target.value)} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-base font-medium">ماذا تريد؟</span>
        <Textarea rows={4} aria-label="وصف الطلب" value={desc} onChange={(e) => setDesc(e.target.value)} />
      </label>
      <div className="space-y-1.5">
        <span className="text-base font-medium">صور (اختياري، حتى 5)</span>
        <label className="flex h-12 cursor-pointer items-center gap-2 rounded-md border border-dashed px-3 text-base text-muted-foreground hover:bg-muted">
          <Camera className="size-5" />
          <span className="truncate">{files.length ? `${files.length} صور` : "التقاط أو اختيار صور"}</span>
          <input type="file" accept="image/*" multiple aria-label="صور" className="sr-only" onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))} />
        </label>
      </div>
      <BotFields siteKey={siteKey} />
      {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
      <Button type="submit" variant="success" className="w-full" disabled={pending}>{pending ? "جارٍ الإرسال…" : "إرسال الطلب"}</Button>
    </form>
  );
}
