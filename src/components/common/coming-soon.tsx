import { Hammer } from "lucide-react";
import { PageHeader } from "./states";

/** Placeholder for screens built in a later phase of BUILD_PLAN.md. */
export function ComingSoon({ title, phase, description }: { title: string; phase: number; description: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed bg-card px-6 py-12 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Hammer className="size-7" />
        </span>
        <p className="text-lg font-bold">هذه الشاشة قيد البناء</p>
        <p className="max-w-md text-muted-foreground">{description}</p>
        <p className="text-sm text-muted-foreground">تُبنى في المرحلة {phase}</p>
      </div>
    </>
  );
}
