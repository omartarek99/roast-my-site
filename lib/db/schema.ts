/**
 * Database schema (Neon Postgres via Drizzle). No page HTML and no IP
 * addresses are stored: only compact findings, the roast text and leads.
 */
import { boolean, doublePrecision, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { GroundedRoast } from "../roast/grounding";
import type { ScoreBreakdown } from "../scoring";
import type { StoredFinding } from "../store";

export const roasts = pgTable(
  "roasts",
  {
    id: text().primaryKey(),
    createdAt: timestamp({ withTimezone: true, mode: "date" }).notNull().defaultNow(),
    url: text().notNull(),
    domain: text().notNull(),
    lang: text({ enum: ["en", "ar"] }).notNull(),
    tone: text({ enum: ["mild", "spicy", "brutal"] }).notNull(),
    score: integer().notNull(),
    breakdown: jsonb().$type<ScoreBreakdown>().notNull(),
    speedUnknown: boolean().notNull(),
    findings: jsonb().$type<StoredFinding[]>().notNull(),
    roast: jsonb().$type<GroundedRoast>().notNull(),
    hasScreenshot: boolean().notNull().default(false),
    screenshotUrl: text(),
    model: text().notNull(),
    costUsd: doublePrecision().notNull(),
    durationMs: integer().notNull(),
    previousRoastId: text(),
  },
  (t) => [index("roasts_domain_created_idx").on(t.domain, t.createdAt)],
);

export const leads = pgTable(
  "leads",
  {
    id: text().primaryKey(),
    createdAt: timestamp({ withTimezone: true, mode: "date" }).notNull().defaultNow(),
    roastId: text()
      .notNull()
      .references(() => roasts.id, { onDelete: "cascade" }),
    email: text(),
    whatsapp: text(),
    contactOptIn: boolean().notNull().default(false),
    hallOfFlameOptIn: boolean().notNull().default(false),
    lang: text({ enum: ["en", "ar"] }).notNull(),
  },
  (t) => [index("leads_created_idx").on(t.createdAt), index("leads_roast_idx").on(t.roastId)],
);
