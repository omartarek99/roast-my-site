import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Flame, MessageCircle, RotateCcw, Send, Sparkles } from "lucide-react";
import { AreaIcon } from "@/components/AreaIcon";
import { HeatMeter } from "@/components/HeatMeter";
import { LeadForm } from "@/components/LeadForm";
import { RoastLines } from "@/components/RoastLines";
import { ShareBar } from "@/components/ShareBar";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { isUnlocked, UNLOCK_COOKIE } from "@/lib/auth";
import { evidenceText } from "@/lib/i18n/evidence";
import { t } from "@/lib/i18n/messages";
import { loadRoast } from "@/lib/roasts";
import { heatLevel } from "@/lib/scoring";
import { screenshotExpired } from "@/lib/blob-shots";
import { VIZO, absoluteUrl, vizoWhatsAppUrl, withBase } from "@/lib/site";
import { unlockFixes } from "./actions";

const FREE_FIXES = 3;

// Everything on this page (even its language and direction) depends on the saved roast, so a
// streamed placeholder shell would be empty. The lookup is a cached read of an immutable record.
export const instant = false;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const r = await loadRoast(id);
  if (!r) return { title: "Not found", robots: { index: false } };
  const m = t(r.lang);
  const title = `${r.domain}: ${r.score}/100. ${r.roast.headline}`;
  return {
    metadataBase: new URL(absoluteUrl("")),
    title: `${title} | ${m.brand}`,
    description: m.result.shareText(r.domain, r.score),
    // Results are shareable but not search content.
    robots: { index: false, follow: true },
    alternates: { canonical: `/r/${r.id}`, languages: {} },
    openGraph: { title, description: m.footer.disclaimer, type: "article", url: `/r/${r.id}` },
    twitter: { card: "summary_large_image", title, description: m.footer.disclaimer },
  };
}

