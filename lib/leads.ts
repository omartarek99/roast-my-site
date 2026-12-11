import { z } from "zod";
import type { Lang } from "./roast/schema";
import type { LeadInput } from "./store";

export type LeadError = "need_contact" | "bad_email" | "bad_whatsapp";

const email = z.email().max(254);

/** Normalises a WhatsApp number to +<digits>. 8-digit numbers without a country code are Qatari (+974). */
export function normalizeWhatsApp(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\+?[\d\s\-().]+$/.test(trimmed)) return null;
  let digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("00")) digits = digits.slice(2);
  else if (!trimmed.startsWith("+") && digits.length === 8) digits = `974${digits}`;
  if (digits.length < 8 || digits.length > 15 || digits.startsWith("0")) return null;
  return `+${digits}`;
}

export function parseLeadForm(
  form: FormData,
  roastId: string,
  lang: Lang,
): { ok: true; lead: LeadInput } | { ok: false; errors: LeadError[] } {
  const rawEmail = String(form.get("email") ?? "").trim();
  const rawWa = String(form.get("whatsapp") ?? "").trim();
  const errors: LeadError[] = [];
  if (!rawEmail && !rawWa) return { ok: false, errors: ["need_contact"] };

  let emailValue: string | null = null;
  if (rawEmail) {
    const r = email.safeParse(rawEmail);
    if (r.success) emailValue = r.data.toLowerCase();
    else errors.push("bad_email");
  }
  let wa: string | null = null;
  if (rawWa) {
    wa = normalizeWhatsApp(rawWa);
    if (!wa) errors.push("bad_whatsapp");
  }
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    lead: {
      roastId,
      email: emailValue,
      whatsapp: wa,
      // Unticked by default: only an explicit "on" counts.
      contactOptIn: form.get("contactOptIn") === "on",
      hallOfFlameOptIn: form.get("hallOfFlameOptIn") === "on",
      lang,
    },
  };
}

/** CSV with formula-injection protection (cells starting with = + - @ tab or CR get a leading quote). */
export function toCsv(rows: (string | number | boolean | null)[][]): string {
  const cell = (v: string | number | boolean | null) => {
    let s = v === null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
