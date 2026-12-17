"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { storeThumb } from "@/lib/uploads";
import { cleanLocation, clientHashes, findLink, passesBotCheck, portalError, type PortalForm } from "@/lib/portal";

/** Public actions of the customer portal (no login). Every one validates the link, the bot check and the input. */

export type PortalResult<T = void> = { ok: true; data?: T } | { ok: false; error: string };
const text = (v: unknown, max = 500) => String(v ?? "").trim().slice(0, max);
type Answer = { label: string; score: number };

function answers(form: FormData): Answer[] {
  try {
    const raw = JSON.parse(text(form.get("answers"), 4000) || "[]") as Answer[];
    return raw.slice(0, 20).map((a) => ({ label: text(a.label, 120), score: Math.min(3, Math.max(1, Math.round(Number(a.score) || 2))) }));
  } catch {
    return [];
  }
}

/** The link must offer this form (item 22) and the map link, if given, must be a link. Returns the link or an error. */
async function linkFor(token: string, form: PortalForm, data: FormData) {
  const link = await findLink(token);
  if (!link || !link.forms.includes(form)) return { error: portalError({ message: "LINK_INVALID" }) } as const;
  if (cleanLocation(data.get("location")) === null) return { error: "رابط الموقع غير صحيح." };
  return { link };
}
/** project / other / location as the database wants them: «أخرى» sends no project id but the free text. */
/** Real photo types only (an SVG could carry script). The stored type and file extension come from this list, not from the upload. */
const IMAGE_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif" };
function photoProblem(files: File[]): string | null {
  for (const f of files) {
    if (!IMAGE_EXT[f.type]) return "المرفقات يجب أن تكون صور (JPG أو PNG أو WebP).";
    if (f.size > 5 * 1024 * 1024) return "الصورة أكبر من 5 ميغابايت.";
  }
  return null;
}
function place(link: { apartment?: { projectId: string; number: string } }, form: FormData) {
  const project = link.apartment?.projectId ?? text(form.get("project"));
  return { project: project || null, other: project ? null : text(form.get("other"), 200), location: cleanLocation(form.get("location")) || null };
}

export async function submitRequestAction(token: string, form: FormData): Promise<PortalResult<{ ticketNo: string }>> {
  try {
    const l = await linkFor(token, "maintenance", form);
    if (!l.link) return { ok: false, error: l.error ?? "" };
    const link = l.link;
    if (!(await passesBotCheck(form))) return { ok: false, error: "تعذّر التحقق. أعد المحاولة." };
    const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 5);
    const bad = photoProblem(files);
    if (bad) return { ok: false, error: bad };
    const { ip, device } = await clientHashes();
    const db = createAdminClient();
    const pl = place(link, form);
    const res = await db.rpc("portal_submit_ticket", {
      p_link: link.id,
      p_name: text(form.get("name"), 100),
      p_phone: text(form.get("phone"), 30),
      p_project: pl.project,
      p_apt_no: link.apartment?.number ?? text(form.get("apartment"), 30),
      p_address: text(form.get("address"), 200),
      p_problem: text(form.get("problem"), 60),
      p_desc: text(form.get("description"), 1500),
      p_ip: ip,
      p_device: device,
      p_location: pl.location,
      p_other: pl.other,
    });
    if (res.error) return { ok: false, error: portalError(res.error) };
    const t = res.data as { id: string; ticket_no: string };
    let n = 0;
    const thumbs = form.getAll("thumbs");
    for (const f of files) {
      const path = `portal/${t.id}/${++n}-${Date.now()}.${IMAGE_EXT[f.type]}`;
      const up = await db.storage.from("ticket-photos").upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type });
      if (!up.error) {
        await db.from("ticket_photos").insert({ ticket_id: t.id, kind: "customer", path });
        await storeThumb(db, "ticket-photos", path, thumbs[n - 1]);
      }
    }
    return { ok: true, data: { ticketNo: t.ticket_no } };
  } catch {
    return { ok: false, error: "تعذّر الإرسال. أعد المحاولة بعد قليل." };
  }
}

export async function submitRatingAction(token: string, form: FormData): Promise<PortalResult> {
  try {
    const l = await linkFor(token, "rating", form);
    if (!l.link) return { ok: false, error: l.error ?? "" };
    const link = l.link;
    if (!(await passesBotCheck(form))) return { ok: false, error: "تعذّر التحقق. أعد المحاولة." };
    const { ip, device } = await clientHashes();
    const pl = place(link, form);
    const res = await createAdminClient().rpc("portal_submit_feedback", {
      p_link: link.id,
      p_name: text(form.get("name"), 100),
      p_phone: text(form.get("phone"), 30),
      p_project: pl.project,
      p_location: pl.location,
      p_other: pl.other,
      p_apt_no: link.apartment?.number ?? text(form.get("apartment"), 30),
      p_address: text(form.get("address"), 200),
      p_satisfied: form.get("satisfied") === "yes" ? true : form.get("satisfied") === "no" ? false : null,
      p_answers: answers(form),
      p_notes: text(form.get("notes"), 1500),
      p_ip: ip,
      p_device: device,
    });
    return res.error ? { ok: false, error: portalError(res.error) } : { ok: true };
  } catch {
    return { ok: false, error: "تعذّر الإرسال. أعد المحاولة بعد قليل." };
  }
}

