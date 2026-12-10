/** Absolute site URL, used for OG images, share links and hreflang. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Vizo contact points, set per deployment (M4 wires these into the CTA block). */
export const VIZO = {
  whatsapp: process.env.NEXT_PUBLIC_VIZO_WHATSAPP ?? "",
  briefUrl: process.env.NEXT_PUBLIC_VIZO_BRIEF_URL ?? "",
  siteUrl: process.env.NEXT_PUBLIC_VIZO_URL ?? "",
};
