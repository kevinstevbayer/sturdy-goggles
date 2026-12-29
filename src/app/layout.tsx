import type { Metadata, Viewport } from "next";
import { Noto_Sans_Tamil, Nunito_Sans } from "next/font/google";
import "./globals.css";

const nunitoSans = Nunito_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap"
});

const notoSansTamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-tamil",
  display: "swap"
});

export const metadata: Metadata = {
  title: "Metanoia — Be transformed",
  description: "Offline-first Youth Treasure Hunt Operations",
  manifest: "/manifest.webmanifest"
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FEF9F6" },
    { media: "(prefers-color-scheme: dark)", color: "#080808" }
  ]
};

/**
 * Synchronous pre-hydration script: prevents any light/dark or Sunlight flash on reload.
 * Follows system preference when no saved theme exists.
 */
const THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement;var t=localStorage.getItem('th2027_theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}d.dataset.theme=t;var c=localStorage.getItem('th2027_contrast');d.dataset.contrast=c==='high'?'high':'normal';localStorage.removeItem('experience');}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={nunitoSans.variable + " " + notoSansTamil.variable}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased selection:bg-[var(--accent-soft)] selection:text-[var(--text)]">
        {children}
      </body>
    </html>
  );
}
