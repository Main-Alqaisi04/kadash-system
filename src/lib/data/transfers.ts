import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Condition } from "@/lib/import/normalize";
import type { TransferType } from "@/lib/ui-labels";

/** Tasks, pending transfers and the pickers for the Phase 3 workflows. Everything runs as the signed-in user (RLS). */

export type TaskLine = {
  id: string;
  itemName: string;
  unitName: string;
  qty: number;
  qtyReceived: number | null;
  condition: Condition;
  photoUrl: string | null;
};

export type TaskType = "receive" | "deliver" | "return" | "incident" | "maintenance" | "approval" | "evaluation" | "request";
export type TaskSla = "new" | "pending" | "late";

export type TaskRow = {
  id: string;
  type: TaskType;
  title: string;
  details: string | null;
  createdAt: string;
  sla: TaskSla;
  /** the transfer the task is about (receive / deliver / incident) */
  transfer: { id: string; docNo: string; type: TransferType; status: string; notes: string | null; from: string | null; to: string | null; sentAt: string | null; lines: TaskLine[] } | null;
  /** for "return" tasks: the operation (chain) id */
  chainId: string | null;
  /** what the task is about, for approval / request / incident tasks that open a detail page */
  refTable: string | null;
  refId: string | null;
};

type SlaSetting = Record<string, { warn: number; late: number }>;

function slaOf(createdAt: string, limits: { warn: number; late: number }): TaskSla {
  const hours = (Date.now() - new Date(createdAt).getTime()) / 3_600_000;
  return hours >= limits.late ? "late" : hours >= limits.warn ? "pending" : "new";
}

const RANK: Record<TaskSla, number> = { late: 0, pending: 1, new: 2 };

