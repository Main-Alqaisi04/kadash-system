"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DASHBOARD_CARDS } from "@/lib/dashboard/cards";
import { GROUPS, SCREENS } from "@/lib/nav";
import { useAction } from "@/lib/use-action";
import { saveLabelsAction } from "./actions";

type Entry = { key: string; label: string };
const DASH_BLOCKS: Entry[] = [
  { key: "card.kpi", label: "الأرقام العلوية" },
  { key: "card.feed", label: "نبض الشركة - الحركات اللحظية" },
  { key: "card.alerts", label: "تنبيهات تجاوز الاستهلاك والتحذيرات (أحمر وأصفر)" },
  { key: "card.approvals", label: "طلبات بانتظار الاعتماد الإجباري" },
  { key: "card.eval", label: "متابعة التقييم" },
  { key: "card.waste", label: "المشاريع حسب لون الهدر" },
];
const SECTIONS: { title: string; hint: string; entries: Entry[] }[] = [
  { title: "الشاشات والقوائم", hint: "الاسم في القائمة الجانبية والشريط السفلي وعنوان الصفحة.", entries: SCREENS.map((s) => ({ key: s.key, label: s.label })) },
  { title: "أقسام القائمة", hint: "عناوين مجموعات القائمة الجانبية و«المزيد».", entries: GROUPS.map((g) => ({ key: `group.${g.key}`, label: g.label })) },
  { title: "بطاقات اللوحة", hint: "عناوين البطاقات في لوحة التحكم.", entries: [...DASH_BLOCKS, ...DASHBOARD_CARDS.map((c) => ({ key: `card.${c.key}`, label: c.title }))] },
  { title: "عناصر عامة", hint: "اسم النظام وزر المزيد وحسابي.", entries: [{ key: "app.name", label: "منظومة العمليات" }, { key: "more", label: "المزيد" }, { key: "account", label: "حسابي" }, { key: "screen.dashboard", label: "لوحة التحكم" }] },
];

/** التسميات (V2 A5): rename screens, menu items, dashboard cards and sections; the default text is kept for reset. */
export function LabelsTab({ initial }: { initial: Record<string, string> }) {
  const [labels, setLabels] = useState(initial);
  const [pending, run] = useAction();
  const set = (k: string, v: string) => setLabels((s) => ({ ...s, [k]: v }));
  return (
    <div className="space-y-4">
      {SECTIONS.map((sec) => (
        <Card key={sec.title}>
          <CardHeader>
            <CardTitle>{sec.title}</CardTitle>
            <p className="text-sm text-muted-foreground">{sec.hint}</p>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {sec.entries.map((e) => (
              <div key={e.key} className="space-y-1">
                <label htmlFor={`lb-${e.key}`} className="block text-sm text-muted-foreground">
                  الافتراضي: {e.label}
                </label>
                <div className="flex gap-2">
                  <Input id={`lb-${e.key}`} value={labels[e.key] ?? ""} placeholder={e.label} maxLength={60} onChange={(ev) => set(e.key, ev.target.value)} />
                  {labels[e.key] && (
                    <Button type="button" variant="outline" size="icon" aria-label={`استعادة ${e.label}`} onClick={() => set(e.key, "")}>
                      <RotateCcw className="size-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} className="max-md:w-full" onClick={() => run(() => saveLabelsAction(labels), "تم حفظ التسميات ✓")}>
          {pending ? "جارٍ الحفظ…" : "حفظ التسميات"}
        </Button>
        <Button variant="outline" className="max-md:w-full" onClick={() => setLabels({})}>
          استعادة كل الأسماء الافتراضية
        </Button>
      </div>
    </div>
  );
}
