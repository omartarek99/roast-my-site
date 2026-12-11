"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Flame } from "lucide-react";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n/messages";
import { withBase } from "@/lib/site";
import { TONES, type Lang, type Tone } from "@/lib/roast/schema";
import { parseEvents, type RoastEvent } from "@/lib/sse";
import { Terminal, type TerminalLine } from "./Terminal";
import { Turnstile, TURNSTILE_SITE_KEY, type TurnstileHandle } from "./Turnstile";

const STILL_COOKING_MS = 30_000;
const FLAVOR_EVERY_MS = 2_800;
const TOKEN_WAIT_MS = 10_000;
const ID_RE = /^[23456789abcdefghijkmnpqrstuvwxyz]{8}$/;

const subscribeNoop = () => () => {};

/**
 * The form, pre-filled from ?url=&tone=&from= (the result page's re-roast link).
 * The static page renders it empty; on the client the query string is read once
 * and the form remounts with those values (no Suspense, so no duplicate form).
 */
export function RoastFormFromParams({ lang }: { lang: Lang }) {
  const search = useSyncExternalStore(subscribeNoop, () => window.location.search, () => "");
  const params = new URLSearchParams(search);
  const tone = params.get("tone");
  const from = params.get("from");
  return (
    <RoastForm
      key={search}
      lang={lang}
      initialUrl={params.get("url")?.slice(0, 2048) ?? ""}
      initialTone={(TONES as readonly string[]).includes(tone ?? "") ? (tone as Tone) : "spicy"}
      previousRoastId={from && ID_RE.test(from) ? from : undefined}
    />
  );
}

