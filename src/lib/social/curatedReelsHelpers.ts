// Pure, framework-agnostic helpers for Mod-only curated Reels (Instagram Reels & YouTube Shorts).
// Every iframe embed URL is reconstructed strictly from validated platform allowlists and IDs.

export type CuratedReelPlatform = "instagram" | "youtube";

export interface CuratedReelItem {
  id: string;
  platform: CuratedReelPlatform;
  code: string;
  url: string;
  embedUrl: string;
  caption: string;
  addedAt: string;
  addedBy?: string;
}

export interface CuratedReelsConfig {
  items: CuratedReelItem[];
  showOnlyCurated: boolean;
  updatedAt?: string;
}

const IG_HOSTS = new Set([
  "instagram.com",
  "www.instagram.com",
  "m.instagram.com",
  "ddinstagram.com",
  "instagr.am",
]);

const YT_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
]);

const IG_CODE_RE = /^[A-Za-z0-9_-]{5,32}$/;
const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function parseCuratedReelUrl(
  raw: string
): Omit<CuratedReelItem, "id" | "caption" | "addedAt" | "addedBy"> | null {
  const trimmed = (raw || "").trim().replace(/[),.;]+$/, "");
  if (!trimmed) return null;

  let normalizedInput = trimmed;
  if (!/^https?:\/\//i.test(normalizedInput)) {
    if (/^(?:www\.|m\.)?(?:instagram\.com|instagr\.am|youtube\.com|youtu\.be)\//i.test(normalizedInput)) {
      normalizedInput = `https://${normalizedInput}`;
    } else {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(normalizedInput);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (parsed.username || parsed.password || parsed.port) return null;

  const host = parsed.hostname.toLowerCase();

  if (IG_HOSTS.has(host)) {
    const match = parsed.pathname.match(/^\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]{5,32})(?:\/|$)/i);
    const code = match?.[1];
    if (!code || !IG_CODE_RE.test(code)) return null;
    return {
      platform: "instagram",
      code,
      url: `https://www.instagram.com/reel/${code}/`,
      embedUrl: `https://www.instagram.com/reel/${code}/embed/`,
    };
  }

  if (YT_HOSTS.has(host)) {
    let code: string | null = null;
    if (host === "youtu.be") {
      const m = parsed.pathname.match(/^\/([A-Za-z0-9_-]{11})(?:\/|$)/);
      code = m?.[1] ?? null;
    } else {
      const pathMatch = parsed.pathname.match(/^\/(?:shorts|embed)\/([A-Za-z0-9_-]{11})(?:\/|$)/i);
      if (pathMatch?.[1]) {
        code = pathMatch[1];
      } else if (parsed.pathname === "/watch") {
        const v = parsed.searchParams.get("v");
        if (v && YT_ID_RE.test(v)) code = v;
      }
    }
    if (!code || !YT_ID_RE.test(code)) return null;
    return {
      platform: "youtube",
      code,
      url: `https://www.youtube.com/shorts/${code}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${code}?rel=0&playsinline=1&modestbranding=1`,
    };
  }

  return null;
}

export function isAllowedEmbedUrl(raw: string): boolean {
  if (typeof raw !== "string") return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    if (u.hostname === "www.instagram.com") {
      return /^\/reel\/[A-Za-z0-9_-]{5,32}\/embed\/$/.test(u.pathname);
    }
    if (u.hostname === "www.youtube-nocookie.com") {
      return /^\/embed\/[A-Za-z0-9_-]{11}$/.test(u.pathname);
    }
    return false;
  } catch {
    return false;
  }
}

export function parseBulkCuratedReelUrls(
  rawText: string,
  options: {
    existing?: CuratedReelItem[];
    caption?: string;
    addedBy?: string;
  } = {}
): {
  added: CuratedReelItem[];
  rejected: string[];
  duplicates: number;
} {
  const tokens = (rawText || "")
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seenKeys = new Set<string>(
    (options.existing || []).map((item) => `${item.platform}:${item.code}`)
  );

  const added: CuratedReelItem[] = [];
  const rejected: string[] = [];
  let duplicates = 0;
  const nowIso = new Date().toISOString();
  const cleanCaption = tokens.length === 1 && options.caption ? options.caption.trim().slice(0, 200) : "";

  for (const token of tokens) {
    const parsed = parseCuratedReelUrl(token);
    if (!parsed) {
      rejected.push(token);
      continue;
    }
    const key = `${parsed.platform}:${parsed.code}`;
    if (seenKeys.has(key)) {
      duplicates += 1;
      continue;
    }
    seenKeys.add(key);
    added.push({
      id: `${parsed.platform}-${parsed.code}`,
      ...parsed,
      caption: cleanCaption,
      addedAt: nowIso,
      addedBy: options.addedBy,
    });
  }

  return { added, rejected, duplicates };
}

export function reorderCuratedReels(
  items: CuratedReelItem[],
  index: number,
  direction: "up" | "down"
): CuratedReelItem[] {
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || index >= items.length || targetIndex < 0 || targetIndex >= items.length) {
    return items;
  }
  const next = [...items];
  const temp = next[index];
  next[index] = next[targetIndex];
  next[targetIndex] = temp;
  return next;
}

export function sanitizeCuratedReelList(rawItems: unknown): CuratedReelItem[] {
  if (!Array.isArray(rawItems)) return [];
  const seen = new Set<string>();
  const valid: CuratedReelItem[] = [];

  for (const entry of rawItems) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const rawUrl = typeof rec.url === "string" ? rec.url : "";
    const parsed = parseCuratedReelUrl(rawUrl);
    if (!parsed) continue;
    const key = `${parsed.platform}:${parsed.code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push({
      id: `${parsed.platform}-${parsed.code}`,
      ...parsed,
      caption: typeof rec.caption === "string" ? rec.caption.slice(0, 200) : "",
      addedAt: typeof rec.addedAt === "string" && rec.addedAt.trim() ? rec.addedAt : new Date().toISOString(),
      addedBy: typeof rec.addedBy === "string" ? rec.addedBy.slice(0, 64) : undefined,
    });
  }
  return valid;
}
