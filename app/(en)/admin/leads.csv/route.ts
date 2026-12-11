import { cookies } from "next/headers";
import { ADMIN_COOKIE, isAdminToken } from "@/lib/auth";
import { toCsv } from "@/lib/leads";
import { getStore } from "@/lib/store";

export async function GET() {
  if (!isAdminToken((await cookies()).get(ADMIN_COOKIE)?.value)) return new Response("Unauthorized", { status: 401 });
  const leads = await (await getStore()).listLeads(100_000);
  const csv = toCsv([
    ["created_at", "website", "domain", "score", "email", "whatsapp", "ok_to_contact", "hall_of_flame", "lang", "roast_id"],
    ...leads.map((l) => [l.createdAt, l.url, l.domain, l.score, l.email, l.whatsapp, l.contactOptIn, l.hallOfFlameOptIn, l.lang, l.roastId]),
  ]);
  const day = new Date().toISOString().slice(0, 10);
  // BOM so Excel opens Arabic text as UTF-8.
  return new Response(`﻿${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="roast-leads-${day}.csv"`,
      "cache-control": "no-store",
    },
  });
}
