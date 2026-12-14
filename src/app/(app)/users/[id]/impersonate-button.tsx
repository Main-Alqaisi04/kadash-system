"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserCog } from "lucide-react";
import { startImpersonationAction } from "@/app/auth/impersonate";
import { Button } from "@/components/ui/button";

/** الدخول كهذا المستخدم (admin only). The page refreshes so the new session is picked up everywhere. */
export function ImpersonateButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="orange"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await startImpersonationAction(id);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success(`دخلت كـ ${name}.`);
          router.push("/");
          router.refresh();
        })
      }
    >
      <UserCog className="size-5" />
      الدخول كهذا المستخدم
    </Button>
  );
}