/** My open tasks, late first, then pending, then new (DESIGN.md: مهامي). */
export async function getMyTasks(userId: string): Promise<TaskRow[]> {
  const supabase = await createClient();
  const [{ data: tasks, error }, { data: setting }] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, type, title, details, created_at, ref_table, ref_id")
      .eq("assignee_id", userId)
      .eq("status", "open")
      .order("created_at"),
    supabase.from("settings").select("value").eq("key", "sla").maybeSingle(),
  ]);
  if (error) throw error;
  const sla = (setting?.value ?? {}) as SlaSetting;
  const limitsFor = (type: string) =>
    type === "return" ? (sla.custody_open ?? { warn: 72, late: 168 }) : type === "incident" ? (sla.incident ?? { warn: 24, late: 72 }) : type === "evaluation" ? (sla.evaluation ?? { warn: 72, late: 168 }) : type === "maintenance" ? (sla.maintenance ?? { warn: 24, late: 48 }) : type === "approval" ? (sla.approval ?? { warn: 24, late: 48 }) : type === "request" ? (sla.material_request ?? { warn: 4, late: 24 }) : (sla.handover ?? { warn: 4, late: 24 });

  const transferIds = [...new Set((tasks ?? []).filter((t) => t.ref_table === "transfers" && t.type !== "return").map((t) => t.ref_id as string))];
  type TrDb = {
    id: string;
    doc_no: string;
    type: TransferType;
    status: string;
    notes: string | null;
    from_holder: string | null;
    to_holder: string | null;
    sent_at: string | null;
    transfer_lines: {
      id: string;
      qty: number | string;
      qty_received: number | string | null;
      condition: Condition;
      photo_path: string | null;
      items: { name: string } | null;
      units: { name: string } | null;
    }[];
  };
  const byId = new Map<string, TrDb>();
  if (transferIds.length) {
    const { data } = await supabase
      .from("transfers")
      .select("id, doc_no, type, status, notes, from_holder, to_holder, sent_at, transfer_lines(id, qty, qty_received, condition, photo_path, items(name), units(name))")
      .in("id", transferIds);
    for (const t of (data ?? []) as unknown as TrDb[]) byId.set(t.id, t);
  }

  // photos of shortages: signed by the server for lines the user can already read
  const paths = [...byId.values()].flatMap((t) => t.transfer_lines.map((l) => l.photo_path)).filter(Boolean) as string[];
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data } = await createAdminClient().storage.from("transfer-photos").createSignedUrls(paths, 3600);
    for (const u of data ?? []) if (u.path && u.signedUrl) urls.set(u.path, u.signedUrl);
  }

  const holderMap = await getHolders();
  const rows: TaskRow[] = (tasks ?? []).map((t) => {
    const tr = t.ref_table === "transfers" && t.type !== "return" ? byId.get(t.ref_id as string) : undefined;
    return {
      id: t.id,
      type: t.type as TaskType,
      title: t.title,
      details: t.details,
      createdAt: t.created_at,
      sla: slaOf(t.created_at, limitsFor(t.type)),
      chainId: t.type === "return" ? (t.ref_id as string) : null,
      refTable: t.ref_table as string | null,
      refId: t.ref_id as string | null,
      transfer: tr
        ? {
            id: tr.id,
            docNo: tr.doc_no,
            type: tr.type,
            status: tr.status,
            notes: tr.notes,
            // the holder row may be hidden from this user by RLS (a warehouse): the task title carries the label ("استلام من X")
            from: (tr.from_holder ? holderMap.get(tr.from_holder)?.name : null) ?? (String(t.title ?? "").startsWith("استلام من ") ? String(t.title).slice(10) : null),
            to: (tr.to_holder ? holderMap.get(tr.to_holder)?.name : null) ?? (String(t.title ?? "").startsWith("بانتظار تأكيد ") ? String(t.title).slice(13) : null),
            sentAt: tr.sent_at,
            lines: tr.transfer_lines.map((l) => ({
              id: l.id,
              itemName: l.items?.name ?? "—",
              unitName: l.units?.name ?? "",
              qty: Number(l.qty),
              qtyReceived: l.qty_received == null ? null : Number(l.qty_received),
              condition: l.condition,
              photoUrl: l.photo_path ? (urls.get(l.photo_path) ?? null) : null,
            })),
          }
        : null,
    };
  });
  return rows.sort((a, b) => RANK[a.sla] - RANK[b.sla] || a.createdAt.localeCompare(b.createdAt));
}

export type Receiver = { kind: "user" | "party" | "apartment" | "floor" | "warehouse"; ref: string; projectId: string | null; label: string; sub: string };

/** Who the current user may deliver to (allowed_receivers). */
export async function getReceivers(): Promise<Receiver[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("allowed_receivers");
  if (error) throw error;
  return ((data ?? []) as { kind: Receiver["kind"]; ref: string; project_id: string | null; label: string; sub: string }[]).map((r) => ({
    kind: r.kind,
    ref: r.ref,
    projectId: r.project_id,
    label: r.label,
    sub: r.sub,
  }));
}

export type RecentTransfer = {
  id: string;
  docNo: string;
  type: TransferType;
  status: string;
  from: string | null;
  to: string | null;
  source: string | null;
  at: string | null;
  notes: string | null;
  lines: { name: string; qty: number; received: number | null; unit: string; condition: Condition }[];
};

export async function getRecentTransfers(types: TransferType[], statuses: string[], limit = 20): Promise<RecentTransfer[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("recent_transfers", { p_types: types, p_statuses: statuses, p_limit: limit });
  if (error) throw error;
  type Row = {
    id: string;
    doc_no: string;
    type: TransferType;
    status: string;
    from_label: string | null;
    to_label: string | null;
    source_label: string | null;
    sent_at: string | null;
    confirmed_at: string | null;
    notes: string | null;
    lines: { name: string; qty: number; received: number | null; unit: string; condition: Condition }[];
  };
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    docNo: r.doc_no,
    type: r.type,
    status: r.status,
    from: r.from_label,
    to: r.to_label,
    source: r.source_label,
    at: r.confirmed_at ?? r.sent_at,
    notes: r.notes,
    lines: r.lines,
  }));
}

