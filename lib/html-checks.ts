/**
 * Static checks on the homepage HTML. Pure: no network, so it's fully unit-tested.
 * Only the findings and a few short, length-capped facts leave this module;
 * the HTML itself is never stored or sent to Claude.
 */
import * as cheerio from "cheerio";
import type { Finding } from "./findings";

export interface PageInput {
  html: string;
  finalUrl: URL;
  bytes: number;
  truncated: boolean;
}

/** Short extracted strings for the roast prompt. Treat as untrusted page content. */
export interface PageFacts {
  title: string | null;
  metaDescription: string | null;
  firstH1: string | null;
  heroText: string | null;
  lang: string | null;
  dir: string | null;
  latestCopyrightYear: number | null;
  arabicTextRatio: number;
}

export interface HtmlAnalysis {
  findings: Finding[];
  facts: PageFacts;
}

const SOCIAL_RE = /(?:^|\.|\/\/)(instagram\.com|facebook\.com|fb\.com|x\.com|twitter\.com|linkedin\.com|tiktok\.com|snapchat\.com|youtube\.com)(?:\/|$)/i;
const WHATSAPP_RE = /^(?:https?:\/\/(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|web\.whatsapp\.com)\/|whatsapp:)/i;
const CONTACT_TEXT_RE = /\b(contact|get in touch|call us|email us)\b|تواصل|اتصل|اتصال/i;
const ARABIC_LINK_TEXT_RE = /^(?:\s*)(العربية|عربي|عربى|ar|ع)(?:\s*)$/i;
const ARABIC_CHAR_RE = /[؀-ۿݐ-ݿࢠ-ࣿ]/g;
const LATIN_CHAR_RE = /[A-Za-z]/g;

