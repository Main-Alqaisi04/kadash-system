import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <SearchX className="size-12 text-muted-foreground" />
      <h1 className="text-2xl font-bold">الصفحة غير موجودة</h1>
      <p className="text-muted-foreground">تأكد من الرابط أو ارجع إلى مهامك.</p>
      <Link href="/tasks" className={buttonVariants()}>
        الرجوع إلى مهامي
      </Link>
    </main>
  );
}
