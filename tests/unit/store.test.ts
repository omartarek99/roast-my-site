import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { DbStore, type Db } from "@/lib/db/store";
import { FileStore, ID_RE, NoScreenshotStore, type NewRoast, type RoastStore } from "@/lib/store";

const roast: NewRoast = {
  url: "https://shop.example/",
  domain: "shop.example",
  lang: "ar",
  tone: "brutal",
  score: 42,
  breakdown: { checks: 50 } as NewRoast["breakdown"],
  speedUnknown: false,
  findings: [{ id: "html.title", area: "seo", status: "fail", detail: "No title.", params: { length: 0 } }],
  roast: {
    headline: "عنوان",
    roasts: [],
    fixes: [],
    compliment: { findingId: "html.https", line: "x" },
  } as unknown as NewRoast["roast"],
  model: "claude-sonnet-5-5",
  costUsd: 0.031,
  durationMs: 12000,
  previousRoastId: null,
};

function contract(name: string, make: () => Promise<{ store: RoastStore; cleanup: () => Promise<void> }>) {
  describe(`${name} store`, () => {
    let store: RoastStore;
    let cleanup: () => Promise<void>;
    beforeAll(async () => ({ store, cleanup } = await make()));
    afterAll(() => cleanup());

    it("saves and reads back a roast", async () => {
      const saved = await store.save(roast, null);
      expect(saved.id).toMatch(ID_RE);
      expect(saved.hasScreenshot).toBe(false);
      const got = await store.get(saved.id);
      expect(got).toMatchObject({ ...roast, id: saved.id });
      expect(new Date(got!.createdAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
    });

    it("sums roast count and cost since a time", async () => {
      const before = await store.roastStats(new Date(Date.now() - 60_000));
      await store.save({ ...roast, costUsd: 0.02 }, null);
      const after = await store.roastStats(new Date(Date.now() - 60_000));
      expect(after.count).toBe(before.count + 1);
      expect(after.costUsd).toBeCloseTo(before.costUsd + 0.02, 6);
      expect(await store.roastStats(new Date(Date.now() + 60_000))).toEqual({ count: 0, costUsd: 0 });
    });

    it("returns null for unknown ids", async () => {
      expect(await store.get("zzzzzzzz")).toBeNull();
    });

    it("saves leads, de-duplicates repeats and lists newest first with the roast", async () => {
      const r = await store.save(roast, null);
      const a = await store.saveLead({ roastId: r.id, email: "a@shop.example", whatsapp: null, contactOptIn: true, hallOfFlameOptIn: false, lang: "ar" });
      expect(a.duplicate).toBe(false);
      const again = await store.saveLead({ roastId: r.id, email: "a@shop.example", whatsapp: null, contactOptIn: false, hallOfFlameOptIn: false, lang: "ar" });
      expect(again).toMatchObject({ id: a.id, duplicate: true });
      await new Promise((res) => setTimeout(res, 5));
      const b = await store.saveLead({ roastId: r.id, email: null, whatsapp: "+97455501234", contactOptIn: false, hallOfFlameOptIn: true, lang: "en" });
      expect(b.duplicate).toBe(false);

      const leads = await store.listLeads(10);
      const mine = leads.filter((l) => l.roastId === r.id);
      expect(mine.map((l) => l.id)).toEqual([b.id, a.id]);
      expect(mine[1]).toMatchObject({ email: "a@shop.example", contactOptIn: true, domain: "shop.example", score: 42, url: "https://shop.example/" });
      expect(mine[0]).toMatchObject({ whatsapp: "+97455501234", hallOfFlameOptIn: true });
    });
  });
}

contract("file", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "rms-"));
  return { store: new FileStore(dir), cleanup: () => rm(dir, { recursive: true, force: true }) };
});

contract("postgres (PGlite, real migrations)", async () => {
  const client = new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  return { store: new DbStore(db as unknown as Db, new NoScreenshotStore()), cleanup: () => client.close() };
});
