"use client";

import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/custody/line-picker";

export type Details = { name: string; phone: string; project: string; apartment: string; address: string };
export const emptyDetails: Details = { name: "", phone: "", project: "", apartment: "", address: "" };

export function detailsError(d: Details): string | null {
  if (!d.name.trim()) return "اكتب اسمك.";
  if (d.phone.replace(/\D/g, "").length < 7) return "اكتب رقم هاتف صحيح.";
  if (!d.project) return "اختر المشروع.";
  if (!d.apartment.trim()) return "اكتب رقم الشقة.";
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
        </select>
      </Row>
      <Row label="رقم الشقة">
        <Input inputMode="text" aria-label="رقم الشقة" value={value.apartment} onChange={(e) => set({ apartment: e.target.value })} />
      </Row>
        </>
      )}
      <Row label="العنوان التقريبي (اختياري)">
        <Input aria-label="العنوان التقريبي" value={value.address} onChange={(e) => set({ address: e.target.value })} placeholder="مثال: بجانب المسجد، الطابق الثالث" />
      </Row>
    </div>
  );
}
