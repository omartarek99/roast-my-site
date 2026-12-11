import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import Link from "next/link";
import { Download, LogOut } from "lucide-react";
import { ADMIN_COOKIE, isAdminToken } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { logout } from "./actions";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Admin | Roast My Site", robots: { index: false, follow: false } };

// Depends on the session cookie on every request.
export const instant = false;

const LIMIT = 1000;

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export default async function AdminPage() {
  // Session expiry compares against the current time, so this must render per request.
  await connection();
  const authed = isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value);

  if (!authed) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-bold">Roast My Site admin</h1>
        {process.env.ADMIN_PASSWORD ? <LoginForm /> : <p className="mt-4 text-muted">Admin is disabled: set ADMIN_PASSWORD.</p>}
      </main>
    );
  }

  const store = await getStore();
  const leads = await store.listLeads(LIMIT);
  const [day, month] = await Promise.all([store.roastStats(daysAgo(1)), store.roastStats(daysAgo(30))]);
  const usd = (n: number) => `$${n.toFixed(2)}`;
  const optedIn = leads.filter((l) => l.contactOptIn).length;
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Qatar" });

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Leads</h1>
        <div className="flex gap-2">
          <a href="admin/leads.csv" className="flex items-center gap-2 border border-line px-3 py-2 text-sm hover:border-amber hover:text-amber">
            <Download aria-hidden className="size-4" />
            Download CSV
          </a>
          <form action={logout}>
            <button type="submit" className="flex items-center gap-2 border border-line px-3 py-2 text-sm hover:border-amber hover:text-amber">
              <LogOut aria-hidden className="size-4" />
              Sign out
            </button>
          </form>
        </div>
      </div>
      <dl className="mt-4 grid max-w-xl grid-cols-2 gap-4 border border-line p-4 text-sm">
        <div>
          <dt className="text-muted">Roasts, last 24 h</dt>
          <dd className="text-lg font-bold">
            {day.count} · {usd(day.costUsd)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Roasts, last 30 days</dt>
          <dd className="text-lg font-bold">
            {month.count} · {usd(month.costUsd)}
            {month.count > 0 && <span className="ms-2 text-sm font-normal text-muted">{usd(month.costUsd / month.count)} each</span>}
          </dd>
        </div>
      </dl>
      <p className="mt-4 text-muted">
        {leads.length} {leads.length === 1 ? "lead" : "leads"}
        {leads.length === LIMIT ? ` (newest ${LIMIT})` : ""}, {optedIn} agreed to be contacted. Contact only those marked Yes.
      </p>

      {leads.length === 0 ? (
        <p className="mt-8 text-muted">No leads yet.</p>
      ) : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[800px] border-collapse text-sm">
            <caption className="sr-only">Leads, newest first</caption>
            <thead>
              <tr className="border-b border-line text-start text-muted">
                {["Date (Doha)", "Website", "Score", "Email", "WhatsApp", "OK to contact", "Hall of Flame", "Lang"].map((h) => (
                  <th key={h} scope="col" className="px-2 py-2 text-start font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className="border-b border-line/60">
                  <td className="whitespace-nowrap px-2 py-2">{date.format(new Date(l.createdAt))}</td>
                  <td className="px-2 py-2">
                    <Link href={`/r/${l.roastId}`} className="text-amber underline-offset-2 hover:underline">
                      {l.domain}
                    </Link>
                  </td>
                  <td className="px-2 py-2">{l.score}</td>
                  <td className="px-2 py-2 break-all">{l.email ?? ""}</td>
                  <td className="whitespace-nowrap px-2 py-2" dir="ltr">
                    {l.whatsapp ?? ""}
                  </td>
                  <td className={`px-2 py-2 ${l.contactOptIn ? "font-bold text-green" : "text-muted"}`}>{l.contactOptIn ? "Yes" : "No"}</td>
                  <td className="px-2 py-2">{l.hallOfFlameOptIn ? "Yes" : "No"}</td>
                  <td className="px-2 py-2">{l.lang}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
