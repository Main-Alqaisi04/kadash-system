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

export async function addBuildingAction(projectId: string, name: string): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    check(await supabase.from("buildings").insert({ project_id: projectId, name: req(name, "اسم المبنى") }));
  });
}

export async function renameBuildingAction(id: string, name: string): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    check(await supabase.from("buildings").update({ name: req(name, "اسم المبنى") }).eq("id", id));
  });
}

export async function deleteBuildingAction(id: string): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    check(await supabase.from("buildings").delete().eq("id", id));
  });
}

export async function addFloorAction(buildingId: string, number: number, name: string): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    if (!Number.isInteger(number)) throw new ActionError("اكتب رقم الطابق");
    check(await supabase.from("floors").insert({ building_id: buildingId, number, name: t(name) || null }));
  });
}

export async function deleteFloorAction(id: string): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    check(await supabase.from("floors").delete().eq("id", id));
  });
}

/** Adds `count` apartments numbered from `start` (101, 102, …). */
export async function addApartmentsAction(
  floorId: string,
  count: number,
  start: number,
  typeId: string | null,
): Promise<ActionResult<number>> {
  return userAction(canEditProjects, async ({ supabase }) => {
    if (!Number.isInteger(count) || count < 1 || count > 50) throw new ActionError("عدد الشقق من 1 إلى 50");
    if (!Number.isInteger(start) || start < 0) throw new ActionError("اكتب رقم أول شقة");
    const rows = Array.from({ length: count }, (_, i) => ({
      floor_id: floorId,
      number: String(start + i),
      apartment_type_id: typeId || null,
    }));
    check(await supabase.from("apartments").insert(rows));
    return count;
  });
}

export async function updateApartmentAction(
  id: string,
  input: { number: string; typeId: string | null; status: ApartmentStatus },
): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    const status = (["under_construction", "ready", "handed_over"] as const).includes(input.status)
      ? input.status
      : "under_construction";
    check(
      await supabase
        .from("apartments")
        .update({
          number: req(input.number, "رقم الشقة"),
          apartment_type_id: input.typeId || null,
          status,
          handed_over_at: status === "handed_over" ? new Date().toISOString() : null,
        })
        .eq("id", id),
    );
  });
}

export async function deleteApartmentAction(id: string): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    check(await supabase.from("apartments").delete().eq("id", id));
  });
}

export async function saveApartmentTypeAction(input: {
  id?: string;
  name: string;
  area: string;
  rooms: string;
  notes: string;
}): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    const area = t(input.area) ? Number(input.area) : null;
    const rooms = t(input.rooms) ? Number(input.rooms) : null;
    if ((area !== null && !(area > 0)) || (rooms !== null && !Number.isInteger(rooms))) {
      throw new ActionError("المساحة وعدد الغرف أرقام");
    }
    const row = { name: req(input.name, "اسم النموذج"), area, rooms, notes: t(input.notes) || null };
    if (input.id) check(await supabase.from("apartment_types").update(row).eq("id", input.id));
    else check(await supabase.from("apartment_types").insert(row));
  });
}

export async function deleteApartmentTypeAction(id: string): Promise<ActionResult> {
  return userAction(canEditProjects, async ({ supabase }) => {
    check(await supabase.from("apartment_types").delete().eq("id", id));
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
