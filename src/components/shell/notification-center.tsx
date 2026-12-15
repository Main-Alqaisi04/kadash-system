"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { saveSoundMutedAction } from "@/app/(app)/account/prefs-actions";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Ctx = { muted: boolean; setMuted: (m: boolean) => void; unread: number; chime: () => void };
const NotifCtx = createContext<Ctx>({ muted: false, setMuted: () => {}, unread: 0, chime: () => {} });
export const useNotifications = () => useContext(NotifCtx);

/** A short two-tone beep made with Web Audio (no sound file). Urgent = three longer beeps. */
function beep(ctx: AudioContext, urgent: boolean) {
  const tones = urgent ? [880, 660, 880] : [740, 988];
  tones.forEach((f, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = f;
    o.type = "sine";
    const t0 = ctx.currentTime + i * (urgent ? 0.28 : 0.18);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (urgent ? 0.25 : 0.15));
    o.connect(g).connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + (urgent ? 0.26 : 0.16));
  });
}

/** V3 R1-E.27: a light, rising three-note chime after every successful operation. */
function chimeTones(ctx: AudioContext) {
  [660, 880, 1175].forEach((f, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = f;
    o.type = "triangle";
    const t0 = ctx.currentTime + i * 0.11;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    o.connect(g).connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + 0.24);
  });
}

/**
 * V2 C1: every account hears every new notification (Realtime on the user's own rows). The mute switch is saved per user.
 * Browsers (iOS in particular) only allow sound after one tap on the page: the first tap unlocks it.
 */
export function NotificationCenter({ userId, initialMuted, initialUnread, children }: { userId: string; initialMuted: boolean; initialUnread: number; children: React.ReactNode }) {
  const router = useRouter();
  const [muted, setMutedState] = useState(initialMuted);
  const [extra, setExtra] = useState(0);
  const [seen, setSeen] = useState(initialUnread);
  if (seen !== initialUnread) {
    setSeen(initialUnread);
    setExtra(0);
  }
  const mutedRef = useRef(muted);
  const audio = useRef<AudioContext | null>(null);

  const setMuted = useCallback((m: boolean) => {
    setMutedState(m);
    mutedRef.current = m;
    saveSoundMutedAction(m).then((r) => (r.ok ? toast.success(m ? "تم كتم صوت الإشعارات" : "تم تشغيل صوت الإشعارات ✓") : toast.error(r.error)));
  }, []);

  const chime = useCallback(() => {
    if (mutedRef.current) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    audio.current ??= new AC();
    if (audio.current.state === "suspended") void audio.current.resume();
    chimeTones(audio.current);
  }, []);

  useEffect(() => {
    const unlock = () => {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      audio.current ??= new AC();
      if (audio.current.state === "suspended") void audio.current.resume();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`notif-${userId}-${Math.random().toString(36).slice(2)}`);
    let refresh: ReturnType<typeof setTimeout> | null = null;
    channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (payload) => {
      const n = payload.new as { title?: string; body?: string | null; severity?: string };
      setExtra((x) => x + 1);
      toast(n.title ?? "إشعار جديد", { description: n.body ?? undefined });
      if (!mutedRef.current && audio.current && audio.current.state === "running") beep(audio.current, n.severity === "urgent");
      if (refresh) clearTimeout(refresh);
      refresh = setTimeout(() => router.refresh(), 1200);
    });
    let cancelled = false;
    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      if (data.session) await supabase.realtime.setAuth(data.session.access_token);
      channel.subscribe();
    });
    return () => {
      cancelled = true;
      if (refresh) clearTimeout(refresh);
      supabase.removeChannel(channel);
    };
  }, [userId, router]);

  return <NotifCtx.Provider value={{ muted, setMuted, unread: initialUnread + extra, chime }}>{children}</NotifCtx.Provider>;
}

/** Speaker switch next to the bell. */
export function SoundToggle({ className }: { className?: string }) {
  const { muted, setMuted } = useNotifications();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!muted}
      aria-label={muted ? "تشغيل صوت الإشعارات" : "كتم صوت الإشعارات"}
      onClick={() => setMuted(!muted)}
      className={cn("flex size-12 items-center justify-center rounded-lg hover:bg-muted md:size-10", className)}
    >
      {muted ? <VolumeX className="size-6 text-muted-foreground md:size-5" /> : <Volume2 className="size-6 md:size-5" />}
    </button>
  );
}

export function BellLink() {
  const { unread: count } = useNotifications();
  return (
    <Link
      href="/notifications"
      aria-label={count > 0 ? `الإشعارات: ${count} غير مقروءة` : "الإشعارات"}
      className="relative flex size-12 items-center justify-center rounded-lg hover:bg-muted md:size-10"
    >
      <Bell className="size-6 md:size-5" />
      {count > 0 && (
        <span className="absolute top-1.5 end-1.5 flex min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
