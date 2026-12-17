"use client";

import { appBaseUrl } from "@/lib/app-url";
import { copyText } from "@/lib/clipboard";
import { useEffect, useState } from "react";
import { CheckCheck, Copy, Link2, MessageCircle, UserCheck } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { assignTicketAction, closeTicketAction, linkTicketApartmentAction, staffListAction, type Staff } from "@/app/(app)/maintenance/actions";
import { selectClass } from "@/components/custody/line-picker";
import { useAction } from "@/lib/use-action";

type Props = {
  id: string;
  ticketNo: string;
  status: string;
  unmatched: boolean;
  customerName: string | null;
  phone: string | null;
  feedbackToken: string;
  canManage: boolean;
  apartments: { id: string; label: string }[];
  autoAssign?: boolean;
};

/** Manager tools on a ticket: assign (maintenance staff or everyone), link the apartment, send the rating link, close. */
export function TicketActions({ id, ticketNo, status, unmatched, customerName, phone, feedbackToken, canManage, apartments, autoAssign }: Props) {
  const [assign, setAssign] = useState(!!autoAssign && canManage);
  const [all, setAll] = useState(false);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [who, setWho] = useState("");
  const [notes, setNotes] = useState("");
  const [link, setLink] = useState(false);
  const [apt, setApt] = useState("");
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, run] = useAction();

  useEffect(() => {
    if (!assign) return;
    let live = true;
    staffListAction(all).then((r) => live && r.ok && setStaff(r.data ?? []));
    return () => {
      live = false;
    };
  }, [assign, all]);

  const ratingUrl = () => `${appBaseUrl(window.location.origin)}/f/${feedbackToken}`;
  const message = () => `مرحباً ${customerName ?? ""}، تمت صيانة طلبك رقم ${ticketNo}. نرجو تقييم الخدمة عبر الرابط: ${ratingUrl()}`;
  const finished = status === "done" || status === "closed";

  return (
    <div className="flex flex-wrap gap-2">
      {canManage && (status === "new" || status === "assigned") && (
        <Button variant="success" onClick={() => setAssign(true)}>
          <UserCheck className="size-5" />
          {status === "new" ? "إسناد" : "تغيير الفني"}
        </Button>
      )}
      {canManage && unmatched && (
        <Button variant="outline" onClick={() => setLink(true)}>
          <Link2 className="size-5" />
          ربط بالشقة
        </Button>
      )}
      {canManage && !finished && phone && (
        <Button variant="outline" data-whatsapp="status" onClick={() => window.open(`https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(`مرحباً ${customerName ?? ""}، بخصوص طلب الصيانة رقم ${ticketNo}: `)}`, "_blank")}>
          <MessageCircle className="size-5" />
          مراسلة الزبون عبر واتساب
        </Button>
      )}
      {canManage && finished && (
        <>
          <Button variant="outline" onClick={() => copyText(ratingUrl(), "تم نسخ رابط التقييم ✓")}>
            <Copy className="size-5" />
            نسخ رابط التقييم
          </Button>
          {phone && (
            <Button variant="outline" onClick={() => window.open(`https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message())}`, "_blank")}>
              <MessageCircle className="size-5" />
              إرسال عبر واتساب
            </Button>
          )}
        </>
      )}
      {canManage && status === "done" && (
        <Button variant="success" onClick={() => setClosing(true)}>
          <CheckCheck className="size-5" />
          إغلاق التذكرة
        </Button>
      )}

      <FormSheet
        open={assign}
        onOpenChange={setAssign}
        title="إسناد التذكرة"
        description="الأصل قائمة موظفي الصيانة. بدّل إلى كل الموظفين عند الحاجة."
        submitLabel="إسناد"
        pending={pending}
        onSubmit={() => {
          setError(null);
          if (!who) return setError("اختر الموظف.");
          run(() => assignTicketAction(id, who, notes), "تم الإسناد وأُبلغ الفني ✓", () => setAssign(false));
        }}
      >
        <label className="flex items-center gap-2 text-base">
          <input type="checkbox" className="size-5" checked={all} onChange={(e) => { setAll(e.target.checked); setWho(""); }} />
          عرض كل الموظفين
        </label>
        <Field label="الموظف" required>
          <select className={selectClass} aria-label="الموظف" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">اختر…</option>
            {staff.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} — {u.role}
              </option>
            ))}
          </select>
        </Field>
        <Field label="تعليمات">
          <Textarea rows={3} aria-label="تعليمات" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {error && <p role="alert" className="rounded-md bg-danger/10 p-3 text-danger">{error}</p>}
      </FormSheet>

      <FormSheet open={link} onOpenChange={setLink} title="ربط بالشقة" description="الشقة التي كتبها الزبون لم تطابق شقة واحدة. اختر الشقة الصحيحة." submitLabel="ربط" pending={pending} onSubmit={() => run(() => linkTicketApartmentAction(id, apt), "تم الربط ✓", () => setLink(false))}>
        <Field label="الشقة" required>
          <select className={selectClass} aria-label="الشقة" value={apt} onChange={(e) => setApt(e.target.value)}>
            <option value="">اختر…</option>
            {apartments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </Field>
      </FormSheet>

      <ConfirmDialog open={closing} onOpenChange={setClosing} tone="success" title="إغلاق التذكرة؟" description="تُغلق بعد الإنجاز، وتبقى في السجل." confirmLabel="إغلاق التذكرة" pending={pending} onConfirm={() => run(() => closeTicketAction(id), (d) => (d?.pending ? "أُرسل الإغلاق للاعتماد ✓" : "تم إغلاق التذكرة ✓"), () => setClosing(false))} />
    </div>
  );
}
