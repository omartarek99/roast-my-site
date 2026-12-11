/**
 * Lead emails via Resend:
 * - an alert to Vizo (LEAD_ALERT_EMAIL) for every new lead, stating whether they opted in to contact;
 * - the full fix list to the lead, if they gave an email (the thing they asked for, not marketing).
 * Everything from the model or the visitor is HTML-escaped.
 */
import { Resend } from "resend";
import { t } from "./i18n/messages";
import { absoluteUrl, vizoWhatsAppUrl } from "./site";
import type { LeadInput, StoredRoast } from "./store";

export type SendStatus = "sent" | "skipped" | "failed";

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  idempotencyKey: string;
}

export function leadAlertEmail(lead: LeadInput & { id: string }, roast: StoredRoast, to: string): EmailMessage {
  const link = absoluteUrl(`/r/${roast.id}`);
  const rows: [string, string][] = [
    ["Website", roast.url],
    ["Score", `${roast.score}/100`],
    ["Email", lead.email ?? "-"],
    ["WhatsApp", lead.whatsapp ?? "-"],
    ["OK to contact", lead.contactOptIn ? "YES (ticked the opt-in box)" : "NO (do not contact; fix list only)"],
    ["Hall of Flame", lead.hallOfFlameOptIn ? "yes" : "no"],
    ["Language / tone", `${lead.lang} / ${roast.tone}`],
    ["Roast", link],
  ];
  const html = `<h2 style="font-family:sans-serif">New Roast My Site lead: ${escapeHtml(roast.domain)}</h2>
<table style="font-family:sans-serif;border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#666">${escapeHtml(k)}</td><td style="padding:4px 0"><b>${escapeHtml(v)}</b></td></tr>`)
    .join("")}</table>
<p style="font-family:sans-serif"><a href="${escapeHtml(absoluteUrl("/admin"))}">Open admin</a></p>`;
  return {
    to,
    subject: `${lead.contactOptIn ? "New lead" : "New unlock (no contact)"}: ${roast.domain} (${roast.score}/100)`,
    html,
    text: rows.map(([k, v]) => `${k}: ${v}`).join("\n"),
    replyTo: lead.contactOptIn && lead.email ? lead.email : undefined,
    idempotencyKey: `lead-alert/${lead.id}`,
  };
}

export function fixPlanEmail(lead: LeadInput & { id: string; email: string }, roast: StoredRoast): EmailMessage {
  const m = t(roast.lang);
  const dir = roast.lang === "ar" ? "rtl" : "ltr";
  const link = absoluteUrl(`/r/${roast.id}`);
  const wa = vizoWhatsAppUrl(roast.lang, roast.url, roast.score);
  const fixesHtml = roast.roast.fixes
    .map(
      (f, i) => `<li style="margin:0 0 16px">
  <div style="color:#b07a00;font-size:13px">${escapeHtml(m.result.priority[f.priority])}</div>
  <div style="font-weight:bold;font-size:16px">${i + 1}. ${escapeHtml(f.title)}</div>
  <div><b>${escapeHtml(m.result.why)}:</b> ${escapeHtml(f.why)}</div>
  <div><b>${escapeHtml(m.result.how)}:</b> ${escapeHtml(f.how)}</div>
</li>`,
    )
    .join("");
  const html = `<div dir="${dir}" lang="${roast.lang}" style="font-family:Arial,sans-serif;line-height:1.5;color:#191a23;max-width:600px">
<h1 style="font-size:22px">${escapeHtml(m.emails.fixPlanSubject(roast.domain))}</h1>
<p>${escapeHtml(m.emails.fixPlanIntro(roast.domain, roast.score))}</p>
<ol style="padding-${dir === "rtl" ? "right" : "left"}:0;list-style:none">${fixesHtml}</ol>
<p><a href="${escapeHtml(link)}">${escapeHtml(m.emails.viewOnline)}</a></p>
<p>${escapeHtml(m.emails.ctaLine)}${wa ? ` <a href="${escapeHtml(wa)}">WhatsApp</a>` : ""}</p>
<p style="color:#777;font-size:12px">${escapeHtml(m.emails.whyYouGotThis)}</p>
</div>`;
  const text = [
    m.emails.fixPlanIntro(roast.domain, roast.score),
    "",
    ...roast.roast.fixes.map((f, i) => `${i + 1}. ${f.title}\n${m.result.why}: ${f.why}\n${m.result.how}: ${f.how}\n`),
    `${m.emails.viewOnline}: ${link}`,
    m.emails.ctaLine + (wa ? ` ${wa}` : ""),
    "",
    m.emails.whyYouGotThis,
  ].join("\n");
  return {
    to: lead.email,
    subject: m.emails.fixPlanSubject(roast.domain),
    html,
    text,
    replyTo: process.env.VIZO_REPLY_TO || undefined,
    idempotencyKey: `fix-plan/${lead.id}`,
  };
}

export interface Mailer {
  send(msg: EmailMessage): Promise<SendStatus>;
}

class ResendMailer implements Mailer {
  private readonly resend: Resend;
  constructor(
    apiKey: string,
    private readonly from: string,
  ) {
    this.resend = new Resend(apiKey);
  }

  async send(msg: EmailMessage): Promise<SendStatus> {
    try {
      // Resend returns { data, error } for API errors rather than throwing.
      const { error } = await this.resend.emails.send(
        { from: this.from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text, replyTo: msg.replyTo },
        { idempotencyKey: msg.idempotencyKey },
      );
      if (error) {
        console.error(JSON.stringify({ event: "email_failed", key: msg.idempotencyKey, name: error.name, message: error.message }));
        return "failed";
      }
      return "sent";
    } catch (err) {
      console.error(JSON.stringify({ event: "email_failed", key: msg.idempotencyKey, message: String(err) }));
      return "failed";
    }
  }
}

class LogMailer implements Mailer {
  async send(msg: EmailMessage): Promise<SendStatus> {
    // Development without RESEND_API_KEY: log that an email would go out (no addresses or content).
    console.info(JSON.stringify({ event: "email_skipped", key: msg.idempotencyKey, reason: "RESEND_API_KEY or RESEND_FROM not set" }));
    return "skipped";
  }
}

export function getMailer(): Mailer {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  return key && from ? new ResendMailer(key, from) : new LogMailer();
}

export async function sendLeadEmails(
  lead: LeadInput & { id: string },
  roast: StoredRoast,
  mailer: Mailer = getMailer(),
): Promise<{ alert: SendStatus; fixPlan: SendStatus }> {
  const alertTo = process.env.LEAD_ALERT_EMAIL;
  const [alert, fixPlan] = await Promise.all([
    alertTo ? mailer.send(leadAlertEmail(lead, roast, alertTo)) : Promise.resolve<SendStatus>("skipped"),
    lead.email ? mailer.send(fixPlanEmail({ ...lead, email: lead.email }, roast)) : Promise.resolve<SendStatus>("skipped"),
  ]);
  return { alert, fixPlan };
}

