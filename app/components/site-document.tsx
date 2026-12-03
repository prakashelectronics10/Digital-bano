import localFont from "next/font/local";
import type { ReactNode } from "react";
import { siteCopy, type Locale } from "../lib/site";
import { VisitAnalytics } from "./visit-analytics";
import "../globals.css";

const geist = localFont({
  src: "../../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
});

export function SiteDocument({ children, locale }: { children: ReactNode; locale: Locale }) {
  return (
    <html lang={locale} className={geist.variable}>
      <body>
        <a className="skip-link" href="#main-content">{siteCopy[locale].skip}</a>
        {children}
        <VisitAnalytics />
      </body>
    </html>
  );
}
