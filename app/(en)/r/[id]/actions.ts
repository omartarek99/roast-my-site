"use server";

import { cookies, headers } from "next/headers";
import { UNLOCK_COOKIE, unlockToken } from "@/lib/auth";
import { sendLeadEmails } from "@/lib/email";
import { parseLeadForm, type LeadError } from "@/lib/leads";
import { clientIp, getLimits, ipKey } from "@/lib/limits";
import { loadRoast } from "@/lib/roasts";
import { BASE_PATH } from "@/lib/site";
import { getStore, ID_RE } from "@/lib/store";
import { verifyTurnstile } from "@/lib/turnstile";

export type LeadFormState =
  | { status: "idle" }
  | { status: "error"; errors: (LeadError | "not_found" | "failed" | "rate_limited" | "verification_failed")[]; values: { email: string; whatsapp: string } }
  | { status: "ok"; emailSent: boolean };

export async function unlockFixes(roastId: string, _prev: LeadFormState, form: FormData): Promise<LeadFormState> {
  const values = { email: String(form.get("email") ?? "").slice(0, 254), whatsapp: String(form.get("whatsapp") ?? "").slice(0, 40) };
  const roast = ID_RE.test(roastId) ? await loadRoast(roastId) : null;
  if (!roast) return { status: "error", errors: ["not_found"], values };

  const ip = clientIp(await headers());
  const human = await verifyTurnstile(form.get("cf-turnstile-response")?.toString(), ip);
  if (!human.ok) return { status: "error", errors: ["verification_failed"], values };

  const parsed = parseLeadForm(form, roast.id, roast.lang);
  if (!parsed.ok) return { status: "error", errors: parsed.errors, values };

  // Limits valid submissions per IP, so the form can't be used to send fix-list emails to many addresses.
  try {
    if (!(await getLimits().lead.limit(ipKey(ip))).success) return { status: "error", errors: ["rate_limited"], values };
  } catch (err) {
    console.error(JSON.stringify({ event: "limits_unavailable", message: String(err) }));
    return { status: "error", errors: ["failed"], values };
  }

  let saved;
  try {
    saved = await (await getStore()).saveLead(parsed.lead);
  } catch (err) {
    console.error(JSON.stringify({ event: "lead_save_failed", roastId: roast.id, message: String(err) }));
    return { status: "error", errors: ["failed"], values };
  }

  // Scoped to this result page only; setting it re-renders the page with the full list.
  (await cookies()).set(UNLOCK_COOKIE, unlockToken(roast.id), {
    path: `${BASE_PATH}/r/${roast.id}`,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });

  // A repeat of the same unlock doesn't send the emails again.
  const sent = saved.duplicate ? null : await sendLeadEmails({ ...parsed.lead, id: saved.id }, roast);
  console.info(JSON.stringify({ event: "lead", roastId: roast.id, duplicate: saved.duplicate, optIn: parsed.lead.contactOptIn, emails: sent }));
  return { status: "ok", emailSent: sent?.fixPlan === "sent" };
}
