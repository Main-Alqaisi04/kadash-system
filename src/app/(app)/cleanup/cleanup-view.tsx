"use client";

import { useState } from "react";
import { Archive, Database, Eraser, HardDrive, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/common/form-sheet";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/custody/line-picker";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { cleanupPreviewAction, cleanupRunAction, demoCheckAction, demoPreviewAction, demoRunAction, saveRetentionAction, type CleanupParams } from "./actions";

type Cat = { key: string; title: string; hint: string; unit: string; archive: boolean; project?: boolean; cycle?: boolean };
const CATS: Cat[] = [
  { key: "evaluations", title: "التقييمات (حسب الفورم)", hint: "الدورة وكل تقييماتها", unit: "دورة", archive: true, cycle: true },
  { key: "ratings", title: "تقييمات الزبائن", hint: "تقييم الشقق والصيانة", unit: "تقييم", archive: true, project: true },
  { key: "maintenance", title: "بلاغات الصيانة المنتهية", hint: "التي حالتها تمت أو مغلقة", unit: "بلاغ", archive: true, project: true },
  { key: "shortages", title: "النواقص المغلقة القديمة", hint: "التي أُغلقت (وُجدت أو سُجّل فقدانها)", unit: "نقص", archive: false },
  { key: "notifications", title: "الإشعارات المقروءة", hint: "غير المقروءة لا تُحذف", unit: "إشعار", archive: false },
  { key: "audit", title: "سجل النشاط القديم", hint: "سجل التعديلات (التدقيق). يبقى آخر 30 يوماً دائماً", unit: "سجل", archive: false },
];
const AGES = [["0", "الكل"], ["30", "أقدم من 30 يوم"], ["90", "أقدم من 90 يوم"], ["180", "أقدم من 180 يوم"], ["365", "أقدم من سنة"]];
const mb = (b: number) => (b / 1048576).toFixed(b > 1e8 ? 0 : 1);
const DEMO_LABEL: Record<string, string> = { transfers: "حركة تسليم", tasks: "مهمة", notifications: "إشعار", requests: "طلب مواد", incidents: "بلاغ", tickets: "بلاغ صيانة", ratings: "تقييم زبون", cycles: "دورة تقييم", messages: "رسالة", users: "حساب تجريبي" };

type Pending = { title: string; lines: string[]; backup: string; run: () => Promise<void>; delete: boolean };

export function CleanupView({ projects, cycles, retention, usage }: { projects: { id: string; name: string }[]; cycles: { id: string; name: string }[]; retention: { notifications: number; audit: number }; usage: { db: number; files: number } }) {
  const [state, setState] = useState<Record<string, { days: string; project: string; cycle: string; hidden: boolean; count?: number; extra?: string }>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState({ n: String(retention.notifications), a: String(retention.audit) });
  const st = (k: string) => state[k] ?? { days: "90", project: "", cycle: "", hidden: false };
  const set = (k: string, p: Partial<ReturnType<typeof st>>) => setState((s) => ({ ...s, [k]: { ...st(k), ...p } }));
  const params = (c: Cat): CleanupParams => ({ cat: c.key, days: Number(st(c.key).days), project: st(c.key).project, cycle: st(c.key).cycle, hidden: st(c.key).hidden });
  const qs = (c: Cat) => new URLSearchParams({ cat: c.key, days: st(c.key).days, project: st(c.key).project, cycle: st(c.key).cycle, hidden: st(c.key).hidden ? "1" : "0" }).toString();

  async function preview(c: Cat) {
    const r = await cleanupPreviewAction(params(c));
    if (!r.ok) return void toast.error(r.error);
    set(c.key, { count: r.data!.count, extra: r.data!.evaluations != null ? `${formatNumber(r.data!.evaluations)} تقييم موظف` : undefined });
  }
  function ask(c: Cat, mode: "archive" | "restore" | "delete") {
    const s = st(c.key);
    if (!s.count) return void toast.error("اضغط «عرض الملخص» أولاً.");
    const verb = mode === "archive" ? "ستُؤرشف" : mode === "restore" ? "ستُستعاد" : "سيُحذف نهائياً";
    setWord("");
    setPending({
      title: mode === "delete" ? `حذف: ${c.title}` : mode === "archive" ? `أرشفة: ${c.title}` : `استعادة: ${c.title}`,
      lines: [`${verb}: ${formatNumber(s.count)} ${c.unit}${s.extra ? ` (${s.extra})` : ""}`],
      backup: mode === "delete" ? `/api/cleanup/backup?${qs(c)}` : "",
      delete: mode === "delete",
      run: async () => {
        const r = await cleanupRunAction(params(c), mode);
        if (!r.ok) return void toast.error(r.error);
        toast.success(`تم: ${formatNumber(r.data!.affected)} ${c.unit}. المتبقي بعد التنفيذ: ${formatNumber(r.data!.left)} ✓`);
        set(c.key, { count: undefined });
      },
    });
  }
  async function askDemo() {
    const r = await demoPreviewAction();
    if (!r.ok) return void toast.error(r.error);
    setWord("");
    setPending({
      title: "حذف بيانات التجربة",
      lines: [...Object.entries(r.data!).filter(([, v]) => v > 0).map(([k, v]) => `سيُحذف: ${formatNumber(v)} ${DEMO_LABEL[k] ?? k}`), "تبقى: المواد والمجموعات والمشاريع والشقق والمستودعات والإعدادات والحسابات الحقيقية."],
      backup: "/api/cleanup/backup?cat=demo",
      delete: true,
      run: async () => {
        const d = await demoRunAction();
        if (!d.ok) return void toast.error(d.error);
        toast.success("تم حذف بيانات التجربة ✓");
      },
    });
  }
  async function confirm() {
    if (!pending) return;
    setBusy(true);
    if (pending.backup) {
      const a = document.createElement("a");
      a.href = pending.backup;
      a.download = "";
      document.body.appendChild(a);
      a.click();
      a.remove();
      await new Promise((r) => setTimeout(r, 1800)); // let the backup file start downloading before anything is deleted
    }
    await pending.run();
    setBusy(false);
    setPending(null);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <section className="space-y-2 rounded-xl border bg-card p-4" aria-label="المساحة">
        <h2 className="flex items-center gap-2 text-lg font-bold"><HardDrive className="size-5" aria-hidden />المساحة المستخدمة</h2>
        {[["قاعدة البيانات", usage.db, 500 * 1048576, Database], ["الملفات (الصور والصوت)", usage.files, 1024 * 1048576, HardDrive]].map(([label, v, max]) => (
          <div key={label as string}>
            <div className="flex justify-between text-sm"><span>{label as string}</span><span className="tabular-nums">{mb(v as number)} من {mb(max as number)} MB</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(((v as number) / (max as number)) * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className={cn("h-full", (v as number) / (max as number) > 0.8 ? "bg-danger" : "bg-success")} style={{ width: `${Math.min(100, ((v as number) / (max as number)) * 100)}%` }} />
            </div>
          </div>
        ))}
        <p className="text-xs text-muted-foreground">الحدود المعروضة لباقة Supabase المجانية؛ عدّلها ذهنياً حسب باقتك.</p>
      </section>

      {CATS.map((c) => {
        const s = st(c.key);
        return (
          <section key={c.key} className="space-y-3 rounded-xl border bg-card p-4" data-cat={c.key}>
            <div>
              <h2 className="text-lg font-bold">{c.title}</h2>
              <p className="text-sm text-muted-foreground">{c.hint}</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="الفترة">
                <select className={selectClass} aria-label="الفترة" value={s.days} onChange={(e) => set(c.key, { days: e.target.value, count: undefined })}>
                  {AGES.filter(([v]) => c.key !== "audit" || Number(v) >= 30).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </Field>
              {c.project && (
                <Field label="المشروع">
                  <select className={selectClass} aria-label="المشروع" value={s.project} onChange={(e) => set(c.key, { project: e.target.value, count: undefined })}>
                    <option value="">كل المشاريع</option>
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Field>
              )}
              {c.cycle && (
                <Field label="الفورم / الدورة">
                  <select className={selectClass} aria-label="الدورة" value={s.cycle} onChange={(e) => set(c.key, { cycle: e.target.value, count: undefined })}>
                    <option value="">كل الدورات</option>
                    {cycles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Field>
              )}
            </div>
            {c.archive && (
              <label className="flex min-h-10 items-center gap-2 text-base">
                <input type="checkbox" className="size-5" checked={s.hidden} onChange={(e) => set(c.key, { hidden: e.target.checked, count: undefined })} />
                المؤرشف فقط
              </label>
            )}
            <Button type="button" variant="outline" onClick={() => preview(c)}>عرض الملخص</Button>
            {s.count !== undefined && (
              <p className="rounded-lg bg-muted p-3 font-bold" role="status">
                {s.count ? `${formatNumber(s.count)} ${c.unit}${s.extra ? ` (${s.extra})` : ""}` : "لا يوجد ما يطابق هذا الاختيار."}
              </p>
            )}
            {!!s.count && (
              <div className="grid gap-2 sm:grid-cols-2">
                {c.archive && (s.hidden ? (
                  <Button type="button" variant="outline" onClick={() => ask(c, "restore")}><RotateCcw />استعادة</Button>
                ) : (
                  <Button type="button" variant="outline" onClick={() => ask(c, "archive")}><Archive />أرشفة (إخفاء مع الاحتفاظ)</Button>
                ))}
                <Button type="button" variant="danger" onClick={() => ask(c, "delete")}><Trash2 />حذف نهائي</Button>
              </div>
            )}
          </section>
        );
      })}

      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="text-lg font-bold">الحذف التلقائي اليومي</h2>
        <p className="text-sm text-muted-foreground">يعمل كل ليلة: يحذف الإشعارات المقروءة وسجل النشاط الأقدم من الأيام المحددة.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="الإشعارات المقروءة (يوم)"><Input inputMode="numeric" aria-label="أيام الإشعارات" value={days.n} onChange={(e) => setDays({ ...days, n: e.target.value })} /></Field>
          <Field label="سجل النشاط (يوم)"><Input inputMode="numeric" aria-label="أيام السجل" value={days.a} onChange={(e) => setDays({ ...days, a: e.target.value })} /></Field>
        </div>
        <Button type="button" variant="success" onClick={async () => {
          const r = await saveRetentionAction(Number(days.n), Number(days.a));
          if (r.ok) toast.success("تم حفظ مدد الحذف التلقائي ✓"); else toast.error(r.error);
        }}>حفظ</Button>
      </section>

      <section className="space-y-3 rounded-xl border-2 border-danger/50 bg-danger/5 p-4">
        <h2 className="flex items-center gap-2 text-lg font-bold text-danger"><Eraser className="size-5" aria-hidden />حذف بيانات التجربة (قبل الإطلاق)</h2>
        <p className="text-sm">يحذف كل العمليات (التسليمات والعهدة والمهام والطلبات والبلاغات والتقييمات والرسائل) والحسابات التجريبية. تبقى المواد والمجموعات والمشاريع والشقق والمستودعات والإعدادات والحسابات الحقيقية.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button type="button" variant="outline" onClick={async () => {
            const r = await demoCheckAction();
            if (!r.ok) return void toast.error(r.error);
            if (r.data?.ok) toast.success("التجربة نجحت: الحذف الحقيقي سينفَّذ بلا عوائق (لم يُحذف شيء) ✓");
            else toast.error(`الحذف سيتعثر: ${r.data?.error ?? ""}`);
          }}>تجربة الحذف دون تنفيذ</Button>
          <Button type="button" variant="danger" onClick={askDemo}>عرض الملخص ثم الحذف</Button>
        </div>
      </section>

      <Dialog open={!!pending} onOpenChange={(o) => !o && !busy && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pending?.title}</DialogTitle>
            <DialogDescription>راجع الملخص، ثم اكتب «احذف» للتأكيد. {pending?.backup ? "ستُنزَّل نسخة Excel تلقائياً قبل التنفيذ." : ""}</DialogDescription>
          </DialogHeader>
          <ul className="space-y-1 rounded-lg bg-muted p-3 font-medium">{pending?.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          <Input aria-label="اكتب احذف" placeholder="احذف" value={word} onChange={(e) => setWord(e.target.value)} />
          <Button type="button" variant={pending?.delete ? "danger" : "success"} size="block" disabled={busy || word.trim() !== "احذف"} onClick={confirm}>
            {busy ? "جارٍ التنفيذ…" : "تأكيد التنفيذ"}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
