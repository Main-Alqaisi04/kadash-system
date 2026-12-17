"use client";

import { useCallback, useMemo, useState } from "react";
import { Field } from "@/components/common/form-sheet";
import { PersonPicker, type PersonOption } from "@/components/common/person-picker";
import { confirmersAction } from "@/app/(app)/custody/actions";
import { rememberChoiceAction } from "@/lib/choice-actions";
import type { Receiver } from "@/lib/data/transfers";
import { selectClass } from "./line-picker";

export const receiverKey = (r: Receiver) => `${r.kind}|${r.ref}|${r.projectId ?? ""}`;
const NEEDS_CONFIRMER: Receiver["kind"][] = ["party", "apartment", "floor"];
const KIND_LABEL: Record<Receiver["kind"], string> = { user: "أشخاص", party: "مقاولون", apartment: "شقق وطوابق", floor: "شقق وطوابق", warehouse: "مستودع" };
/** "سائق · مشروع بركة" → role / project parts of Receiver.sub */
const roleOf = (sub: string) => sub.split(" · ")[0] || "أشخاص";
const projectOf = (sub: string) => sub.split(" · ").slice(1).join(" · ");
/** the warehouse kind label ("مستودع") repeated next to a warehouse name is noise */
const subText = (r: Receiver) => (r.kind === "warehouse" || !r.sub ? "" : ` — ${r.sub}`);

/**
 * ONE recipient chooser for every handover/delivery form: people through PersonPicker (last 3 as quick buttons, drivers
 * first when `driversFirst`), the target project as a real select, other receivers (contractor, apartment, warehouse) in a
 * second select, and the confirmer when the receiver is not a user.
 */
export function useRecipient({ receivers, only, quick = [], driversFirst = false, label = "لمن التسليم؟" }: { receivers: Receiver[]; only?: Receiver["kind"][]; quick?: string[]; driversFirst?: boolean; label?: string }) {
  const onlyKey = only?.join(",") ?? "";
  const list = useMemo(() => (onlyKey ? receivers.filter((r) => onlyKey.split(",").includes(r.kind)) : receivers), [receivers, onlyKey]);
  const [to, setTo] = useState("");
  const [confirmer, setConfirmer] = useState("");
  const [confirmers, setConfirmers] = useState<{ id: string; name: string; role: string }[]>([]);
  const target = list.find((r) => receiverKey(r) === to) ?? null;
  const needsConfirmer = !!target && NEEDS_CONFIRMER.includes(target.kind);

  const users = useMemo(() => {
    const m = new Map<string, Receiver[]>();
    for (const r of list.filter((x) => x.kind === "user")) m.set(r.ref, [...(m.get(r.ref) ?? []), r]);
    return m;
  }, [list]);
  const people = useMemo<PersonOption[]>(() => {
    const arr = [...users.entries()].map(([ref, vs]) => ({ id: ref, name: vs[0].label, role: roleOf(vs[0].sub) }));
    return driversFirst ? arr.sort((a, b) => Number(/سائق/.test(b.role)) - Number(/سائق/.test(a.role))) : arr;
  }, [users, driversFirst]);
  const others = useMemo(() => list.filter((r) => r.kind !== "user"), [list]);
  const variants = target?.kind === "user" ? users.get(target.ref) ?? [] : [];

  const choose = useCallback((key: string) => {
    setTo(key);
    setConfirmer("");
    setConfirmers([]);
    const r = list.find((x) => receiverKey(x) === key);
    if (r?.kind === "user") void rememberChoiceAction("person", r.ref);
    if (r && NEEDS_CONFIRMER.includes(r.kind) && r.projectId) confirmersAction(r.projectId).then((res) => res.ok && setConfirmers(res.data ?? []));
  }, [list]);
  const chooseUser = (ref: string) => {
    const vs = users.get(ref);
    if (vs?.length) choose(receiverKey(vs[0]));
  };
  /** preselect by kind + ref (+ project when it exists) */
  const preselect = useCallback((kind: Receiver["kind"], ref: string, project: string | null = null) => {
    const r = list.find((x) => x.kind === kind && x.ref === ref && (x.projectId ?? null) === project) ?? list.find((x) => x.kind === kind && x.ref === ref);
    if (r) choose(receiverKey(r));
  }, [list, choose]);
  const reset = useCallback(() => { setTo(""); setConfirmer(""); setConfirmers([]); }, []);

  const element = (
    <div className="space-y-3">
      {people.length > 0 && (
        <Field label={label} required>
          <PersonPicker people={people} value={target?.kind === "user" ? target.ref : null} onChange={chooseUser} label="اختر الشخص" quick={quick} />
        </Field>
      )}
      {variants.length > 0 && (
        <Field label="المشروع المستهدف">
          {variants.length > 1 ? (
            <select className={selectClass} aria-label="المشروع المستهدف" value={to} onChange={(e) => choose(e.target.value)}>
              {variants.map((v) => (
                <option key={receiverKey(v)} value={receiverKey(v)}>
                  {projectOf(v.sub) || "بدون مشروع"}
                </option>
              ))}
            </select>
          ) : (
            <p aria-label="المشروع المستهدف" className="flex h-12 items-center rounded-md border bg-muted/40 px-3 text-muted-foreground">{projectOf(variants[0].sub) || "بدون مشروع"}</p>
          )}
        </Field>
      )}
      {others.length > 0 && (
        <Field label={people.length ? "أو" : label}>
          <select className={selectClass} aria-label="مستلم آخر" value={target && target.kind !== "user" ? to : ""} onChange={(e) => e.target.value && choose(e.target.value)}>
            <option value="">{people.length ? "مقاول / شقة / مستودع…" : "اختر…"}</option>
            {(["party", "apartment", "warehouse"] as const).map((k) => {
              const rs = others.filter((r) => (k === "apartment" ? r.kind === "apartment" || r.kind === "floor" : r.kind === k));
              return rs.length ? (
                <optgroup key={k} label={KIND_LABEL[k]}>
                  {rs.map((r) => (
                    <option key={receiverKey(r)} value={receiverKey(r)}>
                      {r.label}
                      {subText(r)}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </select>
        </Field>
      )}
      {needsConfirmer && (
        <Field label="من يؤكد الاستلام؟" required hint="يصله إشعار ويبقى التسليم معلقاً حتى يؤكد.">
          <select className={selectClass} value={confirmer} onChange={(e) => setConfirmer(e.target.value)} aria-label="من يؤكد الاستلام">
            <option value="">اختر…</option>
            {confirmers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.role}
              </option>
            ))}
          </select>
        </Field>
      )}
    </div>
  );
  return { element, target, confirmer, needsConfirmer, ready: !!target && (!needsConfirmer || !!confirmer), preselect, reset };
}
