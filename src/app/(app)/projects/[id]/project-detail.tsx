"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, FileDown, HardHat, Pencil, Plus, Printer, QrCode, Users, X } from "lucide-react";
import { FormSheet } from "@/components/common/form-sheet";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { MemberRow, PartyRow, ProjectRow } from "@/lib/data/projects";
import { formatNumber } from "@/lib/format";
import { PROJECT_STATUS_UI } from "@/lib/ui-labels";
import { useAction } from "@/lib/use-action";
import { addMembersAction, removeMemberAction } from "../actions";
import { StructureEditor } from "./structure-editor";
import { ProjectForm } from "../project-form";

export type HolderSummary = { id: string; name: string; roleName: string; kind: string; items: number; lines: number; pieces: number };

const TABS: [string, string][] = [
  ["structure", "الهيكل"],
  ["team", "الفريق"],
  ["contractors", "المقاولون"],
  ["custody", "العهدة"],
];

type Dialog = { kind: "members" } | null;

export function ProjectDetail({
  project,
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
            <>
              <Link href={`/projects/${project.id}/qr`} className={buttonVariants({ variant: "outline" })}>
                <QrCode />
                QR حسب المشروع (ملصقات الشقق)
              </Link>
              <Link href="/customers/portal" className={buttonVariants({ variant: "outline" })}>
                <QrCode />
                QR عام
              </Link>
            </>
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
          {project.buildings.length > 1 && <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">للمشروع {project.buildings.length} مبانٍ؛ هذه الشاشة تعدّل الأول ({project.buildings[0].name}) فقط.</p>}
          <StructureEditor
            key={project.buildings[0]?.floors.map((f) => `${f.id}:${f.apartments.map((a) => `${a.id}${a.number}${a.area ?? ""}`).join(",")}`).join("|") ?? "empty"}
            projectId={project.id}
            floors={project.buildings[0]?.floors ?? []}
            canEdit={canEdit}
          />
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
