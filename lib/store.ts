/**
 * Roast and lead storage.
 * - Production: Neon Postgres via Drizzle (DATABASE_URL), see lib/db/store.ts.
 * - Development without DATABASE_URL: a local file store in .data/ (git-ignored).
 * Never stores page HTML or IP addresses: only compact findings, the roast text and leads.
 */
import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Finding } from "./findings";
import type { GroundedRoast } from "./roast/grounding";
import type { Lang, Tone } from "./roast/schema";
import type { ScoreBreakdown } from "./scoring";

export type StoredFinding = Pick<Finding, "id" | "area" | "status" | "detail" | "params">;

export interface StoredRoast {
  id: string;
  createdAt: string;
  url: string;
  domain: string;
  lang: Lang;
  tone: Tone;
  score: number;
  breakdown: ScoreBreakdown;
  speedUnknown: boolean;
  findings: StoredFinding[];
  roast: GroundedRoast;
  hasScreenshot: boolean;
  model: string;
  costUsd: number;
  durationMs: number;
  previousRoastId: string | null;
}

export type NewRoast = Omit<StoredRoast, "id" | "createdAt" | "hasScreenshot">;
export type Screenshot = { mimeType: string; base64: string };

export interface LeadInput {
  roastId: string;
  email: string | null;
  whatsapp: string | null;
  contactOptIn: boolean;
  hallOfFlameOptIn: boolean;
  lang: Lang;
}

export interface LeadRow extends LeadInput {
  id: string;
  createdAt: string;
  domain: string;
  url: string;
  score: number;
}

export interface RoastStore {
  save(roast: NewRoast, screenshot: Screenshot | null): Promise<StoredRoast>;
  get(id: string): Promise<StoredRoast | null>;
  getScreenshot(id: string): Promise<{ mimeType: string; data: Buffer } | null>;
  /** Saves a lead. An identical repeat (same roast and contact) returns the first one with duplicate: true. */
  saveLead(lead: LeadInput): Promise<{ id: string; createdAt: string; duplicate: boolean }>;
  /** Newest first, joined with the roast's domain, URL and score. */
  listLeads(limit: number): Promise<LeadRow[]>;
  /** Roast count and model spend since a time, for the admin cost view. */
  roastStats(since: Date): Promise<{ count: number; costUsd: number }>;
}

/** Screenshot storage, separate from the database (Vercel Blob in M5). */
export interface ScreenshotStore {
  put(id: string, shot: Screenshot): Promise<boolean>;
  get(id: string): Promise<{ mimeType: string; data: Buffer } | null>;
}

const ID_ALPHABET = "23456789abcdefghijkmnpqrstuvwxyz"; // no 0/1/l/o: easy to read aloud
export const ID_RE = /^[23456789abcdefghijkmnpqrstuvwxyz]{8}$/;

export function newId(): string {
  const bytes = randomBytes(8);
  return [...bytes].map((b) => ID_ALPHABET[b % ID_ALPHABET.length]).join("");
}

function ext(mime: string): string {
  return mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
}

export class FileScreenshotStore implements ScreenshotStore {
  constructor(private readonly dir: string) {}

  async put(id: string, shot: Screenshot) {
    await mkdir(/*turbopackIgnore: true*/ this.dir, { recursive: true });
    await writeFile(path.join(/*turbopackIgnore: true*/ this.dir, `${id}.${ext(shot.mimeType)}`), Buffer.from(shot.base64, "base64"));
    return true;
  }

  async get(id: string) {
    if (!ID_RE.test(id)) return null;
    for (const [e, mimeType] of [["jpg", "image/jpeg"], ["png", "image/png"], ["webp", "image/webp"]] as const) {
      try {
        return { mimeType, data: await readFile(path.join(/*turbopackIgnore: true*/ this.dir, `${id}.${e}`)) };
      } catch {
        // try the next extension
      }
    }
    return null;
  }
}

/** Used in production until Blob storage arrives (M5): roasts work, without a screenshot. */
export class NoScreenshotStore implements ScreenshotStore {
  async put() {
    return false;
  }
  async get() {
    return null;
  }
}

