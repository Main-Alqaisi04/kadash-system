import "server-only";

/** Email through Resend (plain fetch, no library). Keys live in .env.local / Vercel: RESEND_API_KEY and MAIL_FROM. */
export const mailConfigured = () => !!process.env.RESEND_API_KEY && !!process.env.MAIL_FROM;

export async function sendMail(to: string, subject: string, text: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!mailConfigured()) return { ok: false, error: "خدمة البريد غير مضبوطة (RESEND_API_KEY و MAIL_FROM)." };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? { ok: true } : { ok: false, error: `رفضت خدمة البريد الرسالة (${res.status}).` };
  } catch {
    return { ok: false, error: "تعذّر الوصول إلى خدمة البريد." };
  }
}
