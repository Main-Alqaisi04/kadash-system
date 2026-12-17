"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, FileDown, HardHat, Layers, Pencil, Plus, Printer, QrCode, Trash2, Users, X } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Field, FormSheet } from "@/components/common/form-sheet";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ApartmentRow, FloorRow, MemberRow, PartyRow, ProjectRow } from "@/lib/data/projects";
import { formatNumber } from "@/lib/format";
import { APARTMENT_STATUS_UI, PROJECT_STATUS_UI, type ApartmentStatus } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import {
  addApartmentsAction,
  addBuildingAction,
  addFloorAction,
  addMembersAction,
  deleteApartmentAction,
  deleteBuildingAction,
  deleteFloorAction,
  removeMemberAction,
  updateApartmentAction,
} from "../actions";
import { ProjectForm } from "../project-form";

export type HolderSummary = { id: string; name: string; roleName: string; kind: string; items: number; lines: number; pieces: number };

const TABS: [string, string][] = [
  ["structure", "الهيكل"],
  ["team", "الفريق"],
  ["contractors", "المقاولون"],
  ["custody", "العهدة"],
];
const NONE = "none";

type Dialog =
  | { kind: "building" }
  | { kind: "floor"; buildingId: string; next: number }
  | { kind: "apartments"; floorId: string; floorNo: number; next: number }
  | { kind: "apartment"; apt: ApartmentRow }
  | { kind: "members" }
  | null;

