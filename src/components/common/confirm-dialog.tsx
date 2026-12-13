"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/**
 * Confirm only dangerous actions (DESIGN.md): the title names the action
 * ("إيقاف حساب محمد؟") and the button repeats it ("إيقاف الحساب"), never "نعم".
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  tone = "danger",
  reason,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  tone?: "danger" | "default" | "success";
  /** show a required reason box */
  reason?: { label: string };
  pending?: boolean;
  onConfirm: (reason: string) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setText("");
          setError(null);
        }
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg">{title}</DialogTitle>
          {description && <DialogDescription className="text-base">{description}</DialogDescription>}
        </DialogHeader>
        {reason && (
          <div className="space-y-2">
            <Label htmlFor="confirm-reason" className="text-base">
              {reason.label}
            </Label>
            <Textarea
              id="confirm-reason"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={!!error}
            />
            {error && <p className="text-sm text-danger">{error}</p>}
          </div>
        )}
        <DialogFooter className="gap-2 sm:justify-start">
          <Button
            variant={tone === "danger" ? "danger" : tone === "success" ? "success" : "default"}
            disabled={pending}
            onClick={() => {
              if (reason && !text.trim()) {
                setError("اكتب السبب");
                return;
              }
              onConfirm(text.trim());
            }}
          >
            {pending ? "جارٍ التنفيذ…" : confirmLabel}
          </Button>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
            إلغاء
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
