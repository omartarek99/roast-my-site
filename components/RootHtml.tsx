import type { ReactNode } from "react";
import { plexArabic, plexMono } from "@/lib/fonts";
import type { Lang } from "@/lib/roast/schema";
import "../app/globals.css";

/** Shared <html>/<body> for the three root layouts (/, /ar, /r/[id]). */
export function RootHtml({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className={`${plexMono.variable} ${plexArabic.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
