/**
 * A finding is one measured fact about the site. Roasts must cite a finding
 * id, and the evidence shown to users is rendered from the finding, never
 * from model output.
 */
export const AREAS = ["design", "speed", "mobile", "seo", "copy", "trust", "arabic"] as const;
export type Area = (typeof AREAS)[number];

export type FindingStatus = "pass" | "warn" | "fail" | "info";

export interface Finding {
  /** Stable id, e.g. "html.meta_description" or "psi.lcp". */
  id: string;
  area: Area;
  status: FindingStatus;
  /** Short factual English sentence. Sent to Claude and used for admin/evidence fallback. */
  detail: string;
  /** Values behind the detail, for localized evidence rendering. */
  params?: Record<string, string | number | boolean | null>;
}

export function isProblem(f: Finding): boolean {
  return f.status === "fail" || f.status === "warn";
}
