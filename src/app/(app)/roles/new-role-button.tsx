"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Kind } from "@/lib/permissions";
import { useAction } from "@/lib/use-action";
import { createRoleAction } from "./actions";

export function NewRoleButton() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Kind>("employee");
  const [pending, run] = useAction();
  const router = useRouter();

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-5" />
        إضافة دور
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">إضافة دور</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="role-name" className="text-base">
                اسم الدور
              </Label>
              <Input id="role-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثل: موظف جودة" />
            </div>
            <div className="space-y-2">
              <Label className="text-base">النوع</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as Kind)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="employee">موظف: يرى ما يخصه فقط</SelectItem>
                  <SelectItem value="manager">مدير: يرى فريقه</SelectItem>
                  <SelectItem value="admin">أدمن: يرى ويعدّل كل شيء</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:justify-start">
            <Button
              disabled={pending}
              onClick={() =>
                run(() => createRoleAction(name, kind), `تم إنشاء دور ${name.trim()} ✓`, (id) => {
                  setOpen(false);
                  setName("");
                  if (id) router.push(`/roles/${id}`);
                })
              }
            >
              إنشاء الدور
            </Button>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