// ---- pickers for the custody action sheets -------------------------------------------------------------------------

import type { PickOption } from "@/components/custody/line-picker";
import { getStock, type HolderInfo, getHolders } from "./stock";

export type HolderStock = { id: string; label: string; options: PickOption[]; consumeOptions: PickOption[] };

/** What each holder holds, shaped for the "سلّمت / أرجعت / استهلكت" forms (only holders with stock). */
export async function getHolderStocks(holders: HolderInfo[]): Promise<HolderStock[]> {
  if (!holders.length) return [];
  const supabase = await createClient();
  const [stock, { data: units }] = await Promise.all([
    getStock({ holderIds: holders.map((h) => h.id) }),
    supabase.from("units").select("name, allow_decimal"),
  ]);
  const decimal = new Set((units ?? []).filter((u) => u.allow_decimal).map((u) => u.name));
  return holders
    .map((h) => {
      const rows = stock.filter((s) => s.holderId === h.id && s.qty > 0);
      const toOption = (s: (typeof rows)[number]): PickOption => ({ itemId: s.itemId, name: s.itemName, unit: s.unitName, condition: s.condition, max: s.qty, decimal: decimal.has(s.unitName), group: s.groupName ?? undefined, itemClass: s.itemClass });
      return {
        id: h.id,
        label: h.kind === "user" ? (h.projectName ?? "بدون مشروع") : `${h.name}${h.projectName ? ` · ${h.projectName}` : ""}`,
        options: rows.map(toOption),
        consumeOptions: rows.filter((s) => s.itemClass === "consumable").map(toOption),
      };
    })
    .filter((h) => h.options.length > 0);
}


// ---- V3 R1-A.5: the receipt screen (one request) ----------------------------------------------------------------------

export type TransferDetail = {
  id: string;
  docNo: string;
  type: TransferType;
  status: string;
  notes: string | null;
  reason: string | null;
  sentAt: string | null;
  confirmedAt: string | null;
  from: string | null;
  to: string | null;
  sender: string | null;
  receiver: string | null;
  reverses: string | null;
  reversedBy: string | null;
  request: string | null;
  canRespond: boolean;
  canCancel: boolean;
  canReverse: boolean;
  lines: { id: string; itemId: string; name: string; unit: string; decimal: boolean; cls: string; qty: number; received: number | null; condition: Condition; conditionReceived: Condition | null }[];
  shortages: { id: string; docNo: string; item: string | null; qty: number; status: string; resolution: string | null; lossUser: string | null }[];
};

export async function getTransferDetail(id: string): Promise<TransferDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("transfer_detail", { p_id: id });
  if (error) throw error;
  if (!data) return null;
  const d = data as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    id: d.id, docNo: d.doc_no, type: d.type, status: d.status, notes: d.notes, reason: d.reason, sentAt: d.sent_at, confirmedAt: d.confirmed_at,
    from: d.from, to: d.to, sender: d.sender, receiver: d.receiver, reverses: d.reverses, reversedBy: d.reversed_by, request: d.request,
    canRespond: !!d.can_respond, canCancel: !!d.can_cancel, canReverse: !!d.can_reverse,
    lines: (d.lines ?? []).map((l: Record<string, any>) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
      id: l.id, itemId: l.item_id, name: l.name, unit: l.unit, decimal: !!l.decimal, cls: l.class, qty: Number(l.qty),
      received: l.received === null ? null : Number(l.received), condition: l.condition, conditionReceived: l.condition_received,
    })),
    shortages: (d.shortages ?? []).map((x: Record<string, any>) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
      id: x.id, docNo: x.doc_no, item: x.item, qty: Number(x.qty), status: x.status, resolution: x.resolution, lossUser: x.loss_user,
    })),
  };
}
