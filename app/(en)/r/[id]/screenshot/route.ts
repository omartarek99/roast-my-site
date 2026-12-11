import { getStore, ID_RE } from "@/lib/store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID_RE.test(id)) return new Response("Not found", { status: 404 });
  const shot = await (await getStore()).getScreenshot(id);
  if (!shot) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(shot.data), {
    headers: {
      "content-type": shot.mimeType,
      "cache-control": "public, max-age=86400, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
