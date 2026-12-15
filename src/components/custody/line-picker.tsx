"use client";

import type { Condition } from "@/lib/import/normalize";

/** One pickable thing: an item (+ condition when it comes from a balance) with the most that can be sent. */
export type PickOption = {
  itemId: string;
  name: string;
  unit: string;
  /** set when the option comes from a balance: item + condition are one choice */
  condition?: Condition;
  max?: number;
  decimal?: boolean;
  group?: string;
  itemClass?: "consumable" | "asset" | "tool";
  /** V3: available balance per condition (delivery screens show ALL items; zero = greyed with a warning) */
  balances?: Partial<Record<Condition, number>>;
};

export type PickLine = { key: string; itemId: string; condition: Condition; qty: string };

let seq = 0;
export const newLine = (): PickLine => ({ key: `l${++seq}`, itemId: "", condition: "new", qty: "" });

export const selectClass =
  "h-12 md:h-10 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 [&>option]:bg-popover [&>option]:text-popover-foreground";
