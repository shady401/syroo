// Client config loader for single-account Behold.so Instagram Reels feed.
// Zero secret keys needed — Behold.so JSON feeds are read-only public URLs restricted to feeds.behold.so.

import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import {
  DEFAULT_BEHOLD_FEED_URL,
  asRecord,
  isValidBeholdFeedUrl,
  normalizeBeholdFeed,
  parseBeholdFeedInput,
  sanitizeHttpsUrl,
  type InstagramFeedConfig,
  type InstagramReelItem,
  type NormalizedInstagramFeed,
} from "./instagramFeedHelpers";

export {
  DEFAULT_BEHOLD_FEED_URL,
  isValidBeholdFeedUrl,
  normalizeBeholdFeed,
  parseBeholdFeedInput,
  sanitizeHttpsUrl,
  type InstagramFeedConfig,
  type InstagramReelItem,
  type NormalizedInstagramFeed,
};

const LOCAL_CONFIG_KEY = "syroo_instagram_feed_config_v1";

export function loadLocalInstagramFeedConfig(): InstagramFeedConfig | null {
  try {
    const raw = localStorage.getItem(LOCAL_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<InstagramFeedConfig>;
    if (!parsed) return null;
    if (parsed.disabled) {
      return {
        feedUrl: "",
        showOnlyInstagram: parsed.showOnlyInstagram !== false,
        disabled: true,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : undefined,
      };
    }
    if (typeof parsed.feedUrl !== "string") return null;
    if (!isValidBeholdFeedUrl(parsed.feedUrl)) return null;
    return {
      feedUrl: parsed.feedUrl.trim(),
      showOnlyInstagram: parsed.showOnlyInstagram !== false,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function saveLocalInstagramFeedConfig(config: InstagramFeedConfig | null): void {
  try {
    if (!config) {
      localStorage.setItem(
        LOCAL_CONFIG_KEY,
        JSON.stringify({
          feedUrl: "",
          showOnlyInstagram: true,
          disabled: true,
          updatedAt: new Date().toISOString(),
        })
      );
    } else {
      localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify({ ...config, disabled: false }));
    }
  } catch {
    // ignore storage errors
  }
}

export async function loadInstagramFeedConfig(): Promise<InstagramFeedConfig | null> {
  if (!isSupabaseConfigured) {
    const local = loadLocalInstagramFeedConfig();
    if (local) return local.disabled ? null : local;
    return { feedUrl: DEFAULT_BEHOLD_FEED_URL, showOnlyInstagram: true };
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from("app_settings")
      .select("value, updated_at")
      .eq("key", "instagram_reels_feed")
      .maybeSingle();

    if (error || !data?.value) {
      const local = loadLocalInstagramFeedConfig();
      if (local) return local.disabled ? null : local;
      return { feedUrl: DEFAULT_BEHOLD_FEED_URL, showOnlyInstagram: true };
    }
    const val = asRecord(data.value);
    if (val?.disabled === true) return null;
    const feedUrl = typeof val?.feedUrl === "string" ? val.feedUrl.trim() : "";
    if (!isValidBeholdFeedUrl(feedUrl)) {
      return { feedUrl: DEFAULT_BEHOLD_FEED_URL, showOnlyInstagram: true };
    }
    return {
      feedUrl,
      showOnlyInstagram: val?.showOnlyInstagram !== false,
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : undefined,
    };
  } catch {
    const local = loadLocalInstagramFeedConfig();
    if (local) return local.disabled ? null : local;
    return { feedUrl: DEFAULT_BEHOLD_FEED_URL, showOnlyInstagram: true };
  }
}

export async function saveInstagramFeedConfig(
  config: InstagramFeedConfig | null,
  updatedByUserId: string
): Promise<{ ok: boolean; error?: string }> {
  const canonicalUrl = config ? parseBeholdFeedInput(config.feedUrl) : null;
  if (config && !canonicalUrl) {
    return {
      ok: false,
      error: "Paste a valid Behold.so feed URL, feed ID, or <behold-widget> embed snippet.",
    };
  }

  const normalized = config && canonicalUrl
    ? {
        feedUrl: canonicalUrl,
        showOnlyInstagram: config.showOnlyInstagram,
        updatedAt: new Date().toISOString(),
      }
    : null;

  if (!isSupabaseConfigured) {
    saveLocalInstagramFeedConfig(normalized);
    return { ok: true };
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = supabase as any;
    if (!normalized) {
      // Persist an explicit disabled flag so the built-in default stays disconnected
      const { error } = await db.from("app_settings").upsert(
        {
          key: "instagram_reels_feed",
          value: { feedUrl: "", showOnlyInstagram: true, disabled: true },
          updated_by: updatedByUserId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" }
      );
      if (error) return { ok: false, error: error.message };
      saveLocalInstagramFeedConfig(null);
      return { ok: true };
    }

    const { error } = await db.from("app_settings").upsert(
      {
        key: "instagram_reels_feed",
        value: {
          feedUrl: normalized.feedUrl,
          showOnlyInstagram: normalized.showOnlyInstagram,
          disabled: false,
        },
        updated_by: updatedByUserId,
        updated_at: normalized.updatedAt,
      },
      { onConflict: "key" }
    );
    if (error) return { ok: false, error: error.message };
    saveLocalInstagramFeedConfig(normalized);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not save feed settings.",
    };
  }
}

export async function fetchInstagramReels(options: { previewUrl?: string } = {}): Promise<NormalizedInstagramFeed> {
  const { previewUrl } = options;
  const parsedPreview = previewUrl ? parseBeholdFeedInput(previewUrl) : null;

  if (previewUrl && !parsedPreview) {
    return {
      configured: false,
      username: null,
      reels: [],
      showOnlyInstagram: true,
      source: "none",
      error: "Paste a valid Behold.so feed URL, feed ID, or <behold-widget> embed snippet.",
    };
  }

  // Respect local explicit disconnect in preview mode
  if (!parsedPreview && !isSupabaseConfigured) {
    const local = loadLocalInstagramFeedConfig();
    if (local?.disabled) {
      return {
        configured: false,
        username: null,
        reels: [],
        showOnlyInstagram: true,
        source: "none",
      };
    }
  }

  // Try server proxy route first (reads INSTAGRAM_FEED_URL env var, app_settings, or default feed)
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (isSupabaseConfigured) {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    const query = parsedPreview ? `?previewUrl=${encodeURIComponent(parsedPreview)}` : "";
    const res = await fetch(`/api/instagram-reels${query}`, {
      headers,
      signal: AbortSignal.timeout(9000),
    });

    if (res.ok) {
      const data = (await res.json()) as NormalizedInstagramFeed;
      if (data && data.configured) return data;
    }
  } catch {
    // Fall through to direct Behold.so fetch below
  }

  // Fallback for local preview / static hosts
  const savedCfg = await loadInstagramFeedConfig();
  const targetUrl = parsedPreview || savedCfg?.feedUrl;
  if (!targetUrl || !isValidBeholdFeedUrl(targetUrl)) {
    return {
      configured: false,
      username: null,
      reels: [],
      showOnlyInstagram: savedCfg?.showOnlyInstagram ?? true,
      source: "none",
    };
  }

  try {
    const res = await fetch(targetUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      return {
        configured: true,
        username: null,
        reels: [],
        showOnlyInstagram: savedCfg?.showOnlyInstagram ?? true,
        source: targetUrl === DEFAULT_BEHOLD_FEED_URL ? "default" : "local",
        error: `Behold.so returned HTTP ${res.status}.`,
      };
    }
    const json = await res.json();
    return normalizeBeholdFeed(json, {
      showOnlyInstagram: savedCfg?.showOnlyInstagram ?? true,
      source: targetUrl === DEFAULT_BEHOLD_FEED_URL ? "default" : "local",
    });
  } catch {
    return {
      configured: true,
      username: null,
      reels: [],
      showOnlyInstagram: savedCfg?.showOnlyInstagram ?? true,
      source: targetUrl === DEFAULT_BEHOLD_FEED_URL ? "default" : "local",
      error: "Could not reach Behold.so feed right now.",
    };
  }
}
