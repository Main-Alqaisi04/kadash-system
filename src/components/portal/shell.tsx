import { Building2 } from "lucide-react";
import { getBranding } from "@/lib/branding";

/** The public portal frame: company name, one column, large type. No menus, no login. */
export async function PortalShell({ company, children }: { company: string; children: React.ReactNode }) {
  const b = await getBranding();
  return (
    <div className="min-h-dvh bg-muted/40">
      <header className="border-b bg-card px-4 py-4 text-center">
        <div className="mx-auto flex max-w-lg items-center justify-center gap-2 text-xl font-bold">
          {b.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={b.logoUrl} alt="" className="h-9 w-auto max-w-[8rem] object-contain" />
          ) : (
            <Building2 className="size-6 text-primary" aria-hidden />
          )}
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
