"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, ChevronLeft, Plus, Search } from "lucide-react";
import { EmptyState } from "@/components/common/states";
import { StatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PROJECT_STATUS_UI } from "@/lib/ui-labels";
import type { ProjectRow, ProjectStatus } from "@/lib/data/projects";
import { ProjectForm } from "./project-form";

type Row = ProjectRow & { holders: number };
const ALL = "all";

export function ProjectsList({
  projects,
  managers,
  canEdit,
}: {
  projects: Row[];
  managers: { id: string; name: string }[];
  canEdit: boolean;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>(ALL);
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return projects.filter(
      (p) =>
        (!s || p.name.toLowerCase().includes(s) || (p.code ?? "").toLowerCase().includes(s) || (p.managerName ?? "").includes(s)) &&
        (status === ALL || p.status === status),
    );
  }, [projects, q, status]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم المشروع أو الرمز أو المدير" aria-label="بحث" className="ps-10" />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-full md:w-40" aria-label="الحالة">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>كل الحالات</SelectItem>
            {(Object.keys(PROJECT_STATUS_UI) as ProjectStatus[]).map((k) => (
              <SelectItem key={k} value={k}>
                {PROJECT_STATUS_UI[k].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {canEdit && (
          <Button onClick={() => setOpen(true)}>
            <Plus />
            إضافة مشروع
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={projects.length ? "لا توجد مشاريع تطابق البحث" : "لا توجد مشاريع بعد"}
          description={projects.length ? "غيّر كلمة البحث أو الحالة." : canEdit ? "أضف أول مشروع من زر إضافة مشروع." : undefined}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className="group rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold">{p.name}</p>
                  <p className="text-sm text-muted-foreground">{p.code ?? "بدون رمز"}{p.location ? ` · ${p.location}` : ""}</p>
                </div>
                <StatusBadge tone={PROJECT_STATUS_UI[p.status].tone}>{PROJECT_STATUS_UI[p.status].label}</StatusBadge>
              </div>
              <p className="mt-3 text-sm">
                <span className="text-muted-foreground">مدير المشروع: </span>
                {p.managerName ?? <span className="text-warning">غير محدد</span>}
              </p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[
                  ["مباني", p.buildingCount],
                  ["شقق", p.apartmentCount],
                  ["حائزو عهدة", p.holders],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-md bg-muted/60 py-2">
                    <dd className="text-xl font-bold tabular-nums">{v}</dd>
                    <dt className="text-xs text-muted-foreground">{l}</dt>
                  </div>
                ))}
              </dl>
              <span className="mt-3 flex items-center justify-end gap-1 text-sm font-medium text-primary">
                فتح المشروع
                <ChevronLeft className="size-4 transition-transform group-hover:-translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      )}

      {canEdit && <ProjectForm open={open} onOpenChange={setOpen} managers={managers} />}
    </div>
  );
}
