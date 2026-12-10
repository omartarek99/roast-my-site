import { loadRoast } from "@/lib/roasts";
import { renderShareImage } from "@/lib/share-image";

/** Downloadable share card, 1080×1350 (4:5, the tallest Instagram feed size). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const roast = await loadRoast(id);
  if (!roast) return new Response("Not found", { status: 404 });
  const img = await renderShareImage(roast, { width: 1080, height: 1350 });
  img.headers.set("cache-control", "public, max-age=86400, immutable");
  return img;
}
