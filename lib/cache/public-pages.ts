// Server-only: share PUBLIC page data (what every visitor sees) between visitors for a short time,
// so a spike of visitors to the same profile or EPK doesn't rebuild it from the database each time.
// Never put viewer-specific data (follow state, blocks, owner tools) in here.
import { revalidateTag, unstable_cache } from "next/cache";

export const PUBLIC_TTL_SECONDS = 60;
const tagFor = (username: string) => `public-user:${username.toLowerCase()}`;

/** Runs `load` at most once per username per minute; everyone else gets the saved copy. */
export function cachedPublic<T>(kind: string, username: string, load: () => Promise<T>): Promise<T> {
  return unstable_cache(load, ["public-v1", kind, username.toLowerCase()], { revalidate: PUBLIC_TTL_SECONDS, tags: [tagFor(username)] })();
}

/** After a member edits their profile or EPK: drop the saved copy so visitors see the change straight away. */
export function refreshPublicUser(...usernames: (string | null | undefined)[]) {
  for (const u of usernames) {
    if (!u) continue;
    try {
      revalidateTag(tagFor(u), { expire: 0 });
    } catch {
      // Outside a request (e.g. tests): nothing is cached, so nothing to drop.
    }
  }
}
