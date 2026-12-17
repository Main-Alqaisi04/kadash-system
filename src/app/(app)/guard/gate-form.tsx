"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PhotoField } from "@/components/common/photo-field";
import { Field } from "@/components/common/form-sheet";
import { selectClass } from "@/components/custody/line-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { prepareImage } from "@/lib/image";
import { useAction } from "@/lib/use-action";
import { logSiteAction } from "./actions";

export function GateForm({ direction, projects }: { direction: "in" | "out"; projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pending, run] = useAction();
  const [project, setProject] = useState(projects[0]?.id ?? "");
  const [subject, setSubject] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  return (
    <form className="space-y-3 rounded-xl border bg-card p-4" onSubmit={(e) => {
      e.preventDefault();
      run(async () => {
        const fd = new FormData();
        fd.set("project", project); fd.set("direction", direction); fd.set("subject", subject); fd.set("note", note);
        if (photo) { const p = await prepareImage(photo); fd.set("photo", p.photo); fd.set("thumb", p.thumb); }
        const r = await logSiteAction(fd);
        if (r.ok) { setSubject(""); setNote(""); setPhoto(null); router.replace("/guard"); }
        return r;
      }, direction === "in" ? "سُجّل الدخول ✓" : "سُجّل الخروج ✓");
    }}>
      <h2 className="text-lg font-bold">{direction === "in" ? "دخول إلى الموقع" : "خروج من الموقع"}</h2>
      {projects.length > 1 && (
        <Field label="المشروع">
          <select className={selectClass} aria-label="المشروع" value={project} onChange={(e) => setProject(e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </Field>
      )}
      <Field label="ما الذي دخل / خرج؟"><Input aria-label="الوصف" placeholder="مثال: شاحنة بلاط، سيارة المقاول" value={subject} onChange={(e) => setSubject(e.target.value)} required /></Field>
      <Field label="ملاحظة (اختياري)"><Input aria-label="ملاحظة" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <PhotoField file={photo} onChange={setPhoto} label="صورة اللوحة أو الحمولة (اختياري)" />
      <Button type="submit" variant="success" size="block" disabled={pending || !subject.trim()}>{direction === "in" ? "تسجيل الدخول" : "تسجيل الخروج"}</Button>
    </form>
  );
}
