import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/common/coming-soon";
import { requireScreen } from "@/lib/auth";
import { SCREENS } from "@/lib/nav";

/**
 * Screens registered in src/lib/nav.ts whose real page comes in a later phase.
 * Anything that is not a registered screen is a 404.
 */
export default async function PlannedScreen({ params }: PageProps<"/[...slug]">) {
  const { slug } = await params;
  const path = "/" + slug.map((s) => decodeURIComponent(s)).join("/");
  const screen = SCREENS.find((s) => s.href === path);
  if (!screen) notFound();
  await requireScreen(screen.key);
  return (
    <ComingSoon
      title={screen.label}
      phase={screen.phase}
      description="هذه الواجهة مسجّلة ومربوطة بالصلاحيات، وتُبنى شاشتها الفعلية في مرحلتها."
    />
  );
}
