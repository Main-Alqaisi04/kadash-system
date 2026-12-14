"use client";

import { useLabels } from "@/components/shell/labels";
import { SCREENS } from "@/lib/nav";

const BY_DEFAULT = new Map<string, string>(SCREENS.map((s) => [s.label, s.key]));

/** A page title that follows the admin's renames (التسميات): a title equal to a screen's default name shows its override. */
export function PageTitle({ text }: { text: string }) {
  const labels = useLabels();
  const key = BY_DEFAULT.get(text);
  return <>{(key && labels[key]?.trim()) || text}</>;
}
