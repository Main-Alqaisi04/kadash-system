import "server-only";
import { listDesignRequests } from "@/lib/data/design";
import { getClearance } from "@/lib/data/clearance";
import { listCycles, listEvaluations } from "@/lib/data/evaluations";
import { listFeedback } from "@/lib/data/customers";
import { listTickets } from "@/lib/data/maintenance";
import { listShortages } from "@/lib/data/shortages";
import { getItemHistory } from "@/lib/data/item-history";
import { getProjectWeek } from "@/lib/data/project-week";
import { getHolders, getStock, holdersOfUser } from "@/lib/data/stock";
import type { CurrentUser } from "@/lib/auth";
import { getRecentTransfers } from "@/lib/data/transfers";
import { listIncidents, listRequests } from "@/lib/data/waste";
import { formatDate, formatDateTime } from "@/lib/format";
import { CONDITION_UI, REQUEST_STATUS_UI } from "@/lib/ui-labels";

export type ExportTable = { title: string; head: string[]; rows: (string | number)[][] };
type Params = URLSearchParams;
const d = (v: string | null | undefined) => (v ? formatDateTime(v) : "");

/** Every exportable list, one function each. They run as the signed-in user, so RLS decides what is in the file. */
/** The screen a user needs to export a section: the same gate as the page that shows it. */
export const SECTION_SCREEN: Record<string, string> = {
  evaluations: "evaluations.results", "employee-evaluations": "evaluations.results", ratings: "customers.ratings", custody: "custody.mine", balances: "warehouse.stock",
  maintenance: "maintenance.inbox", shortages: "reports.list", reports: "reports.list", requests: "projects.requests", transfers: "tasks.mine",
};

