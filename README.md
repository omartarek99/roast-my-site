# Roast My Site (by Vizo)

Paste a website address and get, in about 20 seconds:

1. a funny but honest roast (Mild, Spicy or Brutal; English or Arabic),
2. a score out of 100, computed in code from real measurements,
3. a serious, prioritised fix list (top 3 free, the rest unlocked with an email or WhatsApp number),

plus a shareable result page and image. It exists to bring Vizo leads from Qatar and GCC small businesses.

Stack: Next.js (App Router, TypeScript) on Vercel · Tailwind · PageSpeed Insights · cheerio · Claude (`claude-sonnet-5-5`, falling back to `claude-haiku-5-5`) · Neon + Drizzle · Upstash Redis · Cloudflare Turnstile · Vercel Blob · Resend · Vitest · Playwright.

More detail: [docs/PLAN.md](docs/PLAN.md) (architecture and decisions), [docs/PRIVACY.md](docs/PRIVACY.md) (what is collected), [LAUNCH.md](LAUNCH.md) (social posts).

## How a roast works

`POST /api/roast` streams progress as server-sent events:

1. **Gate:** Turnstile token, then URL safety (http/https only; DNS resolved; private, loopback, link-local and metadata addresses blocked; every redirect re-checked, at most 3; 2 MB and 10 s caps), then the 24-hour cache, then rate limits (3 per hour and 10 per day per hashed IP, plus `MAX_DAILY_ROASTS` overall).
2. **Measure:** PageSpeed Insights (mobile) and a safe fetch of the homepage, checked with cheerio (title, meta description, Open Graph, contact options, WhatsApp, Arabic and RTL, placeholder links and more). Full HTML is never stored.
3. **Score** in code (`lib/scoring.ts`). The model never sets the score.
4. **Roast:** Claude gets the screenshot and a compact list of findings and writes text only. A grounding check drops any line that doesn't point at a real finding. The prompt roasts the website, never people.
5. **Save** to Neon and the screenshot to private Blob (deleted automatically after 30 days), then return `/r/{id}`.

## Run it locally

Requires Node 24 and npm.

```powershell
npm install
```

```powershell
npm run dev:fake
```

`dev:fake` runs the whole pipeline with a canned roast instead of Claude, so no API keys are needed. It uses Cloudflare's public Turnstile test keys, in-memory rate limits, a file store in `.data/`, and the admin password `local-dev-admin`. Open http://localhost:3100.

For real roasts, copy `.env.example` to `.env.local`, fill in at least `ANTHROPIC_API_KEY` and `PSI_API_KEY`, then run `npm run dev`.

Command-line helpers:

- `npm run analyze -- https://example.com` prints the measurements and score only.
- `npm run roast -- https://example.com ar brutal` runs a full roast in the terminal (add `--dry-run` to print the request without calling Claude).

## Tests

```powershell
npm test
```

Unit tests (Vitest) cover URL safety and SSRF cases, HTML checks against fixtures, PSI mapping, scoring, the roast schema and grounding, rate limits, Turnstile, leads and CSV export. The store tests run the same contract against the file store and against Postgres (PGlite with the real migrations).

```powershell
npm run test:e2e
```

End-to-end tests (Playwright) start `dev:fake` on port 3300 and cover the acceptance tests:

- a full roast of example.com with score, roast lines, fixes and share link
- Arabic and RTL
- blocked loopback, private and cloud-metadata addresses, and Turnstile required
- the 4th roast in an hour refused with the friendly limit
- unlocking creates a lead that shows in admin
- the WhatsApp call to action carries the URL and score

They also run axe (WCAG 2.2 AA) on every page in both languages, check that 200% text size causes no horizontal scrolling, and check reduced motion. Run `npx playwright install chromium` once before the first run.

Other checks: `npm run lint`, `npm run typecheck`, and `npm run check:secrets` (fails if a tracked file looks like it holds a key). CI runs all of them on every push and pull request (`.github/workflows/ci.yml`), and builds both the standalone and the `/roast` variant.

## Deploy to Vercel

