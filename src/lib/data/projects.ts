import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

import type { ApartmentStatus, ProjectStatus } from "@/lib/ui-labels";
export type { ApartmentStatus, ProjectStatus };

export type ApartmentRow = { id: string; number: string; status: ApartmentStatus; typeId: string | null; typeName: string | null };
export type FloorRow = { id: string; number: number; name: string | null; apartments: ApartmentRow[] };
export type BuildingRow = { id: string; name: string; floors: FloorRow[] };

export type ProjectRow = {
  id: string;
  code: string | null;
  name: string;
  location: string | null;
  status: ProjectStatus;
  managerId: string | null;
  managerName: string | null;
  buildings: BuildingRow[];
  buildingCount: number;
  apartmentCount: number;
};

type Db = {
  id: string;
  code: string | null;
  name: string;
  location: string | null;
  status: ProjectStatus;
  manager_id: string | null;
  manager: { full_name: string } | null;
  buildings: {
    id: string;
    name: string;
    floors: {
      id: string;
      number: number;
      name: string | null;
      apartments: { id: string; number: string; status: ApartmentStatus; apartment_type_id: string | null; apartment_types: { name: string } | null }[];
    }[];
  }[];
};

const SELECT =
  "id, code, name, location, status, manager_id, manager:users!projects_manager_id_fkey(full_name), " +
  "buildings(id, name, floors(id, number, name, apartments(id, number, status, apartment_type_id, apartment_types(name))))";

function shape(p: Db): ProjectRow {
  const buildings = [...p.buildings]
    .sort((a, b) => a.name.localeCompare(b.name, "ar"))
    .map((b) => ({
      id: b.id,
      name: b.name,
      floors: [...b.floors]
        .sort((x, y) => x.number - y.number)
        .map((f) => ({
          id: f.id,
          number: f.number,
          name: f.name,
          apartments: [...f.apartments]
            .sort((x, y) => x.number.localeCompare(y.number, "en", { numeric: true }))
            .map((a) => ({
              id: a.id,
              number: a.number,
              status: a.status,
              typeId: a.apartment_type_id,
              typeName: a.apartment_types?.name ?? null,
            })),
        })),
    }));
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    location: p.location,
    status: p.status,
    managerId: p.manager_id,
    managerName: p.manager?.full_name ?? null,
    buildings,
    buildingCount: buildings.length,
    apartmentCount: buildings.reduce((n, b) => n + b.floors.reduce((m, f) => m + f.apartments.length, 0), 0),
  };
}

export const listProjects = cache(async (): Promise<ProjectRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select(SELECT).order("name");
  if (error) throw error;
  return ((data ?? []) as unknown as Db[])
    .map(shape)
    .sort((a, b) => a.name.localeCompare(b.name, "ar", { numeric: true }));
});

export async function getProject(id: string): Promise<ProjectRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? shape(data as unknown as Db) : null;
}

export type ApartmentTypeRow = { id: string; name: string; area: number | null; rooms: number | null; notes: string | null };

export async function listApartmentTypes(): Promise<ApartmentTypeRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("apartment_types").select("id, name, area, rooms, notes").order("name");
  if (error) throw error;
  return (data ?? []).map((t) => ({ ...t, area: t.area === null ? null : Number(t.area) })) as ApartmentTypeRow[];
}

export type MemberRow = { linkId: string; userId: string; fullName: string; roleName: string };

export async function projectMembers(projectId: string): Promise<MemberRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_projects")
    .select("id, user_id, users(full_name, roles(name_ar))")
    .eq("project_id", projectId);
  if (error) throw error;
  type Row = { id: string; user_id: string; users: { full_name: string; roles: { name_ar: string } | null } | null };
  return ((data ?? []) as unknown as Row[])
    .map((r) => ({ linkId: r.id, userId: r.user_id, fullName: r.users?.full_name ?? "—", roleName: r.users?.roles?.name_ar ?? "" }))
    .sort((a, b) => a.roleName.localeCompare(b.roleName, "ar") || a.fullName.localeCompare(b.fullName, "ar"));
}

/** project ids per user (for the opening import auto-match and the profile). */
export async function userProjectLinks(): Promise<{ user_id: string; project_id: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("user_projects").select("user_id, project_id");
  if (error) throw error;
  return data ?? [];
}

export type PartyRow = {
  id: string;
  name: string;
  kind: "supplier" | "contractor";
  phone: string | null;
  projectId: string | null;
  notes: string | null;
  active: boolean;
};

export async function listParties(): Promise<PartyRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("external_parties")
    .select("id, name, kind, phone, project_id, notes, active")
    .order("name");
  if (error) throw error;
  return (data ?? []).map((p) => ({ ...p, projectId: p.project_id })) as PartyRow[];
}

export type WarehouseRow = { id: string; name: string; location: string | null; keeperId: string | null; active: boolean; kind: "main" | "project"; projectId: string | null; keeperIds: string[] };
export type VehicleRow = { id: string; plate: string; name: string | null; driverId: string | null; active: boolean };

export async function listWarehouses(): Promise<WarehouseRow[]> {
  const supabase = await createClient();
  const [{ data, error }, { data: ks }] = await Promise.all([
    supabase.from("warehouses").select("id, name, location, keeper_id, active, kind, project_id").order("kind").order("name"),
    supabase.from("warehouse_keepers").select("warehouse_id, user_id"),
  ]);
  if (error) throw error;
  return (data ?? []).map((w) => ({
    id: w.id, name: w.name, location: w.location, keeperId: w.keeper_id, active: w.active,
    kind: (w.kind === "main" ? "main" : "project") as "main" | "project", projectId: w.project_id,
    keeperIds: (ks ?? []).filter((k) => k.warehouse_id === w.id).map((k) => k.user_id),
  }));
}

export async function listVehicles(): Promise<VehicleRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vehicles").select("id, plate, name, driver_id, active").order("plate");
  if (error) throw error;
  return (data ?? []).map((v) => ({ id: v.id, plate: v.plate, name: v.name, driverId: v.driver_id, active: v.active }));
}
