import { loadRoast } from "@/lib/roasts";
import { renderShareImage } from "@/lib/share-image";

export const alt = "Roast My Site result: score and headline";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const roast = await loadRoast(id);
  if (!roast) return new Response("Not found", { status: 404 });
  return renderShareImage(roast, size);
}
