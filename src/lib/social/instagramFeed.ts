// Pure helpers + client config loader for single-account Behold.so Instagram Reels feed.
// Zero secret keys needed — Behold.so JSON feeds are read-only public URLs restricted to feeds.behold.so.

import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import {
  asRecord,
  isValidBeholdFeedUrl,
  normalizeBeholdFeed,
  sanitizeHttpsUrl,
  type InstagramFeedConfig,
  type InstagramReelItem,
  type NormalizedInstagramFeed,
} from "./instagramFeedHelpers";

export {
  isValidBeholdFeedUrl,
  normalizeBeholdFeed,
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
    if (!parsed || typeof parsed.feedUrl !== "string") return null;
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
    if (!config) localStorage.removeItem(LOCAL_CONFIG_KEY);
    else localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export async function loadInstagramFeedConfig(): Promise<InstagramFeedConfig | null> {
  if (!isSupabaseConfigured) {
    return loadLocalInstagramFeedConfig();
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from("app_settings")
      .select("value, updated_at")
      .eq("key", "instagram_reels_feed")
      .maybeSingle();

    if (error || !data?.value) return loadLocalInstagramFeedConfig();
    const val = asRecord(data.value);
    const feedUrl = typeof val?.feedUrl === "string" ? val.feedUrl.trim() : "";
    if (!isValidBeholdFeedUrl(feedUrl)) return null;
    return {
      feedUrl,
      showOnlyInstagram: val?.showOnlyInstagram !== false,
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : undefined,
    };
  } catch {
    return loadLocalInstagramFeedConfig();
  }
}

export async function saveInstagramFeedConfig(
  config: InstagramFeedConfig | null,
  updatedByUserId: string
): Promise<{ ok: boolean; error?: string }> {
  if (config && !isValidBeholdFeedUrl(config.feedUrl)) {
    return {
      ok: false,
      error: "Enter a valid Behold.so feed URL starting with https://feeds.behold.so/",
    };
  }

  const normalized = config
    ? {
        feedUrl: config.feedUrl.trim(),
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
      const { error } = await db
        .from("app_settings")
        .delete()
        .eq("key", "instagram_reels_feed");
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

  // Preview test directly validates URL before calling proxy
  if (previewUrl && !isValidBeholdFeedUrl(previewUrl)) {
    return {
      configured: false,
      username: null,
      reels: [],
      showOnlyInstagram: true,
      source: "none",
      error: "Enter a valid Behold.so feed URL starting with https://feeds.behold.so/",
    };
  }

  // Try server proxy route first (reads INSTAGRAM_FEED_URL env var or app_settings)
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (isSupabaseConfigured) {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    const query = previewUrl ? `?previewUrl=${encodeURIComponent(previewUrl.trim())}` : "";
    const res = await fetch(`/api/instagram-reels${query}`, {
      headers,
      signal: AbortSignal.timeout(9000),
    });

    if (res.ok) {
      const data = (await res.json()) as NormalizedInstagramFeed;
      if (data && data.configured) return data;
    }
  } catch {
    // Fall through to local preview fallback below
  }

  // Fallback for local preview / static hosts when server route cannot reach Supabase
  const targetUrl = previewUrl?.trim() || (await loadInstagramFeedConfig())?.feedUrl;
  const savedCfg = await loadInstagramFeedConfig();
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
        source: "local",
        error: `Behold.so returned HTTP ${res.status}.`,
      };
    }
    const json = await res.json();
    return normalizeBeholdFeed(json, {
      showOnlyInstagram: savedCfg?.showOnlyInstagram ?? true,
      source: "local",
    });
  } catch {
    return {
      configured: true,
      username: null,
      reels: [],
      showOnlyInstagram: savedCfg?.showOnlyInstagram ?? true,
      source: "local",
      error: "Could not reach Behold.so feed right now.",
    };
  }
}
