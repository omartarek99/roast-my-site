import type { Metadata } from "next";
import type { ReactNode } from "react";
import { RootHtml } from "@/components/RootHtml";
import { t } from "@/lib/i18n/messages";
import { absoluteUrl } from "@/lib/site";

const m = t("ar");

export const metadata: Metadata = {
  metadataBase: new URL(absoluteUrl("")),
  title: m.meta.title,
  description: m.meta.description,
  alternates: { canonical: "/ar", languages: { en: "/", ar: "/ar" } },
  openGraph: { title: m.meta.title, description: m.meta.description, type: "website", locale: "ar" },
};

export default function ArabicLayout({ children }: { children: ReactNode }) {
  return <RootHtml lang="ar">{children}</RootHtml>;
}
