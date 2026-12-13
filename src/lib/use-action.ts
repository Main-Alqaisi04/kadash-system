"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/actions";

/**
 * Run a server action with a pending state and an Arabic toast.
 * The action revalidates the route itself, so the page shows fresh data afterwards.
 */
export function useAction() {
  const [pending, start] = useTransition();
  function run<T>(
    fn: () => Promise<ActionResult<T>>,
    success: string | ((data: T | undefined) => string),
    after?: (data: T | undefined) => void,
  ) {
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(typeof success === "function" ? success(res.data) : success);
        after?.(res.data);
      } else {
        toast.error(res.error);
      }
    });
  }
  return [pending, run] as const;
}
