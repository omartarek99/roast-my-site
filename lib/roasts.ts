import { cacheLife } from "next/cache";
import { ID_RE, getStore, type StoredRoast } from "./store";

/** Saved roasts never change, so they are cached for as long as Next allows. */
export async function loadRoast(id: string): Promise<StoredRoast | null> {
  "use cache";
  cacheLife("max");
  if (!ID_RE.test(id)) return null;
  return (await getStore()).get(id);
}