export default async function ResultPage({ params }: Props) {
  const { id } = await params;
  const r = await loadRoast(id);
  if (!r) notFound();
  const m = t(r.lang);
  const byId = new Map(r.findings.map((f) => [f.id, f]));
  const shareUrl = absoluteUrl(`/r/${r.id}`);
  await connection(); // per-request render: unlock cookie and screenshot expiry
  const unlocked = isUnlocked(r.id, (await cookies()).get(UNLOCK_COOKIE)?.value);
  const shownFixes = unlocked ? r.roast.fixes : r.roast.fixes.slice(0, FREE_FIXES);
  const lockedCount = r.roast.fixes.length - Math.min(FREE_FIXES, r.roast.fixes.length);
  const date = new Intl.DateTimeFormat(r.lang === "ar" ? "ar-QA" : "en-GB", { dateStyle: "medium" }).format(new Date(r.createdAt));
  const vizoWa = vizoWhatsAppUrl(r.lang, r.url, r.score);
  // Screenshots expire with the Blob TTL; don't render a broken image after that.
  const shotExpired = screenshotExpired(r.createdAt);
  const reroastHref = `${r.lang === "ar" ? "/ar" : "/"}?${new URLSearchParams({ url: r.url, tone: r.tone, from: r.id })}`;

  const lines = r.roast.roasts.map((line) => {
    const f = byId.get(line.findingId);
    return {
      area: line.area,
      areaLabel: m.areas[line.area],
      line: line.line,
      evidence: f ? evidenceText(f, r.lang) : m.result.visualEvidence,
    };
  });

  // The (en) root layout owns <html>; the roast's own language and direction apply from here down.
  return (
    <div lang={r.lang} dir={r.lang === "ar" ? "rtl" : "ltr"}>
      <SiteHeader lang={r.lang} showLangSwitch={false} />
      <main className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <p dir="ltr" className="break-all text-sm text-muted">
          <span className="glow-amber">$</span> roast {r.domain} --heat={r.tone}
        </p>

        <section className="mt-6" aria-labelledby="headline">
          <HeatMeter score={r.score} label={m.result.scoreLabel} heatLabel={m.result.heat[heatLevel(r.score)]} />
          <h1 id="headline" className="mt-6 max-w-3xl text-3xl font-bold leading-snug sm:text-4xl">
            {r.roast.headline}
          </h1>
          <p className="mt-2 text-sm text-muted">
            <bdi dir="ltr">{r.domain}</bdi> · {m.result.toneLabel[r.tone]} · {m.result.roastedOn(date)}
          </p>
          {r.speedUnknown && <p className="mt-3 border-s-2 border-amber ps-3 text-sm text-amber">{m.result.speedUnknown}</p>}
        </section>

        <section aria-labelledby="roast-title" className="mt-12 grid gap-8 md:grid-cols-[minmax(0,280px)_1fr]">
          <div>
            {r.hasScreenshot && !shotExpired ? (
              // eslint-disable-next-line @next/next/no-img-element -- stored JPEG served as-is; next/image adds nothing here
              <img
                src={withBase(`/r/${r.id}/screenshot`)}
                alt={m.result.screenshotAlt(r.domain)}
                width={412}
                height={823}
                loading="lazy"
                className="w-full border border-line"
              />
            ) : (
              <p className="border border-dashed border-line p-4 text-sm text-muted">
                {r.hasScreenshot ? m.result.screenshotExpired : m.result.noScreenshot}
              </p>
            )}
          </div>
          <div>
            <h2 id="roast-title" className="flex items-center gap-2 text-2xl font-bold">
              <Flame aria-hidden className="size-6 text-amber" />
              {m.result.roastTitle}
            </h2>
            <div className="mt-6">
              <RoastLines lines={lines} evidenceLabel={m.result.evidence} />
            </div>
          </div>
        </section>

        {r.roast.compliment.line && (
          <section aria-labelledby="compliment-title" className="mt-12 border border-green/40 bg-green/5 p-5">
            <h2 id="compliment-title" className="flex items-center gap-2 text-sm font-bold text-green">
              <Sparkles aria-hidden className="size-4" />
              {m.result.complimentTitle}
            </h2>
            <p className="mt-2 text-lg">{r.roast.compliment.line}</p>
          </section>
        )}

        <section aria-labelledby="fixes-title" className="mt-14">
          <h2 id="fixes-title" className="text-2xl font-bold">
            {m.result.fixesTitle}
          </h2>
          <p className="mt-1 text-muted">{m.result.fixesLead}</p>
          <ol className="mt-6 space-y-4">
            {shownFixes.map((fix, i) => {
              const area = byId.get(fix.findingIds[0])?.area;
              return (
                <li key={i} data-fix className="border border-line bg-ink-2 p-5">
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className={fix.priority === "high" ? "font-bold text-amber" : "text-muted"}>{m.result.priority[fix.priority]}</span>
                    {area && (
                      <span className="flex items-center gap-1 text-muted">
                        <AreaIcon area={area} className="size-4" />
                        {m.areas[area]}
                      </span>
                    )}
                  </p>
                  <h3 className="mt-2 text-lg font-bold">{fix.title}</h3>
                  <p className="mt-2">
                    <span className="font-bold text-muted">{m.result.why}: </span>
                    {fix.why}
                  </p>
                  <p className="mt-1">
                    <span className="font-bold text-muted">{m.result.how}: </span>
                    {fix.how}
                  </p>
                </li>
              );
            })}
          </ol>
          {lockedCount > 0 && (
            <LeadForm action={unlockFixes.bind(null, r.id)} m={m.lead} lang={r.lang} lockedTitle={m.result.lockedTitle(lockedCount)}
              lockedBody={m.result.lockedBody}
              unlocked={unlocked} />
          )}
        </section>

        {(vizoWa || VIZO.briefUrl) && (
          <section aria-labelledby="cta-title" className="mt-14 border border-amber bg-amber/5 p-6 shadow-[0_0_40px_-16px_rgb(255_176_0/0.6)]">
            <h2 id="cta-title" className="glow-amber text-2xl font-bold">
              {m.result.ctaTitle}
            </h2>
            <p className="mt-2 max-w-2xl">{m.result.ctaBody}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              {vizoWa && (
                <a
                  href={vizoWa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 bg-amber px-5 py-3 font-bold text-ink hover:bg-[#ffc43d]"
                >
                  <MessageCircle aria-hidden className="size-5" />
                  {m.result.ctaWhatsApp}
                </a>
              )}
              {VIZO.briefUrl && (
                <a href={VIZO.briefUrl} className="flex items-center gap-2 border border-amber px-5 py-3 font-bold text-amber hover:bg-amber/10">
                  <Send aria-hidden className="size-5" />
                  {m.result.ctaBrief}
                </a>
              )}
            </div>
          </section>
        )}

        <div className="mt-14">
          <ShareBar
            url={shareUrl}
            text={m.result.shareText(r.domain, r.score)}
            cardUrl={withBase(`/r/${r.id}/card`)}
            cardFilename={`roast-${r.domain}.png`}
            labels={{
              title: m.result.shareTitle,
              copyLink: m.result.copyLink,
              copied: m.result.copied,
              shareX: m.result.shareX,
              shareLinkedIn: m.result.shareLinkedIn,
              shareWhatsApp: m.result.shareWhatsApp,
              downloadCard: m.result.downloadCard,
            }}
          />
        </div>

        <p className="mt-10 flex flex-wrap gap-3">
          <Link href={r.lang === "ar" ? "/ar" : "/"} className="inline-flex items-center gap-2 border border-line px-4 py-2 hover:border-amber hover:text-amber">
            <Flame aria-hidden className="size-4" />
            {m.result.roastAnother}
          </Link>
          <Link href={reroastHref} className="inline-flex items-center gap-2 border border-line px-4 py-2 hover:border-amber hover:text-amber">
            <RotateCcw aria-hidden className="size-4" />
            {m.result.reroast}
          </Link>
        </p>
      </main>
      <SiteFooter lang={r.lang} />
    </div>
  );
}
