import { neon } from "@neondatabase/serverless";
import { and, count, desc, eq, gte, isNull, sum } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { newId, type LeadInput, type LeadRow, type NewRoast, type RoastStore, type Screenshot, type ScreenshotStore, type StoredRoast } from "../store";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Postgres store. Takes any Drizzle Postgres database (Neon in production, PGlite in tests). */
export class DbStore implements RoastStore {
  constructor(
    private readonly db: Db,
    private readonly shots: ScreenshotStore,
  ) {}

  async save(data: NewRoast, screenshot: Screenshot | null): Promise<StoredRoast> {
    const id = newId();
    const hasScreenshot = screenshot ? await this.shots.put(id, screenshot).catch(() => false) : false;
    const [row] = await this.db
      .insert(schema.roasts)
      .values({
        id,
        url: data.url,
        domain: data.domain,
        lang: data.lang,
        tone: data.tone,
        score: data.score,
        breakdown: data.breakdown,
        speedUnknown: data.speedUnknown,
        findings: data.findings,
        roast: data.roast,
        hasScreenshot,
        model: data.model,
        costUsd: data.costUsd,
        durationMs: data.durationMs,
        previousRoastId: data.previousRoastId,
      })
      .returning();
    return toStored(row);
  }

  async get(id: string) {
    const [row] = await this.db.select().from(schema.roasts).where(eq(schema.roasts.id, id)).limit(1);
    return row ? toStored(row) : null;
  }

  getScreenshot(id: string) {
    return this.shots.get(id);
  }

  async saveLead(lead: LeadInput) {
    const l = schema.leads;
    const [dup] = await this.db
      .select({ id: l.id, createdAt: l.createdAt })
      .from(l)
      .where(
        and(
          eq(l.roastId, lead.roastId),
          lead.email === null ? isNull(l.email) : eq(l.email, lead.email),
          lead.whatsapp === null ? isNull(l.whatsapp) : eq(l.whatsapp, lead.whatsapp),
        ),
      )
      .limit(1);
    if (dup) return { id: dup.id, createdAt: dup.createdAt.toISOString(), duplicate: true };
    const [row] = await this.db
      .insert(l)
      .values({ id: newId(), ...lead })
      .returning({ id: l.id, createdAt: l.createdAt });
    return { id: row.id, createdAt: row.createdAt.toISOString(), duplicate: false };
  }

  async roastStats(since: Date) {
    const r = schema.roasts;
    const [row] = await this.db
      .select({ count: count(), costUsd: sum(r.costUsd) })
      .from(r)
      .where(gte(r.createdAt, since));
    return { count: Number(row?.count ?? 0), costUsd: Number(row?.costUsd ?? 0) };
  }

  async listLeads(limit: number): Promise<LeadRow[]> {
    const l = schema.leads;
    const r = schema.roasts;
    const rows = await this.db
      .select({
        id: l.id,
        createdAt: l.createdAt,
        roastId: l.roastId,
        email: l.email,
        whatsapp: l.whatsapp,
        contactOptIn: l.contactOptIn,
        hallOfFlameOptIn: l.hallOfFlameOptIn,
        lang: l.lang,
        domain: r.domain,
        url: r.url,
        score: r.score,
      })
      .from(l)
      .innerJoin(r, eq(l.roastId, r.id))
      .orderBy(desc(l.createdAt))
      .limit(limit);
    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  }
}

function toStored(row: typeof schema.roasts.$inferSelect): StoredRoast {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    url: row.url,
    domain: row.domain,
    lang: row.lang,
    tone: row.tone,
    score: row.score,
    breakdown: row.breakdown,
    speedUnknown: row.speedUnknown,
    findings: row.findings,
    roast: row.roast,
    hasScreenshot: row.hasScreenshot,
    model: row.model,
    costUsd: row.costUsd,
    durationMs: row.durationMs,
    previousRoastId: row.previousRoastId,
  };
}

export function createNeonStore(databaseUrl: string, shots: ScreenshotStore): RoastStore {
  const db = drizzle({ client: neon(databaseUrl), schema });
  return new DbStore(db as unknown as Db, shots);
}
