/** A full-width action bar fixed above the phone bottom nav (static on desktop). Pair it with `pb-24` on the page so it never covers content. */
export function StickyBar({ children }: { children: React.ReactNode }) {
  return <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 space-y-2 border-t bg-background/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">{children}</div>;
}
