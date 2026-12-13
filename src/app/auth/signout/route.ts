import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Forced sign-out: used when the session is no longer valid (account stopped, signed out everywhere).
 * Clears this device's cookies, then shows the login page with a short reason.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  const reason = request.nextUrl.searchParams.get("reason") === "session" ? "session" : "signout";
  return NextResponse.redirect(new URL(`/login?reason=${reason}`, request.url));
}
