/**
 * Short links for media URLs an agent passes on to a chat.
 *
 * Why: Meta's creative URLs are signed and about 600 characters long. On 2026-11-30 the Wakeel agent
 * wrote six of them into one reply, about 1,500 output tokens, and each model step took 10–25 s
 * instead of 2. The agent now gets /api/m/<id> (about 70 characters), which redirects to the original.
 *
 * Only URLs this server already returned to the MCP caller are stored, keyed by a hash, so the
 * redirect cannot be pointed anywhere else. Memory only: a restart forgets them, which is fine for a
 * chat reply (the signed URLs expire within days anyway).
 */
import { createHash } from "node:crypto";

const MAX = 20_000;
const links = new Map<string, string>();

const idOf = (url: string) => createHash("sha256").update(url).digest("base64url").slice(0, 16);

/** The public origin of this dashboard, for absolute links. */
export function publicOrigin(request: Request): string {
  const railway = process.env.RAILWAY_PUBLIC_DOMAIN?.trim();
  if (railway) return `https://${railway}`;
  const host = request.headers.get("x-forwarded-host") ?? new URL(request.url).host;
  return `https://${host}`;
}

/** Stores an https URL and returns its short link; anything else is returned unchanged. */
export function shortMediaUrl(url: unknown, origin: string): unknown {
  if (typeof url !== "string" || !/^https:\/\//iu.test(url) || url.length < 120) return url;
  const id = idOf(url);
  if (!links.has(id)) {
    links.set(id, url);
    while (links.size > MAX) links.delete(links.keys().next().value as string);
  }
  return `${origin}/api/m/${id}`;
}

/** The original URL for a short link id, or undefined. */
export function resolveShortMedia(id: string): string | undefined {
  return /^[A-Za-z0-9_-]{16}$/u.test(id) ? links.get(id) : undefined;
}

const MEDIA_FIELDS = new Set([
  "imageUrl",
  "thumbnailUrl",
  "pictureUrl",
  "posterUrl",
  "coverImageUrl",
]);

/** Replaces long media URLs in a page of list items with short links. */
export function shortenMediaFields(items: unknown, origin: string): unknown {
  if (!Array.isArray(items)) return items;
  return items.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    const out: Record<string, unknown> = { ...(item as Record<string, unknown>) };
    for (const key of Object.keys(out))
      if (MEDIA_FIELDS.has(key)) out[key] = shortMediaUrl(out[key], origin);
    return out;
  });
}