export const SECTIONS: Record<string, { title: string; load: (p: Params, user: CurrentUser) => Promise<ExportTable> }> = {
  evaluations: {
    title: "دورات التقييم",
    load: async () => {
      const rows = await listCycles();
      return { title: "دورات التقييم", head: ["الدورة", "الفورم", "من", "إلى", "الحالة", "المطلوب", "المكتمل", "المتأخر"], rows: rows.map((c) => [c.name, c.templateName, formatDate(c.startsOn), formatDate(c.endsOn), c.status === "open" ? "مفتوحة" : "مغلقة", c.total, c.done, c.late]) };
    },
  },
  "employee-evaluations": {
    title: "تقييمات الموظفين",
    load: async (p) => {
      const rows = await listEvaluations(p.get("cycle") ? { cycleId: p.get("cycle")! } : {});
      return { title: "تقييمات الموظفين", head: ["الدورة", "الموظف", "المقيّم", "الحالة", "الدرجة النهائية"], rows: rows.map((e) => [e.cycleName, e.employeeName, e.evaluatorName ?? "", e.status, e.finalScore ?? ""]) };
    },
  },
  ratings: {
    title: "تقييمات الزبائن",
    load: async (p) => {
      const rows = [...(await listFeedback("apartment", { project: p.get("project") ?? "", satisfied: p.get("satisfied") ?? "", unread: p.get("unread") ?? "" })), ...(await listFeedback("maintenance", { project: p.get("project") ?? "", satisfied: p.get("satisfied") ?? "" }))];
      return { title: "تقييمات الزبائن", head: ["التاريخ", "النوع", "الزبون", "المشروع", "الشقة", "التقييم", "ملاحظات"], rows: rows.map((r) => [d(r.createdAt), r.kind === "apartment" ? "شقة" : "صيانة", r.name ?? "", r.projectName ?? "", r.apartmentNo ?? "", r.satisfied ? "راضٍ" : "غير راضٍ", r.notes ?? ""]) };
    },
  },
  custody: {
    title: "العهدة",
    load: async (_p, user) => {
      const [stock, holders] = await Promise.all([getStock(), getHolders()]);
      // the admin sees every custody; everybody else only his own holders (same as the page)
      const mine = new Set((await holdersOfUser(user.id)).map((h) => h.id));
      const rows = stock.filter((s) => holders.get(s.holderId)?.kind !== "warehouse" && s.qty !== 0 && (user.isAdmin || mine.has(s.holderId)));
      return { title: "العهدة", head: ["صاحب العهدة", "المادة", "الحالة", "الكمية", "الوحدة"], rows: rows.map((s) => [holders.get(s.holderId)?.name ?? "—", s.itemName, CONDITION_UI[s.condition].label, s.qty, s.unitName]) };
    },
  },
  balances: {
    title: "أرصدة المستودع",
    load: async () => {
      const [stock, holders] = await Promise.all([getStock(), getHolders()]);
      const rows = stock.filter((s) => holders.get(s.holderId)?.kind === "warehouse");
      return { title: "أرصدة المستودع", head: ["المستودع", "المادة", "الحالة", "الكمية", "الوحدة"], rows: rows.map((s) => [holders.get(s.holderId)?.name ?? "—", s.itemName, CONDITION_UI[s.condition].label, s.qty, s.unitName]) };
    },
  },
  maintenance: {
    title: "بلاغات الصيانة",
    load: async (p) => {
      const rows = await listTickets({ status: p.get("status") && p.get("status") !== "all" ? p.get("status")! : undefined, urgent: p.get("priority") === "urgent", late: p.get("late") === "1" });
      return { title: "بلاغات الصيانة", head: ["الرقم", "التاريخ", "المشروع", "الشقة", "النوع", "الحالة", "الفني", "متأخر"], rows: rows.map((t) => [t.ticketNo, d(t.createdAt), t.projectName ?? "", t.apartmentNo ?? "", t.problemType, t.status, t.assigneeName ?? "", t.late ? "نعم" : ""]) };
    },
  },
  shortages: {
    title: "المواد الناقصة",
    load: async () => {
      const rows = await listShortages();
      return { title: "المواد الناقصة", head: ["المادة", "الكمية", "الوحدة", "المُسلِّم", "المستلم", "العهدة", "الحالة / الملاحظة"], rows: rows.map((r) => [r.itemName, r.qty, r.unit, r.sender, r.receiver, r.lossUser ?? r.sender, [r.status === "closed" ? (r.resolution === "found" ? "انوجدت" : "فقدان") : "مفتوحة", r.note].filter(Boolean).join(" — ")]) };
    },
  },
  reports: {
    title: "البلاغات",
    load: async () => {
      const rows = await listIncidents();
      return { title: "البلاغات", head: ["الرقم", "النوع", "المادة", "الكمية", "الحالة", "المُبلِّغ", "التاريخ"], rows: rows.map((r) => [r.docNo, r.kind, r.itemName ?? "", r.qty ?? "", r.status, r.reporterName ?? "", d(r.createdAt)]) };
    },
  },
  requests: {
    title: "طلبات المواد",
    load: async (p) => {
      const rows = (await listRequests()).filter((r) => !p.get("status") || r.status === p.get("status"));
      return { title: "طلبات المواد", head: ["الرقم", "الموقع", "الطالب", "الحالة", "المواد", "التاريخ"], rows: rows.map((r) => [r.docNo, r.label, r.requesterName ?? "", REQUEST_STATUS_UI[r.status].label, r.lines.map((l) => `${l.itemName} ${l.qty}`).join("، "), d(r.createdAt)]) };
    },
  },
  transfers: {
    title: "التحويلات",
    load: async () => {
      const rows = await getRecentTransfers(["issue", "handover", "return", "receive_in"], ["pending", "confirmed", "partial", "rejected", "cancelled"], 500);
      return { title: "التحويلات", head: ["الرقم", "من", "إلى", "المواد", "الحالة", "التاريخ"], rows: rows.map((r) => [r.docNo, r.from ?? r.source ?? "", r.to ?? "", r.lines.map((l) => `${l.name} ${l.qty}`).join("، "), r.status, d(r.at)]) };
    },
  },
};
SECTIONS["item-history"] = {
  title: "سجل المادة",
  load: async (p) => {
    const id = p.get("item") ?? "";
    const rows = /^[0-9a-f-]{36}$/i.test(id) ? await getItemHistory(id, { person: p.get("person") ?? "", project: p.get("project") ?? "", from: p.get("from") ?? "", to: p.get("to") ?? "" }, 1000) : [];
    return { title: "سجل المادة", head: ["التاريخ", "النوع", "الرقم", "من", "إلى", "الكمية", "الوحدة", "الحالة", "ملاحظة"], rows: rows.map((e) => [d(e.at), e.type, e.docNo, e.from, e.to, e.qty, e.unit, e.status, e.note ?? ""]) };
  },
};
SECTION_SCREEN["item-history"] = "projects.items";
SECTION_SCREEN.design = "customers.design";
SECTIONS.design = {
  title: "طلبات التصميم",
  load: async () => {
    const rows = await listDesignRequests({ status: "all" });
    return { title: "طلبات التصميم", head: ["الرقم", "التاريخ", "الاسم", "الهاتف", "المشروع / العنوان", "الشقة", "المساحة م²", "الموقع", "الحالة", "الوصف"], rows: rows.map((r) => [r.requestNo, d(r.createdAt), r.name, r.phone, r.outside ? `خارج المشاريع: ${r.other ?? ""}` : r.projectName ?? "", r.apartmentNo ?? "", r.area ?? "", r.locationUrl ?? "", r.status === "new" ? "جديد" : r.status === "in_progress" ? "قيد التنفيذ" : "تم", r.description]) };
  },
};
SECTION_SCREEN.clearance = "admin.users"; // admins only (adminOnly screens are never in a non-admin's access)
SECTIONS.clearance = {
  title: "براءة ذمة",
  load: async (p) => {
    const id = p.get("user") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: "براءة ذمة", head: [], rows: [] };
    const c = await getClearance(id);
    return { title: "براءة ذمة", head: ["الرقم", "المشروع", "المادة", "الحالة", "الكمية", "الوحدة"], rows: c.holdings.map((r, i) => [i + 1, r.project ?? "", r.item, CONDITION_UI[r.condition].label, r.qty, r.unit]) };
  },
};
SECTION_SCREEN["project-week"] = "projects.requests";
SECTIONS["project-week"] = {
  title: "تقرير الأسبوع",
  load: async (p) => {
    const id = p.get("project") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: "تقرير الأسبوع", head: [], rows: [] };
    const rows = await getProjectWeek(id);
    return { title: "تقرير الأسبوع", head: ["الطابق / الشقة", "المادة", "الوحدة", "داخل", "خارج", "ناقص"], rows: rows.map((r) => [r.place, r.item, r.unit, r.inQty, r.outQty, r.missing]) };
  },
};
/** the sections «تنزيل الكل» exports (item history needs an item, so it is not part of it) */
export const SECTION_KEYS = Object.keys(SECTIONS).filter((k) => k !== "item-history" && k !== "project-week" && k !== "clearance");
