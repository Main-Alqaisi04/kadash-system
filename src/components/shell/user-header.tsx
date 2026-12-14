"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { CircleUser } from "lucide-react";
import { cn } from "@/lib/utils";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** Small status pill under the name: متصل / ميداني - متاح (field roles) / بلا اتصال. */
export function StatusPill({ field }: { field?: boolean }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
        online ? "bg-success/12 text-success" : "bg-muted text-muted-foreground",
      )}
    >
      <span className={cn("size-1.5 rounded-full", online ? "bg-success" : "bg-muted-foreground")} />
      {online ? (field ? "ميداني - متاح" : "متصل") : "بلا اتصال"}
    </span>
  );
}

/** Header identity: avatar + full name + role + status pill (V2 A1b shared pattern). */
export function UserHeader({ name, roleLabel, field, title }: { name: string; roleLabel: string; field?: boolean; title: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Link href="/account" aria-label="حسابي" className="shrink-0 rounded-full">
        <CircleUser className="size-11 text-muted-foreground" strokeWidth={1.25} />
      </Link>
      <div className="min-w-0 leading-tight">
        <p className="truncate text-[17px] font-bold">{title}</p>
        <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
          <span className="truncate">
            {roleLabel}: {name}
          </span>
          <StatusPill field={field} />
        </p>
      </div>
    </div>
  );
}
