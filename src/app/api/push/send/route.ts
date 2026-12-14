import { NextResponse, type NextRequest } from "next/server";
import { sendPendingPushes } from "@/lib/push";

/**
 * Called by the database (pg_net) when an urgent notification is due, and by the 15-minute check for held ones.
 * It carries no secret: it only sends notifications the database already marked as due, once each.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  const id = typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
  const sent = await sendPendingPushes(id);
  return NextResponse.json({ sent });
}
