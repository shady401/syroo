// Pure, framework-agnostic helpers for Behold.so single-account Instagram Reels feeds.

export const DEFAULT_BEHOLD_FEED_ID = "CfFMYw1ttG3xCrjTm5oy";
export const DEFAULT_BEHOLD_FEED_URL = `https://feeds.behold.so/${DEFAULT_BEHOLD_FEED_ID}`;

export interface InstagramFeedConfig {
  feedUrl: string;
  showOnlyInstagram: boolean;
  updatedAt?: string;
  disabled?: boolean;
}

export interface InstagramReelItem {
  id: string;
  mediaUrl: string;
  thumbnailUrl: string | null;
  permalink: string;
  caption: string;
  timestamp: string;
  username: string;
  mediaType: "VIDEO" | "IMAGE";
}

export interface NormalizedInstagramFeed {
  configured: boolean;
  username: string | null;
  profilePictureUrl?: string | null;
  followersCount?: number | null;
  biography?: string | null;
  reels: InstagramReelItem[];
  showOnlyInstagram: boolean;
  source: "env" | "settings" | "default" | "local" | "none";
  error?: string;
}

/**
 * Strictly validates that a URL is a legitimate HTTPS Behold.so JSON feed endpoint.
 * Blocks all other hosts, protocols, paths, and loopback/private addresses.
 */
export function isValidBeholdFeedUrl(raw: string): boolean {
  const trimmed = (raw || "").trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.hostname.toLowerCase() !== "feeds.behold.so") return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    if (!/^\/[A-Za-z0-9_-]{4,64}$/.test(parsed.pathname)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Accepts a Behold.so JSON feed URL, a pasted <behold-widget feed-id="..."> snippet,
 * or a bare Behold feed ID, and returns the canonical https://feeds.behold.so/<id> URL.
 */
export function parseBeholdFeedInput(raw: string): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

  if (isValidBeholdFeedUrl(trimmed)) return trimmed;

  const widgetMatch = trimmed.match(/feed-id=["']([A-Za-z0-9_-]{4,64})["']/i);
  if (widgetMatch?.[1]) {
    const candidate = `https://feeds.behold.so/${widgetMatch[1]}`;
    return isValidBeholdFeedUrl(candidate) ? candidate : null;
  }

  if (/^[A-Za-z0-9_-]{8,64}$/.test(trimmed)) {
    const candidate = `https://feeds.behold.so/${trimmed}`;
    return isValidBeholdFeedUrl(candidate) ? candidate : null;
  }

  return null;
}

export function sanitizeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Normalizes both Behold.so v2 ({ username, posts: [...] }) and v1 ([...]) payloads.
 * Prefers Reels / Video items so the Reels tab stays focused on vertical video.
 */
export function normalizeBeholdFeed(
  payload: unknown,
  options: { showOnlyInstagram?: boolean; source?: NormalizedInstagramFeed["source"] } = {}
): NormalizedInstagramFeed {
  const rootObj = asRecord(payload);
  const rawList: unknown[] = Array.isArray(payload)
    ? payload
    : rootObj && Array.isArray(rootObj.posts)
    ? rootObj.posts
    : [];

  const rootUsername =
    rootObj && typeof rootObj.username === "string" && rootObj.username.trim()
      ? rootObj.username.trim().replace(/^@+/, "")
      : null;

  const profilePictureUrl = rootObj ? sanitizeHttpsUrl(rootObj.profilePictureUrl) : null;
  const followersCount =
    rootObj && typeof rootObj.followersCount === "number" && Number.isFinite(rootObj.followersCount)
      ? rootObj.followersCount
      : null;
  const biography =
    rootObj && typeof rootObj.biography === "string" && rootObj.biography.trim()
      ? rootObj.biography.trim().slice(0, 300)
      : null;

  const parsedItems: Array<InstagramReelItem & { isReel: boolean }> = [];

  for (const entry of rawList) {
    const rec = asRecord(entry);
    if (!rec) continue;
    const rawType = typeof rec.mediaType === "string" ? rec.mediaType.toUpperCase() : "";
    const isReel = Boolean(rec.isReel) || rawType === "REEL" || rawType === "VIDEO";
    const mediaUrl = sanitizeHttpsUrl(rec.mediaUrl);
    if (!mediaUrl) continue;

    const sizes = asRecord(rec.sizes);
    const largeSize = sizes ? asRecord(sizes.large) : null;
    const medSize = sizes ? asRecord(sizes.medium) : null;

    const thumbnailUrl =
      sanitizeHttpsUrl(rec.thumbnailUrl) ||
      sanitizeHttpsUrl(largeSize?.mediaUrl) ||
      sanitizeHttpsUrl(medSize?.mediaUrl) ||
      (rawType === "IMAGE" ? mediaUrl : null);

    const permalink = sanitizeHttpsUrl(rec.permalink) || "https://www.instagram.com/";
    const caption =
      typeof rec.caption === "string"
        ? rec.caption.slice(0, 600)
        : typeof rec.prunedCaption === "string"
        ? rec.prunedCaption.slice(0, 600)
        : "";
    const timestamp =
      typeof rec.timestamp === "string" && rec.timestamp.trim()
        ? rec.timestamp
        : new Date().toISOString();
    const username =
      typeof rec.username === "string" && rec.username.trim()
        ? rec.username.trim().replace(/^@+/, "")
        : rootUsername || "instagram";
    const id =
      typeof rec.id === "string" && rec.id.trim()
        ? rec.id.trim()
        : permalink;

    parsedItems.push({
      id,
      mediaUrl,
      thumbnailUrl,
      permalink,
      caption,
      timestamp,
      username,
      mediaType: isReel ? "VIDEO" : "IMAGE",
      isReel,
    });
  }

  // Prefer video/reel items; fall back to all items if the account has not posted video reels yet
  const videoItems = parsedItems.filter((item) => item.isReel);
  const chosen = videoItems.length > 0 ? videoItems : parsedItems;
  const reels: InstagramReelItem[] = chosen.map(({ isReel: _ignore, ...rest }) => rest);

  return {
    configured: true,
    username: rootUsername || reels[0]?.username || null,
    profilePictureUrl,
    followersCount,
    biography,
    reels,
    showOnlyInstagram: options.showOnlyInstagram ?? true,
    source: options.source ?? "settings",
  };
}
