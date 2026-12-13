import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // Phase 0: refresh the session cookie only. Phase 1 adds the redirect to /login for signed-out users.
  const { response } = await updateSession(request);
  return response;
}

export const config = {
  matcher: [
    // Everything except static assets, images, PWA files and the customer portal (/c, /f: no login).
    "/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|c/|f/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
