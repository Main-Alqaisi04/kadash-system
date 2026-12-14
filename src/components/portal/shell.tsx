import { Building2 } from "lucide-react";

/** The public portal frame: company name, one column, large type. No menus, no login. */
export function PortalShell({ company, children }: { company: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-muted/40">
      <header className="border-b bg-card px-4 py-4 text-center">
        <div className="mx-auto flex max-w-lg items-center justify-center gap-2 text-xl font-bold">
          <Building2 className="size-6 text-primary" aria-hidden />
          {company || "خدمة العملاء"}
        </div>
      </header>
      <main className="mx-auto max-w-lg px-4 py-6">{children}</main>
    </div>
  );
}

export function PortalNotice({ company, title, text }: { company: string; title: string; text: string }) {
  return (
    <PortalShell company={company}>
      <div className="rounded-xl border bg-card p-6 text-center">
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="mt-2 text-muted-foreground">{text}</p>
      </div>
    </PortalShell>
  );
}
