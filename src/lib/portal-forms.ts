/** The forms a portal link / QR can offer (item 22). Old links offer the first two. */
export type PortalForm = "rating" | "maintenance" | "design";
export const PORTAL_FORMS: { key: PortalForm; label: string }[] = [
  { key: "maintenance", label: "طلب صيانة" },
  { key: "rating", label: "تقييم" },
  { key: "design", label: "طلب تصميم" },
];
export const DEFAULT_FORMS: PortalForm[] = ["maintenance", "rating"];
export const cleanForms = (v: unknown): PortalForm[] => PORTAL_FORMS.map((f) => f.key).filter((k) => Array.isArray(v) && v.includes(k));
/** «تقييم أو طلب صيانة»-style sentence for the printed sticker */
export const formsSentence = (forms: PortalForm[]) => {
  const names = { maintenance: "لطلب صيانة", rating: "لتقييم الشقة", design: "لطلب تصميم" } as const;
  return `امسح الرمز ${PORTAL_FORMS.filter((f) => forms.includes(f.key)).map((f) => names[f.key]).join(" أو ")}`;
};
