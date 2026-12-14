// Vercel serverless function — GET /api/giphy?type=gif|sticker&q=...&limit=25&offset=0
// Proxies GIPHY API requests server-side so:
// 1. Both GIPHY_API_KEY and VITE_GIPHY_API_KEY work at runtime without rebuilding
// 2. Browser ad-blockers, strict referrer policies, and CORS issues are bypassed
// 3. Invalid keys or rate limits surface clear diagnostic messages

export const config = { runtime: "nodejs" };

function cleanKey(raw: string | undefined): string {
  return (raw || "").trim().replace(/^['"]+|['"]+$/g, "").trim();
}

function pickUrl(variant: Record<string, unknown> | undefined): string {
  if (!variant || typeof variant !== "object") return "";
  if (typeof variant.url === "string" && variant.url.trim()) return variant.url.trim();
  if (typeof variant.webp === "string" && variant.webp.trim()) return variant.webp.trim();
  return "";
}

export default async function handler(req: any, res: any) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

  if (req.method === "OPTIONS") {
    return res.status(200).json({});
  }

  if (req.method && req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = cleanKey(process.env.GIPHY_API_KEY || process.env.VITE_GIPHY_API_KEY);
  if (!apiKey) {
    return res.status(503).json({
      error: "GIPHY API key is not configured on the server.",
      code: "MISSING_KEY",
    });
  }

  const parsedUrl = new URL(req.url ?? "/api/giphy", "http://localhost");
  const getParam = (k: string): string => {
    if (typeof req.query?.[k] === "string") return req.query[k];
    return parsedUrl.searchParams.get(k) ?? "";
  };

  const rawType = getParam("type").toLowerCase();
  const type = rawType === "sticker" ? "stickers" : "gifs";
  const q = getParam("q").trim().slice(0, 100);
  const limitNum = Number.parseInt(getParam("limit") || "25", 10);
  const offsetNum = Number.parseInt(getParam("offset") || "0", 10);
  const limit = Number.isFinite(limitNum) ? Math.min(50, Math.max(1, limitNum)) : 25;
  const offset = Number.isFinite(offsetNum) ? Math.max(0, offsetNum) : 0;

  const qs = new URLSearchParams({
    api_key: apiKey,
    limit: String(limit),
    offset: String(offset),
    rating: "pg-13",
  });
  if (q) qs.set("q", q);

  const upstream = `https://api.giphy.com/v1/${type}/${q ? "search" : "trending"}?${qs.toString()}`;

  try {
    const response = await fetch(upstream, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });

    const json = await response.json().catch(() => ({}));
    const metaStatus = typeof json?.meta?.status === "number" ? json.meta.status : response.status;

    if (!response.ok || metaStatus >= 400) {
      const status = metaStatus >= 400 && metaStatus < 600 ? metaStatus : 502;
      const msg =
        status === 401 || status === 403
          ? "Invalid or unauthorized GIPHY API key."
          : status === 429
            ? "GIPHY rate limit reached. Try again in a moment."
            : json?.meta?.msg || `GIPHY returned HTTP ${status}.`;
      return res.status(status).json({ error: msg, items: [], totalCount: 0 });
    }

    const rawList = Array.isArray(json?.data) ? json.data : [];
    const items = rawList
      .map((item: Record<string, unknown>) => {
        const images = (item.images && typeof item.images === "object"
          ? item.images
          : {}) as Record<string, Record<string, unknown> | undefined>;
        const url =
          pickUrl(images.fixed_height) ||
          pickUrl(images.downsized_medium) ||
          pickUrl(images.downsized) ||
          pickUrl(images.fixed_width) ||
          pickUrl(images.original);
        if (!url) return null;
        const preview =
          pickUrl(images.fixed_height_small) ||
          pickUrl(images.fixed_width_small) ||
          pickUrl(images.preview_gif) ||
          pickUrl(images.fixed_height_still) ||
          url;
        return {
          id: typeof item.id === "string" && item.id ? item.id : url,
          url,
          preview,
          title: typeof item.title === "string" ? item.title : "",
        };
      })
      .filter(Boolean);

    const totalCount =
      typeof json?.pagination?.total_count === "number" ? json.pagination.total_count : items.length;

    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json({ items, totalCount });
  } catch (err: any) {
    return res.status(502).json({
      error: err?.name === "TimeoutError" ? "GIPHY request timed out." : "Could not reach GIPHY servers.",
      items: [],
      totalCount: 0,
    });
  }
}
