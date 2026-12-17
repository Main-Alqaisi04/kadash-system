import type { Metadata } from "next";
import Link from "next/link";
import { History, MapPin } from "lucide-react";
import { PageHeader } from "@/components/common/states";
import { requireScreen } from "@/lib/auth";
import { getItemOptions } from "@/lib/data/waste";
import { getHolders, getItemIndex, getStock } from "@/lib/data/stock";
import { formatDate, formatNumber } from "@/lib/format";
import { CONDITION_UI } from "@/lib/ui-labels";
import { createClient } from "@/lib/supabase/server";
import { WhereSearch } from "./where-search";

export const metadata: Metadata = { title: "وين العدة؟" };

/** «وين العدة؟»: who holds an item now, how many, and since when (from the confirmed ledger). A person opens his custody. */
export default async function Page({ searchParams }: PageProps<"/tools/where">) {
  const me = await requireScreen("projects.tools", "projects.items", "warehouse.stock");
  const sp = await searchParams;
  const itemId = typeof sp.item === "string" && /^[0-9a-f-]{36}$/i.test(sp.item) ? sp.item : "";
  const options = itemId ? [] : await getItemOptions(false);
  let body: React.ReactNode = <WhereSearch items={options.map((o) => ({ id: o.id, name: o.name, unit: o.unit }))} />;
  if (itemId) {
    const supabase = await createClient();
    const [stock, holders, index, { data: moves }] = await Promise.all([
      getStock({ itemId }),
      getHolders(),
      getItemIndex(),
      supabase.from("transfer_lines").select("transfers!inner(to_holder, confirmed_at, status)").eq("item_id", itemId).in("transfers.status", ["confirmed", "partial", "closed"]).order("created_at", { ascending: false }).limit(500),
    ]);
    const since = new Map<string, string>();
    for (const m of (moves ?? []) as unknown as { transfers: { to_holder: string | null; confirmed_at: string | null } }[]) {
      const h = m.transfers.to_holder;
      const at = m.transfers.confirmed_at;
      if (h && at && (!since.has(h) || at > since.get(h)!)) since.set(h, at);
    }
    const name = index.get(itemId)?.name ?? "المادة";
    const rows = stock.filter((s) => s.qty !== 0).map((s) => ({ s, h: holders.get(s.holderId) })).sort((a, b) => b.s.qty - a.s.qty);
    const total = rows.reduce((n, r) => n + r.s.qty, 0);
    body = (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{name}</h2>
          <div className="flex gap-2">
            <Link href={`/items/${itemId}/history`} className="inline-flex h-11 items-center gap-1 rounded-lg border px-3 font-medium hover:bg-muted"><History className="size-4" />سجل المادة</Link>
            <Link href="/tools/where" className="inline-flex h-11 items-center rounded-lg border px-3 font-medium hover:bg-muted">بحث آخر</Link>
          </div>
        </div>
        <p className="text-muted-foreground">الإجمالي المسجل: <b className="text-foreground">{formatNumber(total)}</b></p>
        {!rows.length ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">لا يوجد رصيد مسجل لهذه المادة عند أحد.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {rows.map(({ s, h }) => {
              const link = me.isAdmin && h?.userId ? `/users/${h.userId}` : null;
              const inner = (
                <>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><MapPin className="size-5" aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{h?.name ?? "—"}{h?.projectName ? ` · ${h.projectName}` : ""}</span>
                    <span className="block text-sm text-muted-foreground">
                      {h?.roleName} · {CONDITION_UI[s.condition].label}{since.get(s.holderId) ? ` · منذ ${formatDate(since.get(s.holderId)!)}` : ""}
                    </span>
                  </span>
                  <span className={s.qty < 0 ? "text-lg font-bold text-danger" : "text-lg font-bold"}>{formatNumber(s.qty)} <span className="text-sm font-normal text-muted-foreground">{s.unitName}</span></span>
                </>
              );
              return (
                <li key={`${s.holderId}-${s.condition}`}>
                  {link ? <Link href={link} className="flex items-center gap-3 p-3 hover:bg-muted/40">{inner}</Link> : <div className="flex items-center gap-3 p-3">{inner}</div>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }
  return (
    <>
      <PageHeader title="وين العدة؟" description="ابحث عن أي عدة أو مادة لترى من يحملها الآن وكم وبدءاً من متى." />
      <div className="mx-auto max-w-2xl">{body}</div>
    </>
  );
}
