# Privacy

_Last updated 2026-12-11. Generated from `lib/i18n/privacy.ts` (the /privacy page); edit that file, then run `npm run privacy:md`._

Roast My Site is a free tool made by Vizo. This page explains what it collects when you use it.

## When you roast a website

We open the homepage you entered once, the way a visitor's browser would, and run Google's PageSpeed Insights test on it.

We keep the address, the check results, the score, the roast, the fix list and a mobile screenshot of the page. We never keep the page's HTML. Screenshots are deleted automatically after 30 days.

Anyone with a roast's link can open it. Roast pages aren't listed anywhere and ask search engines not to index them.

## Your IP address

We don't store your IP address with your roast. To prevent abuse, a scrambled (hashed) form of it counts how many roasts you start, and that counter expires within 24 hours.

## If you unlock the full fix list

We store the email address or WhatsApp number you enter, which roast you unlocked, your language and your answers to the two optional boxes.

If you gave an email address, we email you the fix list. Vizo is told about each unlock. Vizo contacts you about its services only if you ticked the box that allows it. Your roast appears in a public Hall of Flame only if you ticked that box.

## Services we use

These companies process data for us to run the tool:

- Google PageSpeed Insights: tests the website's speed and takes the screenshot.
- Anthropic (Claude): writes the roast from the check results and the screenshot. It doesn't receive your contact details.
- Cloudflare Turnstile: checks in your browser that you're a person, not a bot.
- Vercel: hosts the site and stores screenshots.
- Neon: stores roasts and unlock details.
- Upstash: keeps the short-lived rate-limit counters and the 24-hour roast cache.
- Resend: sends the fix-list email and Vizo's unlock alert.

## Cookies

We don't use advertising or analytics cookies. We set one cookie when you unlock a fix list, so that roast stays unlocked for you. Vizo staff get a sign-in cookie on the admin page.

## Deleting your data

Email the address set in NEXT_PUBLIC_PRIVACY_EMAIL to have your unlock details deleted, or to have the roast of your own website removed. Tell us the roast link or the email or number you used.
