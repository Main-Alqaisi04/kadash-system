/** wa.me share links (V2 C3). With a phone it opens that chat; without, WhatsApp lets the user pick the contact. */
export function waUrl(text: string, phone?: string | null) {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
