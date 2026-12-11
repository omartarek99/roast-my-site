import { afterEach, describe, expect, it, vi } from "vitest";
import { adminToken, ADMIN_SESSION_MS, checkAdminPassword, isAdminToken, isUnlocked, unlockToken } from "@/lib/auth";
import { escapeHtml, fixPlanEmail, leadAlertEmail, sendLeadEmails, type EmailMessage, type Mailer } from "@/lib/email";
import { normalizeWhatsApp, parseLeadForm, toCsv } from "@/lib/leads";
import { vizoWhatsAppUrl } from "@/lib/site";
import type { StoredRoast } from "@/lib/store";

function form(entries: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

const roast = {
  id: "abcd2345",
  createdAt: "2026-12-11T00:00:00.000Z",
  url: "https://shop.example/",
  domain: "shop.example",
  lang: "en",
  tone: "spicy",
  score: 41,
  roast: {
    headline: "h",
    roasts: [],
    compliment: { findingId: "html.https", line: "c" },
    fixes: [
      { priority: "high", findingIds: ["html.title"], title: "Add a <title>", why: "Search & tabs", how: 'Use "Shop | Doha"' },
      { priority: "low", findingIds: ["html.favicon"], title: "Add a favicon", why: "w", how: "h" },
    ],
  },
} as unknown as StoredRoast;

describe("lead form parsing", () => {
  it("needs an email or a WhatsApp number", () => {
    expect(parseLeadForm(form({}), "abcd2345", "en")).toEqual({ ok: false, errors: ["need_contact"] });
  });

  it("validates both fields and reports each problem", () => {
    expect(parseLeadForm(form({ email: "nope", whatsapp: "abc" }), "abcd2345", "en")).toEqual({ ok: false, errors: ["bad_email", "bad_whatsapp"] });
  });

  it("opt-ins are false unless explicitly ticked", () => {
    const r = parseLeadForm(form({ email: "Owner@Shop.Example" }), "abcd2345", "ar");
    expect(r).toEqual({
      ok: true,
      lead: { roastId: "abcd2345", email: "owner@shop.example", whatsapp: null, contactOptIn: false, hallOfFlameOptIn: false, lang: "ar" },
    });
    const ticked = parseLeadForm(form({ whatsapp: "5555 1234", contactOptIn: "on", hallOfFlameOptIn: "on" }), "abcd2345", "en");
    expect(ticked).toMatchObject({ ok: true, lead: { whatsapp: "+97455551234", contactOptIn: true, hallOfFlameOptIn: true } });
  });

  it("normalises WhatsApp numbers", () => {
    expect(normalizeWhatsApp("+974 5555-1234")).toBe("+97455551234");
    expect(normalizeWhatsApp("00971 50 123 4567")).toBe("+971501234567");
    expect(normalizeWhatsApp("55551234")).toBe("+97455551234");
    expect(normalizeWhatsApp("+1 (415) 555-0100")).toBe("+14155550100");
    expect(normalizeWhatsApp("1234")).toBeNull();
    expect(normalizeWhatsApp("call me")).toBeNull();
    expect(normalizeWhatsApp("+0123456789")).toBeNull();
  });
});

describe("CSV export", () => {
  it("quotes, escapes and neutralises formulas", () => {
    expect(toCsv([["a", 'say "hi"', "x,y", null, true, 3], ["=HYPERLINK(1)", "+97455551234", "-1", "@me", "عربي", " pad"]])).toBe(
      'a,"say ""hi""","x,y",,true,3\r\n\'=HYPERLINK(1),\'+97455551234,\'-1,\'@me,عربي," pad"\r\n',
    );
  });
});

describe("signed cookies", () => {
  it("unlock tokens are per roast", () => {
    expect(isUnlocked("abcd2345", unlockToken("abcd2345"))).toBe(true);
    expect(isUnlocked("abcd2346", unlockToken("abcd2345"))).toBe(false);
    expect(isUnlocked("abcd2345", undefined)).toBe(false);
    expect(isUnlocked("abcd2345", "forged")).toBe(false);
  });

  it("admin sessions expire and can't be edited", () => {
    const now = 1_800_000_000_000;
    const token = adminToken(now);
    expect(isAdminToken(token, now + 1000)).toBe(true);
    expect(isAdminToken(token, now + ADMIN_SESSION_MS + 1)).toBe(false);
    const [, sig] = token.split(".");
    expect(isAdminToken(`${now + 10 * ADMIN_SESSION_MS}.${sig}`, now)).toBe(false);
    expect(isAdminToken(undefined, now)).toBe(false);
  });

  describe("admin password", () => {
    afterEach(() => vi.unstubAllEnvs());
    it("is required and compared exactly", () => {
      vi.stubEnv("ADMIN_PASSWORD", "");
      expect(checkAdminPassword("")).toBe(false);
      vi.stubEnv("ADMIN_PASSWORD", "correct horse");
      expect(checkAdminPassword("correct horse")).toBe(true);
      expect(checkAdminPassword("correct hors")).toBe(false);
    });
  });
});

describe("Vizo WhatsApp CTA (acceptance test 7)", () => {
  it("pre-fills the site URL and score", () => {
    const url = vizoWhatsAppUrl("en", "https://shop.example/", 41, "+974 4400 0000")!;
    expect(url.startsWith("https://wa.me/97444000000?text=")).toBe(true);
    const text = decodeURIComponent(url.split("text=")[1]);
    expect(text).toContain("https://shop.example/");
    expect(text).toContain("41/100");
    expect(decodeURIComponent(vizoWhatsAppUrl("ar", "https://shop.example/", 41, "97444000000")!.split("text=")[1])).toContain("41/100");
  });
  it("is absent when no number is configured", () => {
    expect(vizoWhatsAppUrl("en", "https://shop.example/", 41, "")).toBeNull();
  });
});

describe("emails", () => {
  const lead = { id: "lead2345", roastId: roast.id, email: "o@shop.example", whatsapp: null, contactOptIn: false, hallOfFlameOptIn: false, lang: "en" as const };

  it("escapes HTML from the model and visitor", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
    const mail = fixPlanEmail(lead, roast);
    expect(mail.html).toContain("Add a &lt;title&gt;");
    expect(mail.html).not.toContain("<title>");
    expect(mail.text).toContain("1. Add a <title>");
    expect(mail.idempotencyKey).toBe("fix-plan/lead2345");
  });

  it("alert states plainly whether the lead may be contacted", () => {
    const no = leadAlertEmail(lead, roast, "team@vizo.example");
    expect(no.subject).toBe("New unlock (no contact): shop.example (41/100)");
    expect(no.text).toContain("OK to contact: NO");
    expect(no.replyTo).toBeUndefined();
    const yes = leadAlertEmail({ ...lead, contactOptIn: true }, roast, "team@vizo.example");
    expect(yes.subject.startsWith("New lead")).toBe(true);
    expect(yes.replyTo).toBe("o@shop.example");
  });

  describe("sending", () => {
    afterEach(() => vi.unstubAllEnvs());
    it("alerts Vizo and sends the fix plan only to an email lead", async () => {
      vi.stubEnv("LEAD_ALERT_EMAIL", "team@vizo.example");
      const sent: EmailMessage[] = [];
      const mailer: Mailer = { send: async (m) => (sent.push(m), "sent") };
      expect(await sendLeadEmails(lead, roast, mailer)).toEqual({ alert: "sent", fixPlan: "sent" });
      expect(sent.map((m) => m.to).sort()).toEqual(["o@shop.example", "team@vizo.example"]);

      sent.length = 0;
      expect(await sendLeadEmails({ ...lead, email: null, whatsapp: "+97455551234" }, roast, mailer)).toEqual({ alert: "sent", fixPlan: "skipped" });
      expect(sent.map((m) => m.to)).toEqual(["team@vizo.example"]);
    });
  });
});
