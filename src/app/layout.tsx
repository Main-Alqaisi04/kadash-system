import { DigitsFix } from "@/components/common/digits-fix";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { Providers } from "@/components/providers";
import { getBranding } from "@/lib/branding";
import "./globals.css";

const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-plex-arabic",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const { name } = await getBranding();
  return {
    title: { default: name, template: `%s · ${name}` },
    description: "نظام إدارة عمليات شركة الإسكان والتصميم الداخلي",
    applicationName: name,
    appleWebApp: { capable: true, title: name, statusBarStyle: "default" },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1E4F8F" },
    { media: "(prefers-color-scheme: dark)", color: "#121414" },
  ],
};

// Applies local UI preferences before first paint (no flash): "خط كبير" and the collapsed sidebar.
const fontSizeScript = `try{var c=document.documentElement.classList;var f=localStorage.getItem('ops-font-size');if(f==='xlarge')c.add('font-xlarge');else if(f==='small')c.add('font-small');else if(f==='large'||(f===null&&localStorage.getItem('ops-font-large')==='1'))c.add('font-large');if(localStorage.getItem('ops-sun')==='1')c.add('sun');if(localStorage.getItem('ops-sidebar-collapsed')==='1')c.add('sidebar-collapsed')}catch(e){}`;

// iPhone Safari "Request Desktop Website" keeps width=device-width but sends a Macintosh UA with touch: give it a desktop-wide viewport once (no user switch).
const iosDesktopScript = `try{if(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1&&screen.width<800){var m=document.querySelector('meta[name=viewport]');if(!m){m=document.createElement('meta');m.name='viewport';document.head.appendChild(m)}m.content='width=1100, viewport-fit=cover'}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${plexArabic.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: fontSizeScript }} />
        <script dangerouslySetInnerHTML={{ __html: iosDesktopScript }} />
      </head>
      <body className="min-h-full">
        <Providers>{children}<DigitsFix /></Providers>
      </body>
    </html>
  );
}
