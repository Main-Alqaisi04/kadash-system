"use client";

import { createContext, useContext } from "react";

/** Label overrides the admin set in الإعدادات ← التسميات: { key: custom text }. Keys: screen keys, dashboard card keys, section keys. */
const LabelsContext = createContext<Record<string, string>>({});

export function LabelsProvider({ labels, children }: { labels: Record<string, string>; children: React.ReactNode }) {
  return <LabelsContext.Provider value={labels}>{children}</LabelsContext.Provider>;
}

export function useLabels() {
  return useContext(LabelsContext);
}

/** The renamed text for `key`, or the default. */
export function useLabel(key: string, fallback: string) {
  return useContext(LabelsContext)[key]?.trim() || fallback;
}

/** Inline helper for client components: <L k="card.items" d="المواد والأرصدة" /> */
export function L({ k, d }: { k: string; d: string }) {
  return <>{useLabel(k, d)}</>;
}
