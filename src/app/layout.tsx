import type { Metadata } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import React from "react";
import { ThemeProvider } from "@/components/ThemeProvider";
import { I18nProvider } from "@/lib/i18n";
import { Footer } from "@/components/Footer";
import { RouteProgressBar } from "@/components/RouteProgressBar";
import { BackgroundCacheWarmer } from "@/components/BackgroundCacheWarmer";
import { Suspense } from "react";

// Bricolage Grotesque (SIL Open Font License) - Distinctive, hand-crafted vernacular street signage typography inspired by traditional signpainting (Commercial-Safe Barabara alternative)
const displayFont = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  weight: ["500", "600", "700", "800"],
});

// Plus Jakarta Sans (SIL Open Font License) - Clean, modern geometric grotesque for UI & reading
const bodyFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "CXVRE | Discover Favorite Spots Across the Philippines",
  description:
    "Discover neighborhood cafes, dining, and shops across the Philippines. Reserve visits directly with zero account needed.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${displayFont.variable} ${bodyFont.variable}`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var theme = localStorage.getItem('cxvre_theme');
                if (theme === 'dark') {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
              } catch (_) {}
            `,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "CXVRE",
              url: "https://cxvre.com",
              potentialAction: {
                "@type": "SearchAction",
                target: "https://cxvre.com/?q={search_term_string}",
                "query-input": "required name=search_term_string",
              },
            }),
          }}
        />
      </head>
      <body className="antialiased bg-[#FAF8F5] text-[#1C1917] dark:bg-[#0F0F0E] dark:text-[#F5F3EF] selection:bg-stone-300 dark:selection:bg-stone-700/40 min-h-screen flex flex-col justify-between font-sans transition-colors duration-200">
        <Suspense fallback={null}>
          <RouteProgressBar />
        </Suspense>
        <ThemeProvider>
          <I18nProvider>
            <BackgroundCacheWarmer />
            <div className="flex-1 flex flex-col">{children}</div>
            <Footer />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
