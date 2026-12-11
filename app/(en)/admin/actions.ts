"use server";

import { cookies, headers } from "next/headers";
import { ADMIN_COOKIE, ADMIN_SESSION_MS, adminToken, checkAdminPassword } from "@/lib/auth";
import { clientIp, getLimits, ipKey } from "@/lib/limits";
import { BASE_PATH } from "@/lib/site";

export type LoginState = { error: string | null };

const cookieOptions = {
  path: `${BASE_PATH}/admin`,
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
};

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (!process.env.ADMIN_PASSWORD) return { error: "Admin is disabled: ADMIN_PASSWORD is not set." };
  try {
    const gate = await getLimits().adminLogin.limit(ipKey(clientIp(await headers())));
    if (!gate.success) return { error: "Too many attempts. Try again in 15 minutes." };
  } catch {
    return { error: "Sign-in is unavailable: the rate limiter isn't configured." };
  }
  if (!checkAdminPassword(String(form.get("password") ?? ""))) {
    // Slows guessing further on top of the per-IP limit above.
    await new Promise((r) => setTimeout(r, 800));
    console.warn(JSON.stringify({ event: "admin_login_failed" }));
    return { error: "Wrong password." };
  }
  (await cookies()).set(ADMIN_COOKIE, adminToken(), { ...cookieOptions, maxAge: ADMIN_SESSION_MS / 1000 });
  return { error: null };
}

export async function logout(): Promise<void> {
  (await cookies()).set(ADMIN_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}
