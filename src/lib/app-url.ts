/**
 * The public base URL of the app (QR stickers, portal links, rating links): NEXT_PUBLIC_APP_URL (e.g. https://ops.company.com),
 * else the address the page was opened on. Set it in production so printed QR codes never depend on the host that served the page.
 */
export function appBaseUrl(fallback: string): string {
  const v = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  return v || fallback;
}
