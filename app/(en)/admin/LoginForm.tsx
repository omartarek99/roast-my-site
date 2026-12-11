"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { error: null });
  return (
    <form action={action} className="mt-6 max-w-sm space-y-3">
      <label htmlFor="admin-password" className="block text-sm">
        Password
      </label>
      <input
        id="admin-password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        aria-invalid={!!state.error || undefined}
        aria-describedby={state.error ? "admin-error" : undefined}
        className="w-full border border-line bg-ink px-3 py-2 focus:border-amber focus:outline-none"
      />
      {state.error && (
        <p id="admin-error" role="alert" className="text-sm text-inferno">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="bg-amber px-5 py-2 font-bold text-ink disabled:opacity-60">
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
