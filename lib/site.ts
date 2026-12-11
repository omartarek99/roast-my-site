import { t } from "./i18n/messages";
import type { Lang } from "./roast/schema";

/** Absolute site URL, used for OG images, share links and emails. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Path prefix when mounted under another site (for example /roast). Empty when standalone. */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");

/** Vizo contact points, set per deployment. */
export const VIZO = {
  whatsapp: process.env.NEXT_PUBLIC_VIZO_WHATSAPP ?? "",
  briefUrl: process.env.NEXT_PUBLIC_VIZO_BRIEF_URL ?? "",
  siteUrl: process.env.NEXT_PUBLIC_VIZO_URL ?? "",
};

/** wa.me link to Vizo with the site's URL and score pre-filled, or null when no number is configured. */
export function vizoWhatsAppUrl(lang: Lang, siteUrl: string, score: number, number = VIZO.whatsapp): string | null {
  const digits = number.replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(t(lang).vizoWhatsAppText(siteUrl, score))}`;
}