export function RoastForm({
  lang,
  initialUrl = "",
  initialTone = "spicy",
  previousRoastId,
}: {
  lang: Lang;
  initialUrl?: string;
  initialTone?: Tone;
  previousRoastId?: string;
}) {
  const m = t(lang);
  const router = useRouter();
  const [url, setUrl] = useState(initialUrl);
  const [tone, setTone] = useState<Tone>(initialTone);
  const turnstile = useRef<TurnstileHandle>(null);
  const token = useRef<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "running" | "error" | "done">("idle");
  const [lines, setLines] = useState<TerminalLine[]>([]);
  const [stillCooking, setStillCooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const counter = useRef(0);

  const push = (text: string, kind: TerminalLine["kind"]) =>
    setLines((prev) => [...prev, { id: `l${counter.current++}`, text, kind }]);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearInterval(id));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  function handleEvent(e: RoastEvent, flavorState: { psiRunning: boolean }) {
    if (e.type === "step") {
      if (e.step === "psi") flavorState.psiRunning = e.status === "start";
      const text = m.terminal.steps[`${e.step}:${e.status}` as keyof typeof m.terminal.steps];
      if (!text) return;
      push(text, e.status === "done" ? "done" : e.status === "failed" ? "warn" : "step");
    } else if (e.type === "done") {
      clearTimers();
      setPhase("done");
      push(m.terminal.redirecting, "step");
      router.push(`/r/${encodeURIComponent(e.id)}`);
    } else if (e.type === "error") {
      fail(e.code);
    }
  }

  function fail(code: string, retryAfterSec?: number) {
    clearTimers();
    // Each Turnstile token works once; get a fresh one for the next attempt.
    turnstile.current?.reset();
    const minutes = String(Math.max(1, Math.ceil((retryAfterSec ?? 3600) / 60)));
    const msg = (m.errors[code] ?? m.errors.internal).replace("{n}", minutes);
    setError(msg);
    push(msg, "error");
    setPhase("error");
  }

  /** The widget usually finishes in the background before the visitor clicks; wait briefly if not. */
  async function waitForToken(): Promise<string | null> {
    const start = Date.now();
    while (!token.current && Date.now() - start < TOKEN_WAIT_MS) await new Promise((r) => setTimeout(r, 200));
    const value = token.current;
    token.current = null;
    return value;
  }

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    if (phase === "running") return;
    const value = url.trim();
    if (!value) {
      setError(m.errors.bad_request);
      inputRef.current?.focus();
      return;
    }
    clearTimers();
    setError(null);
    setStillCooking(false);
    setPhase("running");
    counter.current = 0;
    setLines([{ id: "cmd", text: m.terminal.command(value, tone), kind: "command" }]);

    const flavorState = { psiRunning: false };
    let flavorIndex = 0;
    timers.current.push(
      window.setInterval(() => {
        if (flavorState.psiRunning && flavorIndex < m.terminal.flavor.length) push(m.terminal.flavor[flavorIndex++], "flavor");
      }, FLAVOR_EVERY_MS),
      window.setTimeout(() => setStillCooking(true), STILL_COOKING_MS),
    );

    try {
      const turnstileToken = TURNSTILE_SITE_KEY ? await waitForToken() : undefined;
      if (TURNSTILE_SITE_KEY && !turnstileToken) return fail("verification_failed");
      const res = await fetch(withBase("/api/roast"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: value, lang, tone, turnstileToken, previousRoastId }),
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => ({}))) as { error?: string; retryAfterSec?: number };
        return fail(body.error ?? "internal", body.retryAfterSec);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      for (;;) {
        const { value: chunk, done } = await reader.read();
        if (done) break;
        buffer += chunk;
        const { events, rest } = parseEvents(buffer);
        buffer = rest;
        for (const e of events) {
          if (e.type !== "step") finished = true;
          handleEvent(e, flavorState);
        }
      }
      if (!finished) fail("network");
    } catch {
      fail("network");
    }
  }

  const running = phase === "running" || phase === "done";

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <div>
          <label htmlFor="roast-url" className="mb-2 block text-sm text-muted">
            {m.form.urlLabel}
          </label>
          <div dir="ltr" className="flex items-stretch border border-line bg-ink-2 focus-within:border-amber">
            <span aria-hidden className="glow-amber select-none px-3 py-3 text-lg sm:text-xl">
              https://
            </span>
            <input
              ref={inputRef}
              id="roast-url"
              name="url"
              type="text"
              inputMode="url"
              autoComplete="url"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={2048}
              placeholder={m.form.urlPlaceholder}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={running}
              aria-invalid={error !== null && phase !== "error" ? true : undefined}
              aria-describedby="roast-lang-note"
              className="min-w-0 flex-1 bg-transparent py-3 pe-3 text-lg text-text placeholder:text-muted/70 focus:outline-none sm:text-xl"
            />
          </div>
        </div>

        <fieldset disabled={running} className="min-w-0">
          <legend className="mb-2 text-sm text-muted">{m.form.toneLegend}</legend>
          <div className="flex flex-wrap gap-2">
            {TONES.map((value, i) => (
              <label
                key={value}
                className="flex max-w-full cursor-pointer flex-wrap items-center gap-x-2 border border-line px-3 py-2 has-checked:border-amber has-checked:bg-amber/10 has-focus-visible:outline-2 has-focus-visible:outline-amber"
              >
                <input
                  type="radio"
                  name="tone"
                  value={value}
                  checked={tone === value}
                  onChange={() => setTone(value)}
                  className="sr-only"
                />
                <span className="flex" aria-hidden>
                  {Array.from({ length: i + 1 }, (_, k) => (
                    <Flame key={k} className="size-4 text-amber" />
                  ))}
                </span>
                <span className="font-bold">{m.form.tones[value].name}</span>
                <span className="text-sm text-muted">{m.form.tones[value].hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="submit"
            disabled={running}
            className="flex items-center gap-2 bg-amber px-6 py-3 text-lg font-bold text-ink shadow-[0_0_24px_rgb(255_176_0/0.45)] hover:bg-[#ffc43d] disabled:cursor-wait disabled:opacity-70"
          >
            <Flame aria-hidden className="size-5" />
            {running ? m.form.submitting : m.form.submit}
          </button>
          <p id="roast-lang-note" className="text-sm text-muted">
            {m.form.langNote}
          </p>
        </div>
        {previousRoastId && <p className="border-s-2 border-amber ps-3 text-sm text-amber">{m.result.reroastNote}</p>}
        <Turnstile ref={turnstile} lang={lang} action="roast" onToken={(v) => (token.current = v)} />
        {error && phase !== "error" && (
          <p role="alert" className="text-amber">
            {error}
          </p>
        )}
      </form>

      {lines.length > 0 && (
        <div className="space-y-3">
          <Terminal label={m.terminal.label} lines={lines} cursor={phase === "running"} />
          {stillCooking && phase === "running" && <p className="text-muted" role="status">{m.terminal.stillCooking}</p>}
          {phase === "error" && (
            <button
              type="button"
              onClick={() => {
                setPhase("idle");
                setLines([]);
                setError(null);
                inputRef.current?.focus();
              }}
              className="border border-amber px-4 py-2 text-amber hover:bg-amber/10"
            >
              {m.terminal.tryAgain}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
