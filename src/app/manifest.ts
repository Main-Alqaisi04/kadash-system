import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "منظومة العمليات",
    short_name: "العمليات",
    description: "نظام إدارة عمليات شركة الإسكان والتصميم الداخلي",
    lang: "ar",
    dir: "rtl",
    start_url: "/tasks",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F7F7F5",
    theme_color: "#1E4F8F",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
