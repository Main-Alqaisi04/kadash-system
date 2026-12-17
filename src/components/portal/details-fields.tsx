"use client";

import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/custody/line-picker";

/** project "other": the apartment is outside the company's projects (free name / address). */
export const OTHER_PROJECT = "other";
export type Details = { name: string; phone: string; project: string; apartment: string; address: string; other: string; location: string };
export const emptyDetails: Details = { name: "", phone: "", project: "", apartment: "", address: "", other: "", location: "" };

/** The fields every public form sends for the place: project id (empty for «أخرى»), the free text, the map link. */
export function placeFields(fd: FormData, d: Details) {
  fd.set("name", d.name);
  fd.set("phone", d.phone);
  fd.set("project", d.project === OTHER_PROJECT ? "" : d.project);
  fd.set("other", d.project === OTHER_PROJECT ? d.other : "");
  fd.set("apartment", d.apartment);
  fd.set("address", d.address);
  fd.set("location", d.location);
}

export function detailsError(d: Details): string | null {
  if (!d.name.trim()) return "اكتب اسمك.";
  if (d.phone.replace(/\D/g, "").length < 7) return "اكتب رقم هاتف صحيح.";
  if (!d.project) return "اختر المشروع.";
  if (d.project === OTHER_PROJECT) {
    if (!d.other.trim()) return "اكتب اسم المشروع أو العنوان.";
  } else if (!d.apartment.trim()) return "اكتب رقم الشقة.";
  if (d.location.trim() && !/^https?:\/\/\S{4,480}$/i.test(d.location.trim())) return "رابط الموقع غير صحيح. الصق الرابط كما نسخته من خرائط جوجل.";
  return null;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-base font-medium">{label}</span>
      {children}
    </label>
  );
}

/** Name, phone, project, apartment number and approximate address: the same on both forms. */
export function DetailsFields({ value, onChange, projects, fixed }: { value: Details; onChange: (d: Details) => void; projects: { id: string; name: string }[]; fixed?: { projectName: string; number: string } | null }) {
  const set = (p: Partial<Details>) => onChange({ ...value, ...p });
  return (
    <div className="space-y-4">
      <Row label="الاسم">
        <Input autoComplete="name" aria-label="الاسم" value={value.name} onChange={(e) => set({ name: e.target.value })} />
      </Row>
      <Row label="رقم الهاتف">
        <Input type="tel" inputMode="tel" autoComplete="tel" dir="ltr" className="text-start" aria-label="رقم الهاتف" value={value.phone} onChange={(e) => set({ phone: e.target.value })} />
      </Row>
      {fixed ? (
        <p className="rounded-lg bg-muted p-3 font-medium">{fixed.projectName} · شقة {fixed.number}</p>
      ) : (
        <>
      <Row label="المشروع">
        <select className={selectClass} aria-label="المشروع" value={value.project} onChange={(e) => set({ project: e.target.value })}>
          <option value="">اختر المشروع…</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value={OTHER_PROJECT}>أخرى</option>
        </select>
      </Row>
      {value.project === OTHER_PROJECT && (
        <Row label="اسم المشروع / العنوان">
          <Input aria-label="اسم المشروع أو العنوان" value={value.other} onChange={(e) => set({ other: e.target.value })} placeholder="مثال: عمارة النور، شارع الجامعة" />
        </Row>
      )}
      <Row label={value.project === OTHER_PROJECT ? "رقم الشقة (اختياري)" : "رقم الشقة"}>
        <Input inputMode="text" aria-label="رقم الشقة" value={value.apartment} onChange={(e) => set({ apartment: e.target.value })} />
      </Row>
        </>
      )}
      <Row label="رابط الموقع من خرائط جوجل (اختياري)">
        <Input inputMode="url" dir="ltr" className="text-start" aria-label="رابط الموقع" value={value.location} onChange={(e) => set({ location: e.target.value })} placeholder="https://maps.app.goo.gl/…" />
      </Row>
      <Row label="العنوان التقريبي (اختياري)">
        <Input aria-label="العنوان التقريبي" value={value.address} onChange={(e) => set({ address: e.target.value })} placeholder="مثال: بجانب المسجد، الطابق الثالث" />
      </Row>
    </div>
  );
}
