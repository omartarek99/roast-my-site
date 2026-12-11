import { ChevronRight } from "lucide-react";
import { t } from "@/lib/i18n/messages";
import type { Lang } from "@/lib/roast/schema";
import { heatLevel } from "@/lib/scoring";
import { Suspense } from "react";
import { RoastForm, RoastFormFromParams } from "./RoastForm";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import { HEAT_TEXT } from "./HeatMeter";

export function HomePage({ lang }: { lang: Lang }) {
  const m = t(lang);
  return (
    <>
      <SiteHeader lang={lang} />
      <main className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <section className="pb-14 pt-6 sm:pt-12">
          <h1 className="glow-amber max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">{m.hero.title}</h1>
          <p className="mt-5 max-w-2xl text-lg text-text/90">{m.hero.lead}</p>
          <div className="mt-10 max-w-3xl">
            {/* The static page renders the plain form; re-roast links fill it in from the query string. */}
            <Suspense fallback={<RoastForm lang={lang} />}>
              <RoastFormFromParams lang={lang} />
            </Suspense>
          </div>
        </section>

        <section aria-labelledby="examples-title" className="border-t border-line py-14">
          <h2 id="examples-title" className="text-2xl font-bold">
            {m.examples.title}
          </h2>
          <p className="mt-1 text-muted">{m.examples.note}</p>
          <ul className="mt-8 grid gap-5 md:grid-cols-3">
            {m.examples.items.map((ex) => (
              <li key={ex.domain} className="flex flex-col border border-line bg-ink-2 p-5">
                <p dir="ltr" className="break-all text-sm text-muted">
                  {ex.domain}
                </p>
                <p className={`mt-3 text-4xl font-bold ${HEAT_TEXT[heatLevel(ex.score)]}`}>
                  {ex.score}
                  <span className="text-base text-muted">/100</span>
                </p>
                <p className="mt-3 font-bold">{ex.headline}</p>
                <p className="mt-2 text-text/85">{ex.line}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="how-title" className="border-t border-line py-14">
          <h2 id="how-title" className="text-2xl font-bold">
            {m.how.title}
          </h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {m.how.steps.map((s, i) => (
              <li key={s.title}>
                <p className="glow-amber text-3xl font-bold" aria-hidden>
                  {String(i + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-2 text-lg font-bold">{s.title}</h3>
                <p className="mt-1 text-text/85">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="faq-title" className="border-t border-line py-14">
          <h2 id="faq-title" className="text-2xl font-bold">
            {m.faq.title}
          </h2>
          <div className="mt-6 max-w-3xl divide-y divide-line border-y border-line">
            {m.faq.items.map((item) => (
              <details key={item.q} className="group py-4">
                <summary className="cursor-pointer list-none font-bold marker:hidden hover:text-amber">
                  <ChevronRight
                    aria-hidden
                    className="me-2 inline size-4 text-amber transition-transform group-open:rotate-90 rtl:-scale-x-100 rtl:group-open:rotate-90"
                  />
                  {item.q}
                </summary>
                <p className="mt-3 ps-6 text-text/85">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter lang={lang} />
    </>
  );
}