function clip(s: string | undefined | null, max: number): string | null {
  if (!s) return null;
  const t = s.replace(/\s+/g, " ").trim();
  if (!t) return null;
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export function analyzeHtml(page: PageInput, now: Date = new Date()): HtmlAnalysis {
  const $ = cheerio.load(page.html);
  const findings: Finding[] = [];
  const add = (f: Finding) => findings.push(f);
  const currentYear = now.getUTCFullYear();

  // ---- text extraction (scripts/styles removed from a copy) ----
  const $text = cheerio.load(page.html);
  $text("script, style, noscript, template, svg").remove();
  const bodyText = $text("body").text().replace(/\s+/g, " ").trim();
  const arabicChars = (bodyText.match(ARABIC_CHAR_RE) ?? []).length;
  const latinChars = (bodyText.match(LATIN_CHAR_RE) ?? []).length;
  const arabicTextRatio = arabicChars + latinChars === 0 ? 0 : arabicChars / (arabicChars + latinChars);

  const htmlEl = $("html").first();
  const lang = clip(htmlEl.attr("lang"), 20);
  const dir = clip(htmlEl.attr("dir") ?? $("body").attr("dir"), 10);
  const title = clip($("head title").first().text() || $("title").first().text(), 120);
  const metaDescription = clip($('meta[name="description" i]').attr("content"), 300);
  const firstH1 = clip($("h1").first().text(), 160);
  const heroText = clip(bodyText, 280);

  // ---- HTTPS ----
  const https = page.finalUrl.protocol === "https:";
  add({
    id: "html.https",
    area: "trust",
    status: https ? "pass" : "fail",
    detail: https ? "The site is served over HTTPS." : "The site is served over plain HTTP, without HTTPS.",
    params: { https },
  });

  // ---- title ----
  if (!title) {
    add({ id: "html.title", area: "seo", status: "fail", detail: "The page has no <title>.", params: { length: 0 } });
  } else {
    const len = title.length;
    const ok = len >= 10 && len <= 70;
    add({
      id: "html.title",
      area: "seo",
      status: ok ? "pass" : "warn",
      detail: ok
        ? `The page title is ${len} characters.`
        : `The page title is ${len} characters (10–70 works best in search results).`,
      params: { length: len },
    });
  }

  // ---- meta description ----
  if (!metaDescription) {
    add({
      id: "html.meta_description",
      area: "seo",
      status: "fail",
      detail: "There is no meta description, so search engines guess what to show.",
      params: { length: 0 },
    });
  } else {
    const len = metaDescription.length;
    const ok = len >= 50 && len <= 170;
    add({
      id: "html.meta_description",
      area: "seo",
      status: ok ? "pass" : "warn",
      detail: ok
        ? `The meta description is ${len} characters.`
        : `The meta description is ${len} characters (50–170 is the useful range).`,
      params: { length: len },
    });
  }

  // ---- Open Graph ----
  const ogTitle = !!$('meta[property="og:title" i]').attr("content");
  const ogImage = !!$('meta[property="og:image" i]').attr("content");
  add({
    id: "html.og_tags",
    area: "seo",
    status: ogTitle && ogImage ? "pass" : ogTitle || ogImage ? "warn" : "fail",
    detail:
      ogTitle && ogImage
        ? "Open Graph title and image are set, so shared links get a preview."
        : ogTitle || ogImage
          ? `Open Graph is half done: ${ogTitle ? "no og:image" : "no og:title"}.`
          : "No Open Graph tags: links shared on WhatsApp or social media get no preview card.",
    params: { ogTitle, ogImage },
  });

  // ---- viewport ----
  const viewport = $('meta[name="viewport" i]').attr("content") ?? "";
  const hasDeviceWidth = /width\s*=\s*device-width/i.test(viewport);
  const blocksZoom = /user-scalable\s*=\s*(no|0)/i.test(viewport) || /maximum-scale\s*=\s*1(\.0*)?\b/i.test(viewport);
  add({
    id: "html.viewport",
    area: "mobile",
    status: !hasDeviceWidth ? "fail" : blocksZoom ? "warn" : "pass",
    detail: !hasDeviceWidth
      ? "No mobile viewport tag: phones render the desktop layout zoomed out."
      : blocksZoom
        ? "The viewport tag stops visitors from zooming in."
        : "The mobile viewport tag is set correctly.",
    params: { hasDeviceWidth, blocksZoom },
  });

  // ---- lang ----
  add({
    id: "html.lang",
    area: "seo",
    status: lang ? "pass" : "fail",
    detail: lang ? `The page declares its language (lang="${lang}").` : "The <html> tag has no lang attribute.",
    params: { lang },
  });

  // ---- Arabic version ----
  const isArabicPage = (lang ?? "").toLowerCase().startsWith("ar") || arabicTextRatio > 0.5;
  const hreflangAr = $('link[rel~="alternate" i][hreflang^="ar" i]').length > 0;
  let arabicLink = false;
  $("a[href]").each((_, el) => {
    const a = $(el);
    const href = (a.attr("href") ?? "").toLowerCase();
    const text = a.text();
    if (
      ARABIC_LINK_TEXT_RE.test(text) ||
      (a.attr("hreflang") ?? "").toLowerCase().startsWith("ar") ||
      (a.attr("lang") ?? "").toLowerCase().startsWith("ar") ||
      /(?:^|\/)ar(?:[-_][a-z]{2})?(?:\/|$|\?|#)/.test(href.replace(/^https?:\/\/[^/]+/, "")) ||
      /[?&](?:lang|language|locale|hl)=ar\b/.test(href) ||
      /^https?:\/\/ar\./.test(href)
    ) {
      arabicLink = true;
      return false;
    }
  });
  const hasArabic = isArabicPage || hreflangAr || arabicLink;
  add({
    id: "html.arabic",
    area: "arabic",
    status: hasArabic ? "pass" : "fail",
    detail: isArabicPage
      ? "The homepage itself is in Arabic."
      : hasArabic
        ? "An Arabic version is linked from the homepage."
        : "No Arabic version found: no Arabic content, no hreflang=\"ar\" and no link to an Arabic page.",
    params: { isArabicPage, hreflangAr, arabicLink },
  });

  if (isArabicPage) {
    const rtl = (dir ?? "").toLowerCase() === "rtl";
    add({
      id: "html.rtl",
      area: "arabic",
      status: rtl ? "pass" : "fail",
      detail: rtl
        ? 'The Arabic page sets dir="rtl".'
        : 'The page is in Arabic but doesn\'t set dir="rtl" on <html>, so layout and punctuation can run the wrong way.',
      params: { dir },
    });
  }

  // ---- favicon ----
  const favicon = $('link[rel~="icon" i], link[rel="shortcut icon" i], link[rel~="apple-touch-icon" i]').length > 0;
  add({
    id: "html.favicon",
    area: "design",
    status: favicon ? "pass" : "warn",
    detail: favicon ? "A favicon is declared." : "No favicon is declared in the HTML.",
    params: { favicon },
  });

  // ---- H1 ----
  const h1Count = $("h1").length;
  add({
    id: "html.h1",
    area: "seo",
    status: h1Count === 1 ? "pass" : h1Count === 0 ? "fail" : "warn",
    detail:
      h1Count === 1
        ? "The page has exactly one H1."
        : h1Count === 0
          ? "The page has no H1 heading."
          : `The page has ${h1Count} H1 headings (one is clearer for visitors and search engines).`,
    params: { count: h1Count },
  });

  // ---- image alt coverage ----
  const imgs = $("img");
  const total = imgs.length;
  const withAlt = imgs.filter((_, el) => $(el).attr("alt") !== undefined).length;
  if (total === 0) {
    add({ id: "html.img_alt", area: "design", status: "info", detail: "The page has no <img> elements.", params: { total } });
  } else {
    const coverage = withAlt / total;
    add({
      id: "html.img_alt",
      area: "design",
      status: coverage >= 0.9 ? "pass" : coverage < 0.5 ? "fail" : "warn",
      detail: `${withAlt} of ${total} images have alt text (${Math.round(coverage * 100)}%).`,
      params: { total, withAlt, percent: Math.round(coverage * 100) },
    });
  }

  // ---- links: WhatsApp, contact, social, placeholders ----
  let whatsapp = false;
  let tel = false;
  let mailto = false;
  let contactLink = false;
  const socials = new Set<string>();
  let placeholderLinks = 0;
  const siteHost = page.finalUrl.hostname.replace(/^www\./, "");
  $("a").each((_, el) => {
    const a = $(el);
    const raw = a.attr("href");
    const href = (raw ?? "").trim();
    const lower = href.toLowerCase();
    if (WHATSAPP_RE.test(href)) whatsapp = true;
    if (lower.startsWith("tel:")) tel = true;
    if (lower.startsWith("mailto:")) mailto = true;
    if (/\/contact|\/تواصل|contact-us|#contact/i.test(lower) || CONTACT_TEXT_RE.test(a.text())) contactLink = true;
    const social = SOCIAL_RE.exec(lower);
    if (social) socials.add(social[1].replace("fb.com", "facebook.com").replace("twitter.com", "x.com"));
    if (
      raw === undefined ||
      href === "" ||
      href === "#" ||
      /^javascript:\s*(void\s*\(?0\)?|;)?\s*;?$/i.test(href) ||
      /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(href) ||
      (/^https?:\/\/(www\.)?example\.com/i.test(href) && siteHost !== "example.com") ||
      /^(undefined|null)$/i.test(href)
    ) {
      placeholderLinks++;
    }
  });

  add({
    id: "html.whatsapp",
    area: "trust",
    status: whatsapp ? "pass" : "warn",
    detail: whatsapp ? "There's a WhatsApp link." : "No WhatsApp link on the homepage, in a market that runs on WhatsApp.",
    params: { whatsapp },
  });
  const hasContact = tel || mailto || contactLink || whatsapp;
  add({
    id: "html.contact",
    area: "trust",
    status: hasContact ? "pass" : "fail",
    detail: hasContact
      ? `Visitors can get in touch (${[tel && "phone", mailto && "email", contactLink && "contact page", whatsapp && "WhatsApp"].filter(Boolean).join(", ")}).`
      : "No phone, email, WhatsApp or contact page link on the homepage.",
    params: { tel, mailto, contactLink },
  });
  add({
    id: "html.social",
    area: "trust",
    status: socials.size > 0 ? "pass" : "info",
    detail: socials.size > 0 ? `Links to ${[...socials].sort().join(", ")}.` : "No social media links.",
    params: { count: socials.size, networks: [...socials].sort().join(",") },
  });
  add({
    id: "html.placeholder_links",
    area: "trust",
    status: placeholderLinks > 10 ? "fail" : placeholderLinks > 2 ? "warn" : "pass",
    detail:
      placeholderLinks === 0
        ? "No placeholder or broken-looking links."
        : `${placeholderLinks} links go nowhere (href="#", empty, javascript:void(0) or a test address).`,
    params: { count: placeholderLinks },
  });

  // ---- copyright year ----
  const copyrightYears: number[] = [];
  const COPY_RE = /(?:©|&copy;|\(c\)|copyright|حقوق)[^0-9]{0,40}((?:19|20)\d{2})(?:\s*[-–—]\s*((?:19|20)\d{2}))?/gi;
  for (const m of bodyText.matchAll(COPY_RE)) {
    for (const y of [m[1], m[2]]) {
      const n = Number(y);
      if (n && n <= currentYear + 1) copyrightYears.push(n);
    }
  }
  const latestCopyrightYear = copyrightYears.length ? Math.max(...copyrightYears) : null;
  if (latestCopyrightYear === null) {
    add({ id: "html.copyright", area: "trust", status: "info", detail: "No copyright year found.", params: { year: null } });
  } else {
    const age = currentYear - latestCopyrightYear;
    add({
      id: "html.copyright",
      area: "trust",
      status: age <= 0 ? "pass" : age === 1 ? "warn" : "fail",
      detail:
        age <= 0
          ? `The copyright year is current (${latestCopyrightYear}).`
          : `The footer still says © ${latestCopyrightYear}, ${age} year${age === 1 ? "" : "s"} out of date.`,
      params: { year: latestCopyrightYear, age },
    });
  }

  // ---- HTML weight, scripts ----
  const kb = Math.round(page.bytes / 1024);
  add({
    id: "html.html_weight",
    area: "speed",
    status: page.truncated || kb > 1500 ? "fail" : kb > 500 ? "warn" : "pass",
    detail: page.truncated
      ? "The HTML alone is over 2 MB."
      : `The HTML document is ${kb} KB${kb > 500 ? " (heavy for a single page)" : ""}.`,
    params: { kb, truncated: page.truncated },
  });
  const scripts = $("script").length;
  const externalScripts = $("script[src]").length;
  add({
    id: "html.scripts",
    area: "speed",
    status: scripts > 40 ? "fail" : scripts > 20 ? "warn" : "pass",
    detail: `The page loads ${scripts} script tag${scripts === 1 ? "" : "s"} (${externalScripts} external).`,
    params: { scripts, externalScripts },
  });

  // ---- lorem ipsum ----
  const loremCount = (bodyText.match(/lorem ipsum|dolor sit amet/gi) ?? []).length;
  add({
    id: "html.lorem",
    area: "copy",
    status: loremCount > 0 ? "fail" : "pass",
    detail: loremCount > 0 ? `"Lorem ipsum" placeholder text appears ${loremCount} time${loremCount === 1 ? "" : "s"}.` : "No placeholder text found.",
    params: { count: loremCount },
  });

  return {
    findings,
    facts: { title, metaDescription, firstH1, heroText, lang, dir, latestCopyrightYear, arabicTextRatio: Number(arabicTextRatio.toFixed(2)) },
  };
}
