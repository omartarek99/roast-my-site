# Roast My Site (by Vizo): Plan (M0)

Status: **approved 2026-12-10.**

## 1. Skills check

| Wanted | Available? | Use |
|---|---|---|
| Frontend design | ✅ `frontend-design` | M3/M6 visual direction (Vizo dark terminal look) |
| Claude API / Anthropic SDK | ✅ `claude-api` | M2 (already read for this plan) |
| Security review | ✅ `security-review` (+ `code-review`) | End of M1, M4, M5 |
| Run / drive the app | ✅ `run` | M3 onward |
| Web app testing / Playwright | ❌ missing; will use Playwright directly |
| Accessibility | ❌ missing; axe-core in Playwright + manual checklist |
| SEO | ❌ missing; Lighthouse SEO audit + Next.js Metadata API |
| Git / GitHub Actions | ❌ missing; plain git + a hand-written CI workflow |

## 2. Docs verified so far, and what's left

Verified now (Claude API skill, current as of 2026-11):
- `claude-sonnet-5-5`: $2 / $10 per MTok in/out, cache reads $0.10. `claude-haiku-5-5`: $0.10 / $0.50.
- Structured output: `client.messages.parse({ output_config: { format: zodOutputFormat(schema) } })` from `@anthropic-ai/sdk/helpers/zod`. The schema can't use `minimum`/`maximum`/`minLength`/array-length limits; the SDK strips them and validates client-side, so "5–7 roasts" is enforced by Zod after the call, with one retry.
- Vision: base64 image block (`type: "image", source: { type: "base64", media_type: "image/jpeg" }`).
- Sonnet 5.5 notes: thinking can't be set to `disabled` (use `effort: "low"`); no assistant prefill; check `stop_reason === "refusal"` before reading output; server-side `fallbacks: "default"` with beta `server-side-fallback-2026-07-01` is recommended and will be turned on.
- No `temperature` (rejected on current API version).

Still to verify **at the start of the milestone that uses them** (live docs, not memory): PSI v5 response paths (scores, CWV field names, `final-screenshot` data) and typical latency; Next.js current version + route handler streaming + `maxDuration` on Vercel; `next/og` vs `@vercel/og`; `@upstash/ratelimit`; Turnstile siteverify; Neon serverless driver + Drizzle; Vercel Blob (delete API; it has **no TTL**, see risks); Resend.

## 3. Architecture

```
Browser ──POST /api/roast (SSE)──► Next.js route handler (Node runtime, Vercel)
                                     1 validate URL + Turnstile + rate limit
                                     2 cache lookup (Upstash, key = normalized domain+lang+tone)
                                     3 parallel: PSI (mobile) │ safe fetch → cheerio checks
                                     4 score in code (lib/scoring.ts)
                                     5 Claude (screenshot + compact findings JSON) → text only
                                     6 grounding check → save (Neon) → screenshot to Blob
                                     7 emit `done` event with /r/{id}
          ◄── events: progress lines, then {id}
/r/[id]  ── server component reads Neon → result page; /r/[id]/opengraph-image → next/og
```

