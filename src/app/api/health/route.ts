import { connection, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Liveness + database check. Returns no secrets, only whether the DB answered.
export async function GET() {
  await connection();
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.from("app_meta").select("value").eq("key", "schema_phase").single();
    if (error) return NextResponse.json({ ok: false, db: "error" }, { status: 503 });
    return NextResponse.json({ ok: true, db: "ok", schemaPhase: data.value });
  } catch {
    return NextResponse.json({ ok: false, db: "unreachable" }, { status: 503 });
  }
}