export function sameContact(a: Pick<LeadInput, "email" | "whatsapp">, b: Pick<LeadInput, "email" | "whatsapp">) {
  return (a.email ?? null) === (b.email ?? null) && (a.whatsapp ?? null) === (b.whatsapp ?? null);
}

export class FileStore implements RoastStore {
  private readonly shots: ScreenshotStore;
  constructor(
    private readonly dir: string,
    shots?: ScreenshotStore,
  ) {
    this.shots = shots ?? new FileScreenshotStore(path.join(/*turbopackIgnore: true*/ dir, "shots"));
  }

  async save(data: NewRoast, screenshot: Screenshot | null) {
    await mkdir(path.join(/*turbopackIgnore: true*/ this.dir, "roasts"), { recursive: true });
    const id = newId();
    const hasScreenshot = screenshot ? await this.shots.put(id, screenshot) : false;
    const roast: StoredRoast = { ...data, id, createdAt: new Date().toISOString(), hasScreenshot };
    await writeFile(path.join(/*turbopackIgnore: true*/ this.dir, "roasts", `${id}.json`), JSON.stringify(roast));
    return roast;
  }

  async get(id: string) {
    if (!ID_RE.test(id)) return null;
    try {
      return JSON.parse(await readFile(path.join(/*turbopackIgnore: true*/ this.dir, "roasts", `${id}.json`), "utf8")) as StoredRoast;
    } catch {
      return null;
    }
  }

  getScreenshot(id: string) {
    return this.shots.get(id);
  }

  private async readLeads(): Promise<(LeadInput & { id: string; createdAt: string })[]> {
    try {
      return JSON.parse(await readFile(path.join(/*turbopackIgnore: true*/ this.dir, "leads.json"), "utf8"));
    } catch {
      return [];
    }
  }

  async saveLead(lead: LeadInput) {
    const all = await this.readLeads();
    const dup = all.find((l) => l.roastId === lead.roastId && sameContact(l, lead));
    if (dup) return { id: dup.id, createdAt: dup.createdAt, duplicate: true };
    const row = { ...lead, id: newId(), createdAt: new Date().toISOString() };
    await mkdir(/*turbopackIgnore: true*/ this.dir, { recursive: true });
    await writeFile(path.join(/*turbopackIgnore: true*/ this.dir, "leads.json"), JSON.stringify([...all, row]));
    return { id: row.id, createdAt: row.createdAt, duplicate: false };
  }

  async roastStats(since: Date) {
    let count = 0;
    let costUsd = 0;
    let files: string[] = [];
    try {
      files = await readdir(path.join(/*turbopackIgnore: true*/ this.dir, "roasts"));
    } catch {
      return { count, costUsd };
    }
    for (const f of files) {
      const r = await this.get(f.slice(0, -".json".length));
      if (r && new Date(r.createdAt) >= since) {
        count++;
        costUsd += r.costUsd;
      }
    }
    return { count, costUsd };
  }

  async listLeads(limit: number) {
    const all = (await this.readLeads()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
    const rows: LeadRow[] = [];
    for (const l of all) {
      const r = await this.get(l.roastId);
      rows.push({ ...l, domain: r?.domain ?? "", url: r?.url ?? "", score: r?.score ?? 0 });
    }
    return rows;
  }
}

let store: RoastStore | null = null;

async function screenshotStore(): Promise<ScreenshotStore> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { BlobScreenshotStore } = await import("./blob-shots");
    return new BlobScreenshotStore();
  }
  return process.env.NODE_ENV === "production"
    ? new NoScreenshotStore()
    : new FileScreenshotStore(path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "shots"));
}

export async function getStore(): Promise<RoastStore> {
  if (store) return store;
  if (process.env.DATABASE_URL) {
    const { createNeonStore } = await import("./db/store");
    store = createNeonStore(process.env.DATABASE_URL, await screenshotStore());
    return store;
  }
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_FILE_STORE) {
    throw new Error("DATABASE_URL is not set: the file store is for local development only.");
  }
  store = new FileStore(path.join(/*turbopackIgnore: true*/ process.cwd(), ".data"), await screenshotStore());
  return store;
}
