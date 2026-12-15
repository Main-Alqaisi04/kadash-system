/** Labels and status colors shared by server and client components (no server-only imports here). */
import { AlertTriangle, Ban, CheckCheck, CheckCircle2, Lock, PackageMinus, Truck, Undo2, XCircle, type LucideIcon } from "lucide-react";
import type { StatusTone } from "@/components/common/status-badge";

export type ProjectStatus = "active" | "paused" | "done";
export type ApartmentStatus = "under_construction" | "ready" | "handed_over";
export type ItemClass = "consumable" | "asset" | "tool";

export const PROJECT_STATUS_UI: Record<ProjectStatus, { label: string; tone: StatusTone }> = {
  active: { label: "نشط", tone: "success" },
  paused: { label: "متوقف", tone: "warning" },
  done: { label: "منتهي", tone: "neutral" },
};

export const APARTMENT_STATUS_UI: Record<ApartmentStatus, { label: string; tone: StatusTone }> = {
  under_construction: { label: "قيد التنفيذ", tone: "info" },
  ready: { label: "جاهزة", tone: "success" },
  handed_over: { label: "مُسلَّمة", tone: "neutral" },
};

/** Consumables are consumed (Phase 5 waste controls); assets and tools are handed over and returned (decision 62). */
export const ITEM_CLASS_UI: Record<ItemClass, { label: string; tone: StatusTone }> = {
  consumable: { label: "مستهلكة", tone: "info" },
  asset: { label: "أصل", tone: "neutral" },
  tool: { label: "عدة", tone: "warning" },
};

export const ITEM_SOURCE_UI: Record<string, string> = { manual: "يدوي", import: "استيراد", opening: "رصيد افتتاحي" };

export const CONDITION_UI: Record<"new" | "used" | "damaged" | "lost", { label: string; tone: StatusTone }> = {
  new: { label: "جديد", tone: "info" },
  used: { label: "مستعمل", tone: "neutral" },
  damaged: { label: "تالف", tone: "danger" },
  lost: { label: "مفقود", tone: "danger" },
};

export const PARTY_KIND_UI: Record<"supplier" | "contractor", string> = { supplier: "مورد", contractor: "مقاول" };

export type TransferType = "receive_in" | "issue" | "handover" | "return" | "consume" | "correction" | "custody_move" | "opening";
export const TRANSFER_TYPE_UI: Record<TransferType, string> = {
  receive_in: "استلام بضاعة",
  issue: "تسليم من المستودع",
  handover: "تسليم لشخص",
  return: "إرجاع فائض",
  consume: "استهلاك",
  correction: "تصحيح",
  custody_move: "نقل عهدة",
  opening: "رصيد افتتاحي",
};

// ---- Phase 4 + 5 ----
export type IncidentKind = "damaged" | "lost" | "shortage" | "rejected";
export type IncidentStatus = "open" | "investigating" | "closed";
export const INCIDENT_KIND_UI: Record<IncidentKind, { label: string; tone: StatusTone }> = {
  damaged: { label: "مادة تالفة", tone: "danger" },
  lost: { label: "مفقود", tone: "danger" },
  shortage: { label: "نقص عند الاستلام", tone: "warning" },
  rejected: { label: "رفض استلام", tone: "danger" },
};
export const INCIDENT_STATUS_UI: Record<IncidentStatus, { label: string; tone: StatusTone }> = {
  open: { label: "مفتوح", tone: "info" },
  investigating: { label: "قيد التحقيق", tone: "warning" },
  closed: { label: "مغلق", tone: "success" },
};
export const RESOLUTION_UI: Record<string, string> = { written_off: "شُطب من الرصيد", found: "عُثر عليه وأُعيد", no_action: "لا إجراء" };

export type RequestColor = "none" | "green" | "yellow" | "red";
export const COLOR_UI: Record<RequestColor, { label: string; tone: StatusTone }> = {
  none: { label: "بلا ضابط", tone: "neutral" },
  green: { label: "ضمن المعدل", tone: "success" },
  yellow: { label: "تجاوز بسيط", tone: "warning" },
  red: { label: "تجاوز كبير", tone: "danger" },
};
export type RequestStatus = "pending_approval" | "approved" | "rejected" | "issued" | "in_use" | "closed" | "cancelled";
export const REQUEST_STATUS_UI: Record<RequestStatus, { label: string; tone: StatusTone }> = {
  pending_approval: { label: "بانتظار الاعتماد", tone: "warning" },
  approved: { label: "معتمد · بانتظار التسليم", tone: "info" },
  rejected: { label: "مرفوض", tone: "danger" },
  issued: { label: "سُلّم · بانتظار تأكيدك", tone: "info" },
  in_use: { label: "قيد الاستخدام", tone: "info" },
  closed: { label: "مغلق", tone: "success" },
  cancelled: { label: "ملغى", tone: "neutral" },
};

// ---- Phase 6 + 11 ----
export type TicketStatusKey = "new" | "assigned" | "in_progress" | "done" | "closed";
export const TICKET_STATUS_UI: Record<TicketStatusKey, { label: string; tone: StatusTone }> = {
  new: { label: "جديد", tone: "info" },
  assigned: { label: "مُسند", tone: "warning" },
  in_progress: { label: "قيد التنفيذ", tone: "warning" },
  done: { label: "تمت الصيانة", tone: "success" },
  closed: { label: "مغلق", tone: "success" },
};

/** V3 R1-A.2: every transfer state = colour + icon + word. */
export type TransferState = "pending" | "confirmed" | "partial" | "rejected" | "cancelled" | "closed";
export const TRANSFER_STATUS_UI: Record<TransferState, { label: string; tone: StatusTone; icon: LucideIcon; hint: string }> = {
  pending: { label: "بالطريق", tone: "warning", icon: Truck, hint: "العهدة ما زالت على المُسلِّم" },
  confirmed: { label: "مستلمة", tone: "success", icon: CheckCircle2, hint: "انتقلت العهدة للمستلم" },
  partial: { label: "ناقصة", tone: "danger", icon: AlertTriangle, hint: "الفرق باقٍ على عهدة المُسلِّم" },
  rejected: { label: "مرفوضة", tone: "danger", icon: XCircle, hint: "رفض المستلم الشحنة، المواد عند المُسلِّم" },
  cancelled: { label: "ملغاة", tone: "neutral", icon: Ban, hint: "أُلغي التسليم قبل أن يصل" },
  closed: { label: "مغلقة", tone: "neutral", icon: Lock, hint: "انتهت العملية" },
};
export const transferStatus = (s: string) => TRANSFER_STATUS_UI[(s as TransferState) in TRANSFER_STATUS_UI ? (s as TransferState) : "pending"];

/** Shortage states: open / found (انوجدت) / loss on a person (فقدان). */
export type ShortageState = "open" | "found" | "loss";
export const SHORTAGE_STATE_UI: Record<ShortageState, { label: string; tone: StatusTone; icon: LucideIcon }> = {
  open: { label: "ناقصة مفتوحة", tone: "danger", icon: AlertTriangle },
  found: { label: "انوجدت", tone: "success", icon: CheckCheck },
  loss: { label: "فقدان", tone: "danger", icon: PackageMinus },
};
export const shortageState = (status: string, resolution: string | null): ShortageState =>
  status !== "closed" ? "open" : resolution === "found" ? "found" : "loss";
export const REVERSED_UI = { label: "معكوسة", tone: "neutral" as StatusTone, icon: Undo2 };
