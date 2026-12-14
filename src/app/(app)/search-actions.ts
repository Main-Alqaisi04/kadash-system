"use server";

import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type SearchHit = { group: string; id: string; label: string; sub?: string; href: string };

const clean = (q: string) => q.trim().replace(/[%,()*\\]/g, " ").slice(0, 60);

/** البحث الشامل: items, people (admin), apartments, transfer / incident / request numbers, ticket numbers. Everything runs as the user, so RLS decides what is found. */
export async function globalSearchAction(raw: string): Promise<SearchHit[]> {
  const q = clean(raw);
  if (q.length < 2) return [];
  const user = await getCurrentUser();
  if (!user) return [];
  const supabase = await createClient();
  const like = `%${q}%`;
  const [items, people, apts, transfers, incidents, requests, tickets] = await Promise.all([
    supabase.from("items").select("id, code, name").or(`name.ilike.${like},code.ilike.${like}`).limit(6),
    user.isAdmin ? supabase.rpc("directory") : Promise.resolve({ data: [] as { id: string; full_name: string; username: string; role_name: string }[] }),
    supabase.from("apartments").select("id, number, floors(buildings(projects(name)))").ilike("number", like).limit(6),
    supabase.from("transfers").select("id, doc_no, type").ilike("doc_no", like).limit(5),
    supabase.from("incidents").select("id, doc_no").ilike("doc_no", like).limit(5),
    supabase.from("material_requests").select("id, doc_no").ilike("doc_no", like).limit(5),
    supabase.from("maintenance_tickets").select("id, ticket_no, problem_type").ilike("ticket_no", like).limit(5),
  ]);
  const hits: SearchHit[] = [];
  for (const r of items.data ?? []) hits.push({ group: "المواد", id: r.id, label: r.name, sub: r.code, href: `/items?q=${encodeURIComponent(r.name)}` });
  const needle = q.toLowerCase();
  for (const p of ((people.data ?? []) as { id: string; full_name: string; username: string; role_name: string }[]).filter((p) => p.full_name.toLowerCase().includes(needle) || p.username.toLowerCase().includes(needle)).slice(0, 6))
    hits.push({ group: "الأشخاص", id: p.id, label: p.full_name, sub: p.role_name, href: `/users/${p.id}` });
  for (const a of (apts.data ?? []) as unknown as { id: string; number: string; floors: { buildings: { projects: { name: string } | null } | null } | null }[])
    hits.push({ group: "الشقق", id: a.id, label: `شقة ${a.number}`, sub: a.floors?.buildings?.projects?.name, href: "/projects/apartments" });
  for (const t of transfers.data ?? []) hits.push({ group: "السندات", id: t.id, label: t.doc_no, href: `/api/pdf/custody?transfer=${t.id}` });
  for (const t of incidents.data ?? []) hits.push({ group: "البلاغات", id: t.id, label: t.doc_no, href: `/reports/${t.id}` });
  for (const t of requests.data ?? []) hits.push({ group: "طلبات المواد", id: t.id, label: t.doc_no, href: `/requests/${t.id}` });
  for (const t of tickets.data ?? []) hits.push({ group: "تذاكر الصيانة", id: t.id, label: t.ticket_no, sub: t.problem_type, href: `/maintenance/${t.id}` });
  return hits;
}
