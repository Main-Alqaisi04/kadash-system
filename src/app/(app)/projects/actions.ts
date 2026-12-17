"use server";

import { ActionError, adminAction, canEditProjects, check, userAction, type ActionResult } from "@/lib/actions";
import type { ApartmentStatus, ProjectStatus } from "@/lib/data/projects";

const t = (v: unknown) => String(v ?? "").trim();
const req = (v: unknown, label: string) => {
  const s = t(v);
  if (!s) throw new ActionError(`اكتب ${label}`);
  return s;
};

export type ProjectInput = {
  id?: string;
  name: string;
  code: string;
  location: string;
  status: ProjectStatus;
  managerId: string | null;
};

export async function saveProjectAction(input: ProjectInput): Promise<ActionResult<string>> {
  return userAction(canEditProjects, async ({ supabase }) => {
    const row = {
      name: req(input.name, "اسم المشروع"),
      code: t(input.code) || null,
      location: t(input.location) || null,
      status: (["active", "paused", "done"] as const).includes(input.status) ? input.status : "active",
      manager_id: input.managerId || null,
    };
    if (input.id) {
      check(await supabase.from("projects").update(row).eq("id", input.id));
      return input.id;
    }
    const { data } = check(await supabase.from("projects").insert(row).select("id").single());
    return data!.id as string;
  });
}

export async function deleteProjectAction(id: string): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    check(await supabase.from("projects").delete().eq("id", id));
  });
}

/** R1B 8: saves the whole floor / apartment layout of a project in one transaction (save_project_structure). */
export async function saveStructureAction(projectId: string, floors: { number: number; apartments: { id: string | null; number: string; area: string | null }[] }[]): Promise<ActionResult<{ floors: number; apartments: number }>> {
  return userAction(canEditProjects, async ({ supabase }) => {
    if (!/^[0-9a-f-]{36}$/i.test(projectId)) throw new ActionError("المشروع غير معروف.");
    if (floors.length > 60 || floors.some((f) => f.apartments.length > 100)) throw new ActionError("العدد كبير جداً: أقصى 60 طابقاً و100 شقة في الطابق.");
    for (const f of floors) for (const a of f.apartments) if (a.area !== null && !(Number(a.area) > 0)) throw new ActionError("المساحة رقم أكبر من صفر.");
    const { data } = check(await supabase.rpc("save_project_structure", { p_project: projectId, p_floors: floors }));
    return data as { floors: number; apartments: number };
  });
}

/** An existing apartment's state (قيد التنفيذ / جاهزة / مُسلَّمة), one tap from the structure screen. */
export async function setApartmentStatusAction(id: string, status: ApartmentStatus): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    if (!(["under_construction", "ready", "handed_over"] as const).includes(status)) throw new ActionError("حالة غير صالحة.");
    check(await supabase.from("apartments").update({ status, handed_over_at: status === "handed_over" ? new Date().toISOString() : null }).eq("id", id));
  });
}

/** Project team (user_projects): admin only. */
export async function addMembersAction(projectId: string, userIds: string[]): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    if (!userIds.length) throw new ActionError("اختر عضواً واحداً على الأقل");
    check(
      await supabase
        .from("user_projects")
        .upsert(userIds.map((u) => ({ user_id: u, project_id: projectId })), {
          onConflict: "user_id,project_id",
          ignoreDuplicates: true,
        }),
    );
  });
}

export async function removeMemberAction(linkId: string): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    check(await supabase.from("user_projects").delete().eq("id", linkId));
  });
}

/** A user's projects (profile tab): replaces the set. */
export async function setUserProjectsAction(userId: string, projectIds: string[]): Promise<ActionResult> {
  return adminAction(async ({ supabase }) => {
    const { data } = check(await supabase.from("user_projects").select("id, project_id").eq("user_id", userId));
    const current = new Map((data ?? []).map((r) => [r.project_id as string, r.id as string]));
    const remove = [...current].filter(([p]) => !projectIds.includes(p)).map(([, id]) => id);
    const add = projectIds.filter((p) => !current.has(p));
    if (remove.length) check(await supabase.from("user_projects").delete().in("id", remove));
    if (add.length) check(await supabase.from("user_projects").insert(add.map((p) => ({ user_id: userId, project_id: p }))));
  });
}
