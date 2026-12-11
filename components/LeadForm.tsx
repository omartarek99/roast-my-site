"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { Lock } from "lucide-react";
import type { LeadFormState } from "@/app/(en)/r/[id]/actions";
import type { Messages } from "@/lib/i18n/messages";
import { Turnstile, type TurnstileHandle } from "./Turnstile";

type Action = (prev: LeadFormState, form: FormData) => Promise<LeadFormState>;

/**
 * Stays mounted in the same place after unlocking, so its success message survives the
 * server re-render that reveals the full list.
 */
export function LeadForm({
  action,
  m,
  lang,
  lockedTitle,
  lockedBody,
  unlocked,
}: {
  action: Action;
  m: Messages["lead"];
  lang: string;
  lockedTitle: string;
  lockedBody: string;
  unlocked: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" });
  const id = useId();
  const turnstile = useRef<TurnstileHandle>(null);
  // A Turnstile token works once: get a new one after every failed attempt.
  useEffect(() => {
    if (state.status === "error") turnstile.current?.reset();
  }, [state]);
  if (state.status === "ok") {
    return (
      <p role="status" className="mt-4 border-s-2 border-green ps-3 text-green">
        {m.unlocked} {state.emailSent ? m.emailSent : ""}
      </p>
    );
  }
  if (unlocked) return null;
  const errors = state.status === "error" ? state.errors : [];
  const values = state.status === "error" ? state.values : { email: "", whatsapp: "" };
  const emailErr = errors.includes("bad_email");
  const waErr = errors.includes("bad_whatsapp");
  const general = errors.filter((e) => e !== "bad_email" && e !== "bad_whatsapp");
  const input = "mt-1 w-full border bg-ink px-3 py-2 text-text placeholder:text-muted/70 focus:border-amber focus:outline-none";

  return (
    <form action={formAction} noValidate className="mt-4 border border-dashed border-amber/60 p-5" aria-describedby={`${id}-privacy`}>
      <p className="flex items-center gap-2 font-bold text-amber">
        <Lock aria-hidden className="size-4" />
        {lockedTitle}
      </p>
      <p className="mt-1">{lockedBody}</p>
      <p className="mt-1 text-sm text-muted">{m.either}</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-email`} className="text-sm">
            {m.email}
          </label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            defaultValue={values.email}
            aria-invalid={emailErr || undefined}
            aria-describedby={emailErr ? `${id}-email-err` : undefined}
            className={`${input} ${emailErr ? "border-inferno" : "border-line"}`}
          />
          {emailErr && (
            <p id={`${id}-email-err`} className="mt-1 text-sm text-inferno">
              {m.errors.bad_email}
            </p>
          )}
        </div>
        <div>
          <label htmlFor={`${id}-wa`} className="text-sm">
            {m.whatsapp}
          </label>
          <input
            id={`${id}-wa`}
            name="whatsapp"
            type="tel"
            dir="ltr"
            autoComplete="tel"
            inputMode="tel"
            defaultValue={values.whatsapp}
            aria-invalid={waErr || undefined}
            aria-describedby={`${id}-wa-hint${waErr ? ` ${id}-wa-err` : ""}`}
            className={`${input} ${waErr ? "border-inferno" : "border-line"}`}
          />
          <p id={`${id}-wa-hint`} className="mt-1 text-xs text-muted">
            {m.whatsappHint}
          </p>
          {waErr && (
            <p id={`${id}-wa-err`} className="mt-1 text-sm text-inferno">
              {m.errors.bad_whatsapp}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-2 text-sm">
        <label className="flex items-start gap-3">
          <input type="checkbox" name="contactOptIn" className="mt-1 size-4 accent-amber" />
          <span>{m.contactOptIn}</span>
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="hallOfFlameOptIn" className="mt-1 size-4 accent-amber" />
          <span>{m.hallOptIn}</span>
        </label>
      </div>

      <div className="mt-3">
        <Turnstile ref={turnstile} lang={lang} action="unlock" />
      </div>

      <div role="alert" className="mt-3 text-sm text-inferno">
        {general.map((e) => (
          <p key={e}>{m.errors[e]}</p>
        ))}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="mt-2 bg-amber px-5 py-3 font-bold text-ink hover:bg-[#ffc43d] disabled:opacity-60"
      >
        {pending ? m.submitting : m.submit}
      </button>
      <p id={`${id}-privacy`} className="mt-3 text-xs text-muted">
        {m.privacy}
      </p>
    </form>
  );
}