1. **Create the services** and note their keys:
   - [Neon](https://neon.tech): a Postgres database. Copy the pooled connection string.
   - [Upstash](https://upstash.com): a Redis database. Copy the REST URL and token.
   - Cloudflare Turnstile: a widget for your domain, managed mode. Copy the site key and secret.
   - [Resend](https://resend.com): verify the sending domain and create an API key.
   - Google Cloud: enable the PageSpeed Insights API and create an API key restricted to it.
   - Anthropic Console: an API key, ideally with a monthly spend limit.
2. **Create the tables** once, from your machine, with `DATABASE_URL` in `.env.local`:
   ```powershell
   npm run db:migrate
   ```
3. **Import the repo in Vercel** (framework preset: Next.js). In the project's Storage tab, create a Blob store and connect it; that adds `BLOB_READ_WRITE_TOKEN`.
4. **Add environment variables** for Production (Settings > Environment Variables), using `.env.example` as the checklist.
   - Required: `ANTHROPIC_API_KEY`, `PSI_API_KEY`, `DATABASE_URL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `SESSION_SECRET`, `ADMIN_PASSWORD`, `NEXT_PUBLIC_SITE_URL`.
   - Recommended: `RESEND_API_KEY`, `RESEND_FROM`, `LEAD_ALERT_EMAIL`, the `NEXT_PUBLIC_VIZO_*` values, and `NEXT_PUBLIC_PRIVACY_EMAIL`.
5. **Deploy.** Values starting with `NEXT_PUBLIC_` are built into the pages, so redeploy after changing any of them. If the server and the build disagree (for example the Turnstile site key added later without a redeploy), pages can fail to hydrate.
6. **Check** acceptance tests 1, 5 and 6 on the live site: roast a real site, paste the result link into WhatsApp and X to see the preview image, unlock the fix list with your own email, and confirm the lead appears at `/admin` and the alert email arrives.

The fail-safes are deliberate. In production the app refuses to roast without Upstash, refuses to use the store without `DATABASE_URL`, refuses to sign cookies without a `SESSION_SECRET` of 32+ characters, and treats a missing Turnstile secret or an unreachable Turnstile as a failed check.

### Mounting at vizo.qa/roast

Set `NEXT_PUBLIC_BASE_PATH=/roast` and `NEXT_PUBLIC_SITE_URL=https://vizo.qa` on this project and redeploy. In the main Vizo site, rewrite `/roast` and `/roast/:path*` to this deployment (for example a Vercel rewrite to `https://<this-project>.vercel.app/roast/:path*`). Links, API calls, cookies, share images and canonical URLs all carry the prefix.

## Operating it

- **Admin:** `/admin` (password from `ADMIN_PASSWORD`, 5 tries per 15 minutes) lists leads, shows who opted in to contact, exports CSV, and shows roast count and model spend for the last 24 hours and 30 days. Only contact leads who ticked the opt-in box.
- **Cost:** about $0.03 per new roast with Sonnet; cached repeats are free. `MAX_DAILY_ROASTS` caps the daily total. Also set a spend limit in the Anthropic Console.
- **Logs:** one JSON line per event (`roast`, `roast_cache_hit`, `roast_limited`, `turnstile_failed`, `lead`, `email_failed` and others), never the visitor's IP.
- **Privacy:** `/privacy` and `/ar/privacy`. After editing `lib/i18n/privacy.ts`, run `npm run privacy:md` to refresh `docs/PRIVACY.md`.
- **Lighthouse** (mobile, production build): 99–100 for performance, accessibility, best practices and SEO on the home, Arabic and privacy pages. Result pages score 63 on SEO only because they are deliberately `noindex`: they are roasts of other people's sites, not search content.

## Project layout

```
app/(en)/              English root layout: /, /r/[id] (result, OG image, card, screenshot), /admin, /privacy
app/ar/                Arabic root layout (RTL): /ar, /ar/privacy
app/api/roast/         the streaming roast endpoint
components/            UI: form, terminal, heat meter, roast lines, lead form, share bar, Turnstile
lib/url-safety.ts      SSRF protection and safe fetch
lib/html-checks.ts     homepage checks; lib/psi.ts PageSpeed; lib/scoring.ts score
lib/roast/             prompt, schema, Claude call, grounding, dev fake
lib/db/, lib/store.ts  Drizzle schema and stores (Neon, or files in development)
lib/limits.ts, lib/turnstile.ts, lib/email.ts, lib/leads.ts, lib/auth.ts, lib/site.ts
lib/i18n/              English and Arabic text, evidence templates, privacy text
tests/unit/, tests/e2e/, tests/fixtures/
```
