/**
 * Roast storage. M3 ships a local file store for development (.data/, git-ignored).
 * The Neon/Drizzle store replaces it in M4; it must keep this interface.
 * Never stores page HTML: only compact findings and the roast text.
 */
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Finding } from "./findings";
import type { GroundedRoast } from "./roast/grounding";
import type { Lang, Tone } from "./roast/schema";
import type { ScoreBreakdown } from "./scoring";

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
  findings: Pick<Finding, "id" | "area" | "status" | "detail" | "params">[];
  roast: GroundedRoast;
  hasScreenshot: boolean;
  model: string;
  costUsd: number;
  durationMs: number;
  previousRoastId: string | null;
}

export interface RoastStore {
  save(roast: Omit<StoredRoast, "id" | "createdAt">, screenshot: { mimeType: string; base64: string } | null): Promise<StoredRoast>;
  get(id: string): Promise<StoredRoast | null>;
  getScreenshot(id: string): Promise<{ mimeType: string; data: Buffer } | null>;
}

const ID_ALPHABET = "23456789abcdefghijkmnpqrstuvwxyz"; // no 0/1/l/o: easy to read aloud
export const ID_RE = /^[23456789abcdefghijkmnpqrstuvwxyz]{8}$/;

export function newId(): string {
  const bytes = randomBytes(8);
  return [...bytes].map((b) => ID_ALPHABET[b % ID_ALPHABET.length]).join("");
}

class FileStore implements RoastStore {
  constructor(private readonly dir: string) {}

  async save(data: Omit<StoredRoast, "id" | "createdAt">, screenshot: { mimeType: string; base64: string } | null) {
    await mkdir(path.join(this.dir, "roasts"), { recursive: true });
    const roast: StoredRoast = { ...data, id: newId(), createdAt: new Date().toISOString(), hasScreenshot: !!screenshot };
    await writeFile(path.join(this.dir, "roasts", `${roast.id}.json`), JSON.stringify(roast));
    if (screenshot) {
      await mkdir(path.join(this.dir, "shots"), { recursive: true });
      await writeFile(path.join(this.dir, "shots", `${roast.id}.${ext(screenshot.mimeType)}`), Buffer.from(screenshot.base64, "base64"));
    }
    return roast;
  }

  async get(id: string) {
    if (!ID_RE.test(id)) return null;
    try {
      return JSON.parse(await readFile(path.join(this.dir, "roasts", `${id}.json`), "utf8")) as StoredRoast;
    } catch {
      return null;
    }
  }

  async getScreenshot(id: string) {
    if (!ID_RE.test(id)) return null;
    for (const [e, mimeType] of [["jpg", "image/jpeg"], ["png", "image/png"], ["webp", "image/webp"]] as const) {
      try {
        return { mimeType, data: await readFile(path.join(this.dir, "shots", `${id}.${e}`)) };
      } catch {
        // try the next extension
      }
    }
    return null;
  }
}

function ext(mime: string): string {
  return mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
}

let store: RoastStore | null = null;
export function getStore(): RoastStore {
  if (store) return store;
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_FILE_STORE) {
    throw new Error("No database configured: the file store is for development only (DATABASE_URL arrives in M4).");
  }
  store = new FileStore(path.join(process.cwd(), ".data"));
  return store;
}