Key decisions:
- **One SSE route** (`POST` + `ReadableStream`, `text/event-stream`). The client reads it with `fetch` + stream reader (EventSource can't POST). Progress lines are real step events plus a few cosmetic lines ("Judging your fonts…") timed between them.
- **Score is computed in code**, so the Claude schema has **no `score` field** (small deviation from the §3 JSON: Claude gets the score as input and writes a headline that matches it). Weights (tunable, unit-tested): PSI performance 25, accessibility 15, SEO 15, best practices 10, HTML checks 35. If PSI fails, the HTML checks are rescaled to 100 and the result is flagged `speedUnknown`.
- **Grounding:** every finding gets a stable id (`psi.lcp`, `html.no_meta_description`, …). Claude must cite `findingId` on each roast; the code drops any roast whose id isn't in the findings and retries once if fewer than 5 survive. `evidence` text shown to the user is generated **by code from the finding**, not by Claude, so it can't be invented.
- **Prompt-injection safety:** Claude never sees raw HTML. Only extracted, length-capped fields (title, meta description, first H1, copyright text) go in, inside a clearly marked data block, with the system prompt saying page text is data. The screenshot is the other input.
- **Content rules:** a deny list + Claude-classified `siteCategory` (`ok | adult | gambling | hateful`) in the same call; non-ok returns a playful refusal and isn't saved. Social profile URLs (instagram.com, facebook.com, tiktok.com, x.com, linkedin.com/in, …) are rejected before any fetch.
- **Mountable at `/roast`:** `basePath` from env (`NEXT_PUBLIC_BASE_PATH`), all links via helpers, so the same build runs standalone or behind a Vizo rewrite.
- **i18n:** two locales (`en`, `ar`) as plain dictionaries (no heavy i18n lib). UI language and roast language are separate (UI from toggle; roast language saved with the result). `dir="rtl"` on `<html>` for Arabic; URLs and terminal lines wrapped in `dir="ltr"` + `<bdi>`.

## 4. File layout

```
app/
  layout.tsx, page.tsx                 home (hero, examples, how-it-works, FAQ)
  r/[id]/page.tsx, opengraph-image.tsx result + OG (1200×630)
  r/[id]/card/route.ts                 share card PNG 1080×1350
  hall-of-flame/page.tsx               opt-in leaderboard (M6, optional)
  admin/page.tsx, admin/export/route.ts
  privacy/page.tsx
  api/roast/route.ts                   SSE pipeline
  api/lead/route.ts                    unlock fixes → lead + emails
  api/cron/cleanup/route.ts            delete screenshots > 30 days (Vercel Cron)
lib/
  url-safety.ts      parse, normalize, DNS resolve, IP blocklist, safe fetch (manual redirects ≤3, 10 s, 2 MB cap, re-check every hop)
  psi.ts             PSI client + mapper
  html-checks.ts     cheerio checks → Finding[]
  scoring.ts         weights → score
  roast/prompt.ts, roast/schema.ts, roast/claude.ts, roast/grounding.ts
  db/schema.ts, db/client.ts           Drizzle: roasts, leads
  ratelimit.ts, cache.ts, turnstile.ts, email.ts, cost.ts, i18n/{en,ar}.ts
components/          Terminal, HeatMeter, RoastLine, FixList, LeadForm, ShareBar, ToneChips, LangToggle
tests/unit/*.test.ts (Vitest)   tests/e2e/*.spec.ts (Playwright)   tests/fixtures/*.html
docs/PLAN.md, docs/PRIVACY.md, README.md, LAUNCH.md, .env.example, .github/workflows/ci.yml
```

## 5. Data model (Drizzle / Neon)

- `roasts`: `id` (8-char nanoid), `url`, `domain`, `lang`, `tone`, `score`, `scoreBreakdown` (json), `findings` (json, compact, **no HTML**), `roast` (json: headline, roasts, fixes, compliment), `speedUnknown`, `screenshotUrl`, `screenshotExpiresAt`, `previousRoastId` (re-roast chain), `model`, `inputTokens`, `outputTokens`, `costUsd`, `durationMs`, `createdAt`. IP is **not** stored (rate limit keys live in Redis with TTL, hashed).
- `leads`: `id`, `roastId`, `email` or `whatsapp`, `contactOptIn` (default false), `hallOfFameOptIn` (default false), `lang`, `createdAt`.

## 6. Abuse, cost, privacy

- Rate limits (Upstash sliding window): 3/h and 10/day per hashed IP, global `MAX_DAILY_ROASTS`. Cache hits don't count against the IP limit. Friendly bilingual limit message.
- Turnstile (invisible/managed) on `/api/roast` and `/api/lead`, verified server-side.
- Timeouts: HTML fetch 10 s, PSI ~40 s (see risk 1), Claude 30 s then Haiku fallback, whole route capped by `maxDuration`.
- Cost: Sonnet 5.5, `effort: "low"`, `max_tokens` ≈ 3000, system prompt cached. Estimate: ~5k input (incl. ~500-token mobile screenshot) ≈ $0.010 + ~2k output ≈ $0.020 → **≈ $0.03/roast**. Logged per roast from `usage`.
- Privacy: no full HTML stored; screenshots deleted after 30 days by cron; leads contacted only with the opt-in box ticked; deletion by email (address in `.env`, shown on `/privacy`).
- Admin: `ADMIN_PASSWORD` (constant-time compare, httpOnly signed cookie) **plus** Vercel deployment protection on `/admin` if your plan supports path rules; otherwise password only, noted in README.

## 7. Milestones (stop and commit after each)

| # | Deliverable | Done when |
|---|---|---|
| M0 | This plan | You approve |
| M1 | Scaffold (Next.js, TS, Tailwind, Vitest), `url-safety`, `psi`, `html-checks`, `scoring` | Unit tests pass, incl. 127.0.0.1, 169.254.169.254, IPv6 loopback, decimal/octal IPs, DNS-rebinding hop, redirect-to-private |
| M2 | Claude roast: schema, prompts (3 tones × EN/AR), grounding, refusal/category handling, Haiku fallback, cost calc | Script roasts example.com in EN + AR-Brutal; grounding tests pass with a mocked client |
| M3 | Home, SSE terminal, result page, heat meter, typing effect (off with reduced motion), OG + share card | Full flow works locally (`run`); OG renders Arabic correctly |
| M4 | Lead unlock, Resend (alert to you + fix plan to lead), admin + CSV, WhatsApp/brief CTAs | Acceptance tests 6–7 |
| M5 | Upstash limits + cache, Turnstile, cost logging, Blob + cleanup cron, privacy page | Acceptance tests 3–4 |
| M6 | a11y, RTL, 200% zoom, Lighthouse ≥ 95, Playwright E2E, CI, README, LAUNCH.md, deploy | All 8 acceptance tests; Vercel URL |

M6 status: done except the deploy, which needs the production keys in Vercel. Acceptance tests 1–4 and 7 run in Playwright against `dev:fake`; 6 is covered up to the lead in admin (email sending is unit-tested; live Resend needs a key); 5 (real WhatsApp/X previews) and the live parts of 1–2 (real Claude output) need the deployed site; 8 is `npm run check:secrets` plus CI. Hall of Flame page (optional) not built; the opt-in is stored.

## 8. Risks and open questions

1. **PSI is slow.** Mobile PSI runs often take 15–40 s by themselves, which clashes with "~20 s" and "under 30 s". The roast needs PSI's screenshot, so Claude can't start before PSI. Proposal: start PSI first, run HTML checks alongside it, wait for PSI up to ~25 s; if it's late, roast with HTML checks only (`speedUnknown`) and make no second call. Cache hits are instant. Will measure real timings in M1 and report before M2.
2. **Vercel function duration.** The route may run 30–45 s; need `maxDuration` ≥ 60. Which Vercel plan are you on (Hobby or Pro)?
3. **Screenshot when PSI fails:** there's no fallback screenshot (no headless browser on Vercel without extra cost). The roast then uses findings only. OK?
4. ~~**Vercel Blob has no auto-expiry**, so a daily cron deletes screenshots older than 30 days.~~ Resolved in M5: Blob now supports `ttlDays`, so screenshots are stored private with `ttlDays: 30` and no cron is needed.
5. **Arabic OG/share images:** `next/og` (Satori) needs the font file loaded explicitly and has limited Arabic shaping; must test early in M3. Fallback: render Arabic text without ligature-dependent styling.
6. **Grounding vs. screenshot claims:** design roasts based only on the screenshot ("hero looks crowded") have no code-checkable finding. They'll be allowed only under a `visual.screenshot` finding id, at most 2 per roast, and phrased as opinion.
7. **Need from you before M4/M6:** Vizo WhatsApp number, brief form URL, alert email address, Vizo logo (SVG), brand tokens beyond #191a23, domain/subdomain for deploy, and API keys (Anthropic, PSI, Neon, Upstash, Turnstile, Resend, Blob) set in your own `.env.local` / Vercel, never pasted in chat.
8. **`robots.txt`:** we fetch only the homepage once, like a visitor. Proposal: if `robots.txt` disallows `/` for all agents, still roast (PSI ignores robots too) but say so in the FAQ. Tell me if you'd rather skip such sites.
