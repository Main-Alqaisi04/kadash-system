"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Live dashboard (decision 54): listens to the given tables with Supabase Realtime and re-renders the
 * page (router.refresh), at most once a second. Realtime respects RLS, so each user only hears his rows.
 */
export function LiveRefresh({ tables, silent = false }: { tables: string[]; silent?: boolean }) {
  const router = useRouter();
  const [live, setLive] = useState(false);
  // set after mount (reading the clock during render breaks Cache Components prerendering); refreshes move it forward
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setUpdatedAt(new Date()), []);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = [...new Set(tables)].sort().join(",");

  useEffect(() => {
    if (!key) return;
    const supabase = createClient();
    const channel = supabase.channel(`dashboard-${Math.random().toString(36).slice(2)}`);
    for (const table of key.split(","))
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          router.refresh();
          setUpdatedAt(new Date());
        }, 1000);
      });
    let cancelled = false;
    // Realtime checks RLS with the user's token; give it the session token before subscribing,
    // otherwise it listens as anonymous and every row is filtered out.
    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      if (data.session) await supabase.realtime.setAuth(data.session.access_token);
      channel.subscribe((status) => setLive(status === "SUBSCRIBED"));
    });
    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [key, router]);

  if (silent) return null;
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
      <span
        aria-hidden
        className={cn("size-2.5 rounded-full", live ? "animate-pulse bg-success" : "bg-muted-foreground/50")}
      />
      <span data-live={live ? "on" : "off"}>{live ? "مباشر" : "غير متصل"}</span>
      {updatedAt && <span>· آخر تحديث {formatTime(updatedAt)}</span>}
    </p>
  );
}
