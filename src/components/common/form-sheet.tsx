"use client";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/** A side sheet with a form: fields scroll, حفظ / إلغاء stay at the bottom (DESIGN.md: forms). */
export function FormSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  onSubmit,
  pending,
  submitLabel = "حفظ",
  submitVariant = "success",
  hint,
  footer,
  wide,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  onSubmit?: () => void;
  pending?: boolean;
  submitLabel?: string;
  submitVariant?: "success" | "default" | "danger";
  /** grey explanation line under the buttons */
  hint?: string;
  /** extra content above the buttons */
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className={cn("flex w-full flex-col gap-0 p-0", wide ? "sm:max-w-2xl" : "sm:max-w-lg")}>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit?.();
          }}
        >
          <SheetHeader className="border-b p-4">
            <SheetTitle className="text-lg">{title}</SheetTitle>
            {description && <SheetDescription>{description}</SheetDescription>}
          </SheetHeader>
          <div className="flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
          <div className="space-y-2 border-t p-4">
            {footer}
            {onSubmit && (
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Button type="submit" variant={submitVariant} disabled={pending}>
                  {pending ? "جارٍ الحفظ…" : submitLabel}
                </Button>
                <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
                  إلغاء
                </Button>
              </div>
            )}
            {hint && <p className="text-center text-sm text-muted-foreground">{hint}</p>}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

export function Field({
  id,
  label,
  required,
  hint,
  error,
  children,
  className,
}: {
  id?: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id} className="text-base">
        {label}
        {required && <span className="text-danger"> *</span>}
      </Label>
      {children}
      {hint && !error && <p className="text-sm text-muted-foreground">{hint}</p>}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
