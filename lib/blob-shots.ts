/**
 * Screenshots in a private Vercel Blob store, deleted automatically after 30 days
 * (Blob's ttlDays), so no cleanup cron is needed. Served through /r/[id]/screenshot.
 */
import { get, put } from "@vercel/blob";
import type { Screenshot, ScreenshotStore } from "./store";

export const SCREENSHOT_TTL_DAYS = 30;

const pathFor = (id: string) => `shots/${id}`;

export class BlobScreenshotStore implements ScreenshotStore {
  async put(id: string, shot: Screenshot) {
    await put(pathFor(id), Buffer.from(shot.base64, "base64"), {
      access: "private",
      contentType: shot.mimeType,
      addRandomSuffix: false,
      ttlDays: SCREENSHOT_TTL_DAYS,
    });
    return true;
  }

  async get(id: string) {
    const res = await get(pathFor(id), { access: "private" }).catch(() => null);
    if (!res || res.statusCode !== 200) return null;
    const data = Buffer.from(await new Response(res.stream).arrayBuffer());
    return { mimeType: res.blob.contentType, data };
  }
}

/** True once a screenshot taken at createdAt has passed the Blob TTL. */
export function screenshotExpired(createdAt: string, now = Date.now()): boolean {
  return now - new Date(createdAt).getTime() > SCREENSHOT_TTL_DAYS * 24 * 60 * 60 * 1000;
}