export function ProjectDetail({
  project,
  types,
  members,
  contractors,
  custody,
  candidates,
  managers,
  canEdit,
  isAdmin,
  initialTab,
}: {
  project: ProjectRow;
  types: { id: string; name: string }[];
  members: MemberRow[];
  contractors: PartyRow[];
  custody: HolderSummary[];
  candidates: { id: string; name: string; role: string }[];
  managers: { id: string; name: string }[];
  canEdit: boolean;
  isAdmin: boolean;
  initialTab: string;
}) {
  const [tab, setTab] = useState(TABS.some(([k]) => k === initialTab) ? initialTab : "structure");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [del, setDel] = useState<{ title: string; run: () => void } | null>(null);
  const [pending, run] = useAction();

  function changeTab(t: string) {
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/projects" className="-ms-2 mb-1 inline-flex h-11 items-center gap-1 rounded-md px-2 text-muted-foreground hover:bg-muted hover:text-foreground">
            <ArrowRight className="size-4" />
            المشاريع
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">{project.name}</h1>
            <StatusBadge tone={PROJECT_STATUS_UI[project.status].tone}>{PROJECT_STATUS_UI[project.status].label}</StatusBadge>
          </div>
          <p className="mt-1 text-muted-foreground">
            {project.code ?? "بدون رمز"}
            {project.location ? ` · ${project.location}` : ""} · مدير المشروع: {project.managerName ?? "غير محدد"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <Link href={`/projects/${project.id}/qr`} className={buttonVariants({ variant: "outline" })}>
              <QrCode />
              ملصقات QR للشقق
            </Link>
          )}
          {canEdit && (
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil />
              تعديل المشروع
            </Button>
          )}
        </div>
      </div>

      <Tabs value={tab} onValueChange={changeTab} className="gap-4">
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <TabsList className="w-max">
            {TABS.map(([k, l]) => (
              <TabsTrigger key={k} value={k} className="px-3">
                {l}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {/* الهيكل ------------------------------------------------------------ */}
        <TabsContent value="structure" className="space-y-3">
          {canEdit && (
            <Button onClick={() => setDialog({ kind: "building" })}>
              <Plus />
              إضافة مبنى
            </Button>
          )}
          {project.buildings.length === 0 && (
            <EmptyState icon={Building2} title="لا توجد مبانٍ بعد" description={canEdit ? "أضف مبنى ثم طوابقه ثم شققه." : undefined} />
          )}
          {project.buildings.map((b) => {
            const nextFloor = b.floors.length ? Math.max(...b.floors.map((f) => f.number)) + 1 : 1;
            return (
              <section key={b.id} className="rounded-lg border bg-card">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
                  <h2 className="flex items-center gap-2 text-lg font-bold">
                    <Building2 className="size-5 text-muted-foreground" />
                    {b.name}
                    <span className="text-sm font-normal text-muted-foreground">
                      {b.floors.length} طوابق · {b.floors.reduce((n, f) => n + f.apartments.length, 0)} شقة
                    </span>
                  </h2>
                  {canEdit && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "floor", buildingId: b.id, next: nextFloor })}>
                        <Layers />
                        إضافة طابق
                      </Button>
                      {b.floors.length === 0 && (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`حذف ${b.name}`}
                          onClick={() => setDel({ title: `حذف ${b.name}؟`, run: () => run(() => deleteBuildingAction(b.id), "تم حذف المبنى") })}
                        >
                          <Trash2 className="text-danger" />
                        </Button>
                      )}
                    </div>
                  )}
                </header>
                <div className="divide-y">
                  {b.floors.length === 0 && <p className="p-3 text-muted-foreground">لا توجد طوابق.</p>}
                  {b.floors.map((f) => (
                    <FloorBlock
                      key={f.id}
                      floor={f}
                      canEdit={canEdit}
                      onAdd={() =>
                        setDialog({
                          kind: "apartments",
                          floorId: f.id,
                          floorNo: f.number,
                          next: f.apartments.length
                            ? Math.max(...f.apartments.map((a) => Number(a.number) || 0)) + 1
                            : f.number * 100 + 1,
                        })
                      }
                      onEdit={(apt) => setDialog({ kind: "apartment", apt })}
                      onDeleteFloor={() =>
                        setDel({ title: `حذف الطابق ${f.number}؟`, run: () => run(() => deleteFloorAction(f.id), "تم حذف الطابق") })
                      }
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </TabsContent>

        {/* الفريق ------------------------------------------------------------- */}
        <TabsContent value="team" className="space-y-3">
          {isAdmin && (
            <Button onClick={() => setDialog({ kind: "members" })}>
              <Plus />
              إضافة عضو
            </Button>
          )}
          <div className="rounded-lg border bg-card">
            <div className="flex items-center gap-3 border-b bg-primary-soft/40 p-3">
              <HardHat className="size-5 text-primary" />
              <div>
                <p className="font-bold">{project.managerName ?? "لم يُحدد مدير المشروع"}</p>
                <p className="text-sm text-muted-foreground">مدير المشروع</p>
              </div>
            </div>
            {members.length === 0 ? (
              <p className="p-3 text-muted-foreground">لا يوجد أعضاء مرتبطون بالمشروع.</p>
            ) : (
              <ul className="divide-y">
                {members.map((m) => (
                  <li key={m.linkId} className="flex min-h-14 items-center justify-between gap-2 p-3">
                    <div>
                      <p className="font-medium">{m.fullName}</p>
                      <p className="text-sm text-muted-foreground">{m.roleName}</p>
                    </div>
                    {isAdmin && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          setDel({
                            title: `إزالة ${m.fullName} من المشروع؟`,
                            run: () => run(() => removeMemberAction(m.linkId), "تمت إزالة العضو"),
                          })
                        }
                      >
                        <X />
                        إزالة
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        {/* المقاولون ---------------------------------------------------------- */}
        <TabsContent value="contractors" className="space-y-3">
          {isAdmin && (
            <Link href="/settings?tab=parties" className={buttonVariants({ variant: "outline" })}>
              إدارة الجهات الخارجية
            </Link>
          )}
          {contractors.length === 0 ? (
            <EmptyState icon={Users} title="لا يوجد مقاولون لهذا المشروع" description="المقاول جهة خارجية تستلم عهدة ولا تدخل النظام." />
          ) : (
            <ul className="divide-y rounded-lg border bg-card">
              {contractors.map((c) => {
                const held = custody.find((h) => h.kind === "party" && h.name === c.name);
                return (
                  <li key={c.id} className="flex min-h-14 flex-wrap items-center justify-between gap-2 p-3">
                    <div>
                      <p className="font-medium">{c.name}</p>
                      <p className="text-sm text-muted-foreground" dir="auto">
                        {c.phone ?? "بدون هاتف"}
                        {held ? ` · ${held.items} مادة في عهدته` : " · لا عهدة"}
                      </p>
                    </div>
                    {held && <PdfLink holder={held.id} label="إستلام عهدة" />}
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>

        {/* العهدة ------------------------------------------------------------- */}
        <TabsContent value="custody" className="space-y-3">
          {custody.length > 0 && (
            <a href={`/api/pdf/custody?project=${project.id}`} target="_blank" rel="noopener" className={buttonVariants()}>
              <Printer />
              طباعة كل عهد المشروع
            </a>
          )}
          {custody.length === 0 ? (
            <EmptyState icon={HardHat} title="لا توجد عهدة في هذا المشروع" description="تظهر هنا بعد استيراد الرصيد الافتتاحي أو أول تسليم." />
          ) : (
            <ul className="divide-y rounded-lg border bg-card">
              {custody.map((h) => (
                <li key={h.id} className="flex min-h-16 flex-wrap items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="font-bold">{h.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {h.roleName} · {h.items} مادة · {formatNumber(h.pieces)} قطعة
                    </p>
                  </div>
                  <PdfLink holder={h.id} label="طباعة إستلام عهدة" />
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>

      {/* dialogs */}
      {canEdit && (
        <ProjectForm
          open={editOpen}
          onOpenChange={setEditOpen}
          managers={managers}
          initial={{
            id: project.id,
            name: project.name,
            code: project.code ?? "",
            location: project.location ?? "",
            status: project.status,
            managerId: project.managerId,
          }}
        />
      )}
      <BuildingSheet open={dialog?.kind === "building"} onClose={() => setDialog(null)} projectId={project.id} />
      {dialog?.kind === "floor" && <FloorSheet buildingId={dialog.buildingId} next={dialog.next} onClose={() => setDialog(null)} />}
      {dialog?.kind === "apartments" && (
        <ApartmentsSheet floorId={dialog.floorId} floorNo={dialog.floorNo} next={dialog.next} types={types} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === "apartment" && (
        <ApartmentSheet
          apt={dialog.apt}
          types={types}
          onClose={() => setDialog(null)}
          onDelete={() =>
            setDel({
              title: `حذف الشقة ${dialog.apt.number}؟`,
              run: () => run(() => deleteApartmentAction(dialog.apt.id), "تم حذف الشقة", () => setDialog(null)),
            })
          }
        />
      )}
      {dialog?.kind === "members" && <MembersSheet projectId={project.id} candidates={candidates} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={del?.title ?? ""}
        description="يمكن الحذف فقط إذا لم يكن مستخدماً في أي مكان."
        confirmLabel="حذف"
        pending={pending}
        onConfirm={() => {
          del?.run();
          setDel(null);
        }}
      />
    </div>
  );
}

function PdfLink({ holder, label }: { holder: string; label: string }) {
  return (
    <a href={`/api/pdf/custody?holder=${holder}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
      <FileDown />
      {label}
    </a>
  );
}

function FloorBlock({
  floor,
  canEdit,
  onAdd,
  onEdit,
  onDeleteFloor,
}: {
  floor: FloorRow;
  canEdit: boolean;
  onAdd: () => void;
  onEdit: (a: ApartmentRow) => void;
  onDeleteFloor: () => void;
}) {
  return (
    <div className="space-y-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          الطابق {floor.number}
          {floor.name ? ` · ${floor.name}` : ""}
          <span className="ms-2 text-sm text-muted-foreground">{floor.apartments.length} شقة</span>
        </p>
        {canEdit && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={onAdd}>
              <Plus />
              إضافة شقق
            </Button>
            {floor.apartments.length === 0 && (
              <Button size="icon-sm" variant="ghost" aria-label={`حذف الطابق ${floor.number}`} onClick={onDeleteFloor}>
                <Trash2 className="text-danger" />
              </Button>
            )}
          </div>
        )}
      </div>
      {floor.apartments.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {floor.apartments.map((a) => {
            const st = APARTMENT_STATUS_UI[a.status];
            const Comp = canEdit ? "button" : "div";
            return (
              <Comp
                key={a.id}
                {...(canEdit ? { type: "button" as const, onClick: () => onEdit(a) } : {})}
                className={cn(
                  "min-h-16 rounded-md border p-2 text-start",
                  canEdit && "transition-colors hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                )}
              >
                <p className="font-bold tabular-nums">شقة {a.number}</p>
                <p className="truncate text-xs text-muted-foreground">{a.typeName ?? "بدون نموذج"}</p>
                <StatusBadge tone={st.tone} className="mt-1 h-6 text-xs">
                  {st.label}
                </StatusBadge>
              </Comp>
            );
          })}
        </div>
      )}
    </div>
  );
}

function BuildingSheet({ open, onClose, projectId }: { open: boolean; onClose: () => void; projectId: string }) {
  const [name, setName] = useState("");
  const [pending, run] = useAction();
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="إضافة مبنى"
      pending={pending}
      onSubmit={() =>
        run(() => addBuildingAction(projectId, name), `تمت إضافة "${name.trim()}"`, () => {
          setName("");
          onClose();
        })
      }
    >
      <Field id="b-name" label="اسم المبنى" required>
        <Input id="b-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="مبنى A" />
      </Field>
    </FormSheet>
  );
}

function FloorSheet({ buildingId, next, onClose }: { buildingId: string; next: number; onClose: () => void }) {
  const [num, setNum] = useState(String(next));
  const [name, setName] = useState("");
  const [pending, run] = useAction();
  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="إضافة طابق"
      pending={pending}
      onSubmit={() => run(() => addFloorAction(buildingId, Number(num), name), `تمت إضافة الطابق ${num}`, onClose)}
    >
      <Field id="f-num" label="رقم الطابق" required>
        <Input id="f-num" inputMode="numeric" value={num} onChange={(e) => setNum(e.target.value)} />
      </Field>
      <Field id="f-name" label="اسم الطابق" hint="اختياري، مثل: الأرضي">
        <Input id="f-name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
    </FormSheet>
  );
}

function ApartmentsSheet({
  floorId,
  floorNo,
  next,
  types,
  onClose,
}: {
  floorId: string;
  floorNo: number;
  next: number;
  types: { id: string; name: string }[];
  onClose: () => void;
}) {
  const [count, setCount] = useState("4");
  const [start, setStart] = useState(String(next));
  const [type, setType] = useState(NONE);
  const [pending, run] = useAction();
  const c = Number(count);
  const s = Number(start);
  const preview = Number.isInteger(c) && c > 0 && Number.isInteger(s) && c <= 50 ? `${s} إلى ${s + c - 1}` : "—";
  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={`إضافة شقق في الطابق ${floorNo}`}
      description={`ستُرقَّم الشقق تلقائياً: ${preview}`}
      pending={pending}
      onSubmit={() =>
        run(() => addApartmentsAction(floorId, c, s, type === NONE ? null : type), (n) => `تمت إضافة ${n} شقق`, onClose)
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field id="a-count" label="عدد الشقق" required>
          <Input id="a-count" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
        </Field>
        <Field id="a-start" label="رقم أول شقة" required>
          <Input id="a-start" inputMode="numeric" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
      </div>
      <Field id="a-type" label="النموذج">
        <TypeSelect id="a-type" value={type} onChange={setType} types={types} />
      </Field>
    </FormSheet>
  );
}

function ApartmentSheet({
  apt,
  types,
  onClose,
  onDelete,
}: {
  apt: ApartmentRow;
  types: { id: string; name: string }[];
  onClose: () => void;
  onDelete: () => void;
}) {
  const [num, setNum] = useState(apt.number);
  const [type, setType] = useState(apt.typeId ?? NONE);
  const [status, setStatus] = useState<ApartmentStatus>(apt.status);
  const [pending, run] = useAction();
  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={`الشقة ${apt.number}`}
      pending={pending}
      onSubmit={() =>
        run(() => updateApartmentAction(apt.id, { number: num, typeId: type === NONE ? null : type, status }), "تم حفظ الشقة", onClose)
      }
      footer={
        <Button type="button" variant="destructive" className="w-full" onClick={onDelete}>
          <Trash2 />
          حذف الشقة
        </Button>
      }
    >
      <Field id="ap-num" label="رقم الشقة" required>
        <Input id="ap-num" value={num} onChange={(e) => setNum(e.target.value)} />
      </Field>
      <Field id="ap-type" label="النموذج">
        <TypeSelect id="ap-type" value={type} onChange={setType} types={types} />
      </Field>
      <Field id="ap-status" label="الحالة">
        <Select value={status} onValueChange={(s) => setStatus(s as ApartmentStatus)}>
          <SelectTrigger id="ap-status" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(APARTMENT_STATUS_UI) as ApartmentStatus[]).map((k) => (
              <SelectItem key={k} value={k}>
                {APARTMENT_STATUS_UI[k].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </FormSheet>
  );
}

function TypeSelect({ id, value, onChange, types }: { id: string; value: string; onChange: (v: string) => void; types: { id: string; name: string }[] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>بدون نموذج</SelectItem>
        {types.map((t) => (
          <SelectItem key={t.id} value={t.id}>
            {t.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function MembersSheet({
  projectId,
  candidates,
  onClose,
}: {
  projectId: string;
  candidates: { id: string; name: string; role: string }[];
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [pending, run] = useAction();
  const list = candidates.filter((c) => !q.trim() || c.name.includes(q.trim()) || c.role.includes(q.trim()));
  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="إضافة أعضاء للمشروع"
      description="الأعضاء يرون عهدة المشروع حسب صلاحياتهم، ويُربطون تلقائياً عند استيراد الرصيد الافتتاحي."
      pending={pending}
      submitLabel={`إضافة ${picked.size || ""}`.trim()}
      onSubmit={() => run(() => addMembersAction(projectId, [...picked]), `تمت إضافة ${picked.size} أعضاء`, onClose)}
    >
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الدور" aria-label="بحث" />
      {list.length === 0 ? (
        <p className="text-muted-foreground">لا يوجد مستخدمون آخرون.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {list.map((c) => (
            <li key={c.id}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3">
                <Checkbox
                  checked={picked.has(c.id)}
                  onCheckedChange={(v) =>
                    setPicked((p) => {
                      const n = new Set(p);
                      if (v) n.add(c.id);
                      else n.delete(c.id);
                      return n;
                    })
                  }
                />
                <span className="flex-1">{c.name}</span>
                <span className="text-sm text-muted-foreground">{c.role}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </FormSheet>
  );
}