export async function submitDesignAction(token: string, form: FormData): Promise<PortalResult<{ requestNo: string }>> {
  try {
    const l = await linkFor(token, "design", form);
    if (!l.link) return { ok: false, error: l.error ?? "" };
    const link = l.link;
    if (!(await passesBotCheck(form))) return { ok: false, error: "تعذّر التحقق. أعد المحاولة." };
    const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 5);
    const bad = photoProblem(files);
    if (bad) return { ok: false, error: bad };
    const area = Number(text(form.get("area"), 12).replace(",", "."));
    const { ip, device } = await clientHashes();
    const db = createAdminClient();
    const p = place(link, form);
    const res = await db.rpc("portal_submit_design", {
      p_link: link.id,
      p_name: text(form.get("name"), 100),
      p_phone: text(form.get("phone"), 30),
      p_project: p.project,
      p_other: p.other,
      p_apt_no: link.apartment?.number ?? text(form.get("apartment"), 30),
      p_area: area > 0 && area < 1e6 ? area : null,
      p_location: p.location,
      p_desc: text(form.get("description"), 1500),
      p_ip: ip,
      p_device: device,
    });
    if (res.error) return { ok: false, error: portalError(res.error) };
    const d = res.data as { id: string; request_no: string };
    let n = 0;
    const thumbs = form.getAll("thumbs");
    for (const f of files) {
      const path = `design/${d.id}/${++n}-${Date.now()}.${IMAGE_EXT[f.type]}`;
      const up = await db.storage.from("ticket-photos").upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type });
      if (!up.error) {
        await db.from("design_request_photos").insert({ request_id: d.id, path });
        await storeThumb(db, "ticket-photos", path, thumbs[n - 1]);
      }
    }
    return { ok: true, data: { requestNo: d.request_no } };
  } catch {
    return { ok: false, error: "تعذّر الإرسال. أعد المحاولة بعد قليل." };
  }
}

export type TrackData = { ticketNo: string; status: string; problem: string; createdAt: string; assignedAt: string | null; arrivedAt: string | null; completedAt: string | null; ratingToken: string | null };

export async function trackAction(token: string, ticketNo: string, phone: string): Promise<PortalResult<TrackData | null>> {
  try {
    const link = await findLink(token);
    if (!link) return { ok: false, error: portalError({ message: "LINK_INVALID" }) };
    const { ip, device } = await clientHashes();
    const res = await createAdminClient().rpc("portal_track", { p_link: link.id, p_ticket_no: text(ticketNo, 40), p_phone: text(phone, 30), p_ip: ip, p_device: device });
    if (res.error) return { ok: false, error: portalError(res.error) };
    const d = res.data as null | { ticket_no: string; status: string; problem_type: string; created_at: string; assigned_at: string | null; arrived_at: string | null; completed_at: string | null; feedback_token: string | null; rated: boolean };
    if (!d) return { ok: true, data: null };
    return { ok: true, data: { ticketNo: d.ticket_no, status: d.status, problem: d.problem_type, createdAt: d.created_at, assignedAt: d.assigned_at, arrivedAt: d.arrived_at, completedAt: d.completed_at, ratingToken: d.rated ? null : d.feedback_token } };
  } catch {
    return { ok: false, error: "تعذّر البحث. أعد المحاولة بعد قليل." };
  }
}

export async function submitTicketRatingAction(ticketToken: string, form: FormData): Promise<PortalResult> {
  try {
    if (!/^[a-f0-9]{64}$/.test(ticketToken)) return { ok: false, error: portalError({ message: "LINK_INVALID" }) };
    if (!(await passesBotCheck(form))) return { ok: false, error: "تعذّر التحقق. أعد المحاولة." };
    const { ip, device } = await clientHashes();
    const res = await createAdminClient().rpc("portal_submit_ticket_feedback", {
      p_token: ticketToken,
      p_satisfied: form.get("satisfied") === "yes" ? true : form.get("satisfied") === "no" ? false : null,
      p_answers: answers(form),
      p_notes: text(form.get("notes"), 1500),
      p_ip: ip,
      p_device: device,
    });
    return res.error ? { ok: false, error: portalError(res.error) } : { ok: true };
  } catch {
    return { ok: false, error: "تعذّر الإرسال. أعد المحاولة بعد قليل." };
  }
}
