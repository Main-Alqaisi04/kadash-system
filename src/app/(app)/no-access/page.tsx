import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "لا تملك صلاحية" };

export default function NoAccessPage() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border bg-card px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-warning/12 text-warning">
        <Lock className="size-7" />
      </span>
      <h1 className="text-xl font-bold">لا تملك صلاحية لهذه الصفحة</h1>
      <p className="max-w-sm text-muted-foreground">إذا كنت تحتاجها في عملك، اطلب من الأدمن إظهارها لك.</p>
      <Link href="/" className={buttonVariants({ className: "mt-2" })}>
        الرجوع للرئيسية
      </Link>
    </div>
  );
}
