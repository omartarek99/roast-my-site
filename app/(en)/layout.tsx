import type { Metadata } from "next";
import type { ReactNode } from "react";
import { RootHtml } from "@/components/RootHtml";
import { t } from "@/lib/i18n/messages";
import { SITE_URL } from "@/lib/site";

const m = t("en");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: m.meta.title,
  description: m.meta.description,
  alternates: { canonical: "/", languages: { en: "/", ar: "/ar" } },
  openGraph: { title: m.meta.title, description: m.meta.description, type: "website", locale: "en" },
};

export default function EnglishLayout({ children }: { children: ReactNode }) {
  return <RootHtml lang="en">{children}</RootHtml>;
}
