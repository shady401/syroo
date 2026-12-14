export interface GiphyItem {
  id: string;
  url: string;
  preview: string;
  title: string;
}

export interface GiphyPageResult {
  items: GiphyItem[];
  totalCount: number;
  error?: string;
}

/**
 * Strips whitespace and accidental surrounding single/double quotes from API keys
 * pasted into .env or hosting dashboards.
 */
export function cleanGiphyApiKey(raw: string | undefined | null): string {
  if (!raw) return "";
  return raw.trim().replace(/^['"]+|['"]+$/g, "").trim();
}

export function buildGiphyUpstreamUrl(params: {
  apiKey: string;
  type: "gif" | "sticker";
  query?: string;
  limit?: number;
  offset?: number;
  rating?: string;
}): string {
  const key = cleanGiphyApiKey(params.apiKey);
  const type = params.type === "sticker" ? "stickers" : "gifs";
  const query = (params.query || "").trim();
  const limit = Math.min(50, Math.max(1, Math.floor(params.limit ?? 25)));
  const offset = Math.max(0, Math.floor(params.offset ?? 0));
  const rating = encodeURIComponent((params.rating || "pg-13").trim() || "pg-13");

  const searchParams = new URLSearchParams({
    api_key: key,
    limit: String(limit),
    offset: String(offset),
    rating,
  });

  if (query) {
    searchParams.set("q", query);
    return `https://api.giphy.com/v1/${type}/search?${searchParams.toString()}`;
  }

  return `https://api.giphy.com/v1/${type}/trending?${searchParams.toString()}`;
}

function pickImageUrl(variant: Record<string, unknown> | undefined): string {
  if (!variant || typeof variant !== "object") return "";
  const url = typeof variant.url === "string" ? variant.url.trim() : "";
  if (url) return url;
  const webp = typeof variant.webp === "string" ? variant.webp.trim() : "";
  if (webp) return webp;
  return "";
}

/**
 * Parses a raw GIPHY API JSON payload with resilient image-rendition fallbacks
 * so GIFs and stickers with WebP-only or missing fixed_height variants still load.
 */
export function parseGiphyPayload(json: unknown): GiphyPageResult {
  const payload = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const meta = (payload.meta && typeof payload.meta === "object" ? payload.meta : {}) as Record<string, unknown>;
  const metaStatus = typeof meta.status === "number" ? meta.status : 200;
  const metaMsg = typeof meta.msg === "string" ? meta.msg : "";

  if (metaStatus >= 400) {
    if (metaStatus === 401 || metaStatus === 403) {
      return { items: [], totalCount: 0, error: "Invalid or unauthorized GIPHY API key." };
    }
    if (metaStatus === 429) {
      return { items: [], totalCount: 0, error: "GIPHY rate limit reached. Try again in a moment." };
    }
    return {
      items: [],
      totalCount: 0,
      error: metaMsg || `GIPHY returned error ${metaStatus}.`,
    };
  }

  const rawList = Array.isArray(payload.data) ? payload.data : [];
  const items: GiphyItem[] = [];

  for (const rawItem of rawList) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const item = rawItem as Record<string, unknown>;
    const images = (item.images && typeof item.images === "object"
      ? item.images
      : {}) as Record<string, Record<string, unknown> | undefined>;

    const fullUrl =
      pickImageUrl(images.fixed_height) ||
      pickImageUrl(images.downsized_medium) ||
      pickImageUrl(images.downsized) ||
      pickImageUrl(images.fixed_width) ||
      pickImageUrl(images.original);

    if (!fullUrl) continue;

    const previewUrl =
      pickImageUrl(images.fixed_height_small) ||
      pickImageUrl(images.fixed_width_small) ||
      pickImageUrl(images.preview_gif) ||
      pickImageUrl(images.fixed_height_still) ||
      fullUrl;

    items.push({
      id: typeof item.id === "string" && item.id ? item.id : fullUrl,
      url: fullUrl,
      preview: previewUrl,
      title: typeof item.title === "string" ? item.title : "",
    });
  }

  const pagination = (payload.pagination && typeof payload.pagination === "object"
    ? payload.pagination
    : {}) as Record<string, unknown>;
  const totalCount = typeof pagination.total_count === "number" ? pagination.total_count : items.length;

  return { items, totalCount };
}
