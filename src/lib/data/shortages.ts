import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ShortageRow = {
  id: string; docNo: string; status: "open" | "investigating" | "closed" | string; resolution: string | null; qty: number; itemName: string; unit: string;
  transferId: string; transferDoc: string; sender: string; receiver: string; senderUser: string | null; lossUser: string | null; createdAt: string; resolvedAt: string | null; note: string | null;
};

export async function listShortages(status: "open" | "closed" | null = null): Promise<ShortageRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("shortages_list", { p_status: status });
  if (error) throw error;
  return ((data ?? []) as Record<string, any>[]).map((r) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    id: r.id, docNo: r.doc_no, status: r.status, resolution: r.resolution, qty: Number(r.qty), itemName: r.item ?? "—", unit: r.unit ?? "",
    transferId: r.transfer_id, transferDoc: r.transfer_doc, sender: r.sender ?? "—", receiver: r.receiver ?? "—", senderUser: r.sender_user, lossUser: r.loss_user,
    createdAt: r.created_at, resolvedAt: r.resolved_at, note: r.note,
  }));
}
