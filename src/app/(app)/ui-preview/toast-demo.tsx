"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function ToastDemo() {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => toast.success("تم الإرسال للسائق أحمد ✓")}>سلّمت</Button>
        <Button variant="success" onClick={() => toast.success("تم تأكيد الاستلام ✓")}>
          استلمت
        </Button>
        <Button variant="danger" onClick={() => toast.error("تم إرسال البلاغ للمدير والأدمن")}>
          بلاغ
        </Button>
        <Button variant="orange">استلام فائض مرتجع</Button>
        <Button variant="outline">ثانوي</Button>
        <Button variant="secondary">إلغاء</Button>
      </div>
      <div className="max-w-md">
        <Button
          size="block"
          variant="success"
          onClick={() =>
            toast.success("تم التسليم لأحمد ✓", {
              duration: 10000,
              action: { label: "تراجع", onClick: () => toast("تم التراجع عن التسليم") },
            })
          }
        >
          تم إنجاز الصيانة · إنهاء العملية
        </Button>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          سيُرسل الإشعار فوراً للمدير والأدمن لتوليد رابط تقييم الزبون
        </p>
      </div>
    </div>
  );
}
