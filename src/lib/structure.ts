/** Project structure helpers (floors → apartments), shared by the project form and the structure editor. */
export type AptDraft = { key: string; id?: string; number: string; area: string; status?: "under_construction" | "ready" | "handed_over" };
export type FloorDraft = { key: string; number: number; apartments: AptDraft[] };

let seq = 0;
export const draftKey = () => `d${++seq}`;

/** Apartment number on a floor: floor 3, 2nd apartment → 302 (floor 0 → 1, 2, 3…). */
export const aptNumber = (floor: number, i: number) => String(floor * 100 + i);

/** `count` floors (1…count), each with `perFloor` apartments numbered automatically. */
export function buildFloors(count: number, perFloor: number): FloorDraft[] {
  return Array.from({ length: count }, (_, f) => {
    const number = f + 1;
    return { key: draftKey(), number, apartments: Array.from({ length: perFloor }, (_, i) => ({ key: draftKey(), number: aptNumber(number, i + 1), area: "" })) };
  });
}

/** Give a floor exactly `n` apartments: keep the first ones, add missing ones with the next free numbers. */
export function withApartmentCount(floor: FloorDraft, n: number): FloorDraft {
  if (n <= floor.apartments.length) return { ...floor, apartments: floor.apartments.slice(0, n) };
  const apts = [...floor.apartments];
  const used = new Set(apts.map((a) => a.number));
  for (let i = 1; apts.length < n; i++) {
    const num = aptNumber(floor.number, i);
    if (!used.has(num)) {
      used.add(num);
      apts.push({ key: draftKey(), number: num, area: "" });
    }
  }
  return { ...floor, apartments: apts };
}

/** The payload of save_project_structure. */
export const toPayload = (floors: FloorDraft[]) =>
  floors.map((f) => ({ number: f.number, apartments: f.apartments.map((a) => ({ id: a.id ?? null, number: a.number.trim(), area: a.area.trim() === "" ? null : a.area.trim() })) }));

/** A problem to show before saving (empty or repeated apartment numbers, repeated floors), or null. */
export function structureError(floors: FloorDraft[]): string | null {
  const nums = new Set<number>();
  for (const f of floors) {
    if (nums.has(f.number)) return `الطابق ${f.number} مكرر.`;
    nums.add(f.number);
    const seen = new Set<string>();
    for (const a of f.apartments) {
      const n = a.number.trim();
      if (!n) return `رقم شقة فارغ في الطابق ${f.number}.`;
      if (seen.has(n)) return `الرقم ${n} مكرر في الطابق ${f.number}.`;
      seen.add(n);
    }
  }
  return null;
}
