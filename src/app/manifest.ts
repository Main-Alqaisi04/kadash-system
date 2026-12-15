import type { MetadataRoute } from "next";
import { getBranding } from "@/lib/branding";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const b = await getBranding();
  // an uploaded PNG logo becomes the app icon; anything else keeps the default icons
  const logo = b.logoUrl && /\.png$/i.test(b.logoPath) ? [{ src: b.logoUrl, sizes: "512x512", type: "image/png", purpose: "any" as const }] : null;
  return {
    name: b.name,
    short_name: b.name.length > 12 ? b.name.slice(0, 12) : b.name,
    description: "نظام إدارة عمليات شركة الإسكان والتصميم الداخلي",
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F7F7F5",
    theme_color: "#1E4F8F",
    icons: logo ?? [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
