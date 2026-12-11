import type { Metadata } from "next";
import { PRIVACY } from "@/lib/i18n/privacy";
import type { Lang } from "@/lib/roast/schema";
import { SiteFooter, SiteHeader } from "./SiteChrome";

export function privacyMetadata(lang: Lang): Metadata {
  const p = PRIVACY[lang];
  return {
    title: `${p.title} | ${lang === "ar" ? "حمّص موقعي" : "Roast My Site"}`,
    description: p.description,
    alternates: { canonical: lang === "ar" ? "/ar/privacy" : "/privacy", languages: { en: "/privacy", ar: "/ar/privacy" } },
  };
}

export function PrivacyPage({ lang }: { lang: Lang }) {
  const p = PRIVACY[lang];
  const email = process.env.NEXT_PUBLIC_PRIVACY_EMAIL;
  return (
    <>
      <SiteHeader lang={lang} showLangSwitch={false} />
      <main className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        <h1 className="glow-amber text-3xl font-bold sm:text-4xl">{p.title}</h1>
        <p className="mt-2 text-sm text-muted">{p.updated}</p>
        <p className="mt-6 text-lg">{p.intro}</p>
        {p.sections.map((s) => (
          <section key={s.heading} className="mt-10">
            <h2 className="text-xl font-bold text-amber">{s.heading}</h2>
            {s.paragraphs.map((para) => (
              <p key={para} className="mt-3 leading-relaxed">
                {para}
              </p>
            ))}
            {s.list && (
              <ul className="mt-3 list-disc space-y-2 ps-6 leading-relaxed marker:text-amber">
                {s.list.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <section className="mt-10">
          <h2 className="text-xl font-bold text-amber">{p.contactHeading}</h2>
          <p className="mt-3 leading-relaxed">{email ? p.contactWithEmail(email) : p.contactWithoutEmail}</p>
        </section>
      </main>
      <SiteFooter lang={lang} />
    </>
  );
}
