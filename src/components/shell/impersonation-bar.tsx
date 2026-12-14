"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { stopImpersonationAction } from "@/app/auth/impersonate";
import { Button } from "@/components/ui/button";

/** Red bar on every screen while an admin is inside another user's account. */
export function ImpersonationBar({ adminName, targetName }: { adminName: string; targetName: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="alert" className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 bg-danger px-4 py-2 text-white">
      <span className="font-bold">
        أنت داخل كـ «{targetName}» ({adminName} خلف الحساب). كل ما تفعله يُسجَّل باسمك في سجل التدقيق.
      </span>
      <Button
        variant="outline"
        disabled={pending}
        className="border-white bg-white text-danger hover:bg-white/90"
        onClick={() =>
          start(async () => {
            const res = await stopImpersonationAction();
            if (!res.ok) {
              toast.error(res.error);
              router.push("/login");
              return;
            }
            toast.success("رجعت إلى حسابك ✓");
            router.push("/users");
            router.refresh();
          })
        }
      >
        رجوع لحسابي
      </Button>
    </div>
  );
}
