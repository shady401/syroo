// Vercel serverless function — GET /api/instagram-reels
// Proxies a single-account Behold.so JSON feed server-side so Syroo Reels
// automatically displays Reels from one connected Instagram account only.
//
// Resolution order:
// 1. Optional ?previewUrl=... (strictly restricted to verified Admin or Moderator callers)
// 2. process.env.INSTAGRAM_FEED_URL (server env var)
// 3. public.app_settings row with key = 'instagram_reels_feed' (managed by Admin/Moderator)

import { verifySupabaseUser } from "./_verifyUser.js";

export const config = { runtime: "nodejs" };

const DEFAULT_BEHOLD_FEED_URL = "https://feeds.behold.so/CfFMYw1ttG3xCrjTm5oy";

function isValidBeholdFeedUrl(raw: string): boolean {
  const trimmed = (raw || "").trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.hostname.toLowerCase() !== "feeds.behold.so") return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    return /^\/[A-Za-z0-9_-]{4,64}$/.test(parsed.pathname);
  } catch {
    return false;
  }
}

function sanitizeUrl(raw: unknown): string | null {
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

function asObj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function normalizeBehold(
  payload: unknown,
  showOnlyInstagram: boolean,
  source: "env" | "settings" | "default"
) {
  const root = asObj(payload);
  const rawList: unknown[] = Array.isArray(payload)
    ? payload
    : root && Array.isArray(root.posts)
    ? root.posts
    : [];
  const rootUsername =
    root && typeof root.username === "string" && root.username.trim()
      ? root.username.trim().replace(/^@+/, "")
      : null;
  const profilePictureUrl = root ? sanitizeUrl(root.profilePictureUrl) : null;
  const followersCount =
    root && typeof root.followersCount === "number" && Number.isFinite(root.followersCount)
      ? root.followersCount
      : null;
  const biography =
    root && typeof root.biography === "string" && root.biography.trim()
      ? root.biography.trim().slice(0, 300)
      : null;

  const items: Array<{
    id: string;
    mediaUrl: string;
    thumbnailUrl: string | null;
    permalink: string;
    caption: string;
    timestamp: string;
    username: string;
    mediaType: "VIDEO" | "IMAGE";
    isReel: boolean;
  }> = [];

  for (const entry of rawList) {
    const rec = asObj(entry);
    if (!rec) continue;
    const rawType = typeof rec.mediaType === "string" ? rec.mediaType.toUpperCase() : "";
    const isReel = Boolean(rec.isReel) || rawType === "REEL" || rawType === "VIDEO";
    const mediaUrl = sanitizeUrl(rec.mediaUrl);
    if (!mediaUrl) continue;

    const sizes = asObj(rec.sizes);
    const largeSize = sizes ? asObj(sizes.large) : null;
    const medSize = sizes ? asObj(sizes.medium) : null;
    const thumbnailUrl =
      sanitizeUrl(rec.thumbnailUrl) ||
      sanitizeUrl(largeSize?.mediaUrl) ||
      sanitizeUrl(medSize?.mediaUrl) ||
      (rawType === "IMAGE" ? mediaUrl : null);
    const permalink = sanitizeUrl(rec.permalink) || "https://www.instagram.com/";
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
    const id = typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : permalink;

    items.push({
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

  const videoItems = items.filter((x) => x.isReel);
  const chosen = (videoItems.length > 0 ? videoItems : items).map(({ isReel: _r, ...rest }) => rest);

  return {
    configured: true,
    username: rootUsername || chosen[0]?.username || null,
    profilePictureUrl,
    followersCount,
    biography,
    reels: chosen,
    showOnlyInstagram,
    source,
  };
}

function getSupabaseEnv() {
  const url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const anonKey =
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, anonKey, serviceKey };
}

async function isStaffUser(userId: string, authHeader: string): Promise<boolean> {
  const { url, serviceKey, anonKey } = getSupabaseEnv();
  const apiKey = serviceKey || anonKey;
  if (!url || !apiKey) return false;
  const bearer = serviceKey || (authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : anonKey);
  try {
    const res = await fetch(
      `${url}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=is_admin,is_moderator`,
      {
        headers: { apikey: apiKey, Authorization: `Bearer ${bearer}` },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) return false;
    const rows = (await res.json()) as Array<{ is_admin?: boolean; is_moderator?: boolean }>;
    return Boolean(rows?.[0]?.is_admin || rows?.[0]?.is_moderator);
  } catch {
    return false;
  }
}

async function readFeedConfigFromSupabase(authHeader: string): Promise<{
  feedUrl: string;
  showOnlyInstagram: boolean;
  disabled?: boolean;
} | null> {
  const { url, serviceKey, anonKey } = getSupabaseEnv();
  if (!url) return null;
  const apiKey = serviceKey || anonKey;
  if (!apiKey) return null;
  const bearer = serviceKey || (authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : anonKey);

  try {
    const res = await fetch(
      `${url}/rest/v1/app_settings?key=eq.instagram_reels_feed&select=value`,
      {
        headers: { apikey: apiKey, Authorization: `Bearer ${bearer}` },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      value?: { feedUrl?: string; showOnlyInstagram?: boolean; disabled?: boolean };
    }>;
    const val = rows?.[0]?.value;
    if (!val) return null;
    if (val.disabled === true) {
      return { feedUrl: "", showOnlyInstagram: true, disabled: true };
    }
    if (!val.feedUrl || !isValidBeholdFeedUrl(val.feedUrl)) return null;
    return {
      feedUrl: val.feedUrl.trim(),
      showOnlyInstagram: val.showOnlyInstagram !== false,
    };
  } catch {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  if (req.method && req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const parsedUrl = new URL(req.url ?? "/api/instagram-reels", "http://localhost");
  const previewUrl =
    typeof req.query?.previewUrl === "string"
      ? req.query.previewUrl.trim()
      : (parsedUrl.searchParams.get("previewUrl") ?? "").trim();

  const authHeader = typeof req.headers?.authorization === "string" ? req.headers.authorization : "";

  let targetFeedUrl = "";
  let showOnlyInstagram = true;
  let source: "env" | "settings" | "default" = "env";

  if (previewUrl) {
    // Only authenticated Admins or Moderators may preview an arbitrary Behold.so feed URL
    const caller = await verifySupabaseUser(authHeader);
    if (!caller || !(await isStaffUser(caller.id, authHeader))) {
      return res.status(403).json({ error: "Moderator or admin access required to preview feeds." });
    }
    if (!isValidBeholdFeedUrl(previewUrl)) {
      return res.status(400).json({ error: "Only https://feeds.behold.so/ URLs are allowed." });
    }
    targetFeedUrl = previewUrl;
    source = "settings";
  } else {
    const envFeed = (process.env.INSTAGRAM_FEED_URL || "").trim();
    if (envFeed && isValidBeholdFeedUrl(envFeed)) {
      targetFeedUrl = envFeed;
      source = "env";
    } else {
      const dbCfg = await readFeedConfigFromSupabase(authHeader);
      if (dbCfg?.disabled) {
        targetFeedUrl = "";
      } else if (dbCfg) {
        targetFeedUrl = dbCfg.feedUrl;
        showOnlyInstagram = dbCfg.showOnlyInstagram;
        source = "settings";
      } else if (isValidBeholdFeedUrl(DEFAULT_BEHOLD_FEED_URL)) {
        targetFeedUrl = DEFAULT_BEHOLD_FEED_URL;
        showOnlyInstagram = true;
        source = "default";
      }
    }
  }

  if (!targetFeedUrl) {
    return res.status(200).json({
      configured: false,
      username: null,
      reels: [],
      showOnlyInstagram: true,
      source: "none",
    });
  }

  try {
    const upstream = await fetch(targetFeedUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(9000),
      redirect: "error",
    });
    if (!upstream.ok) {
      return res.status(502).json({
        configured: true,
        username: null,
        reels: [],
        showOnlyInstagram,
        source,
        error: `Behold.so feed returned HTTP ${upstream.status}.`,
      });
    }
    const json = await upstream.json();
    const normalized = normalizeBehold(json, showOnlyInstagram, source);
    if (!previewUrl) {
      res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=300");
    }
    return res.status(200).json(normalized);
  } catch (err: any) {
    return res.status(502).json({
      configured: true,
      username: null,
      reels: [],
      showOnlyInstagram,
      source,
      error: err?.name === "TimeoutError" ? "Behold.so request timed out." : "Could not reach Behold.so feed.",
    });
  }
}
