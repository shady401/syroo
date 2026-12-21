// Persistence helpers for Mod-only curated Instagram Reels & YouTube Shorts.
// Stores under public.app_settings (key = 'curated_reels_feed') with localStorage preview fallback.

import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import {
  isAllowedEmbedUrl,
  parseBulkCuratedReelUrls,
  parseCuratedReelUrl,
  reorderCuratedReels,
  sanitizeCuratedReelList,
  type CuratedReelItem,
  type CuratedReelPlatform,
  type CuratedReelsConfig,
} from "./curatedReelsHelpers";

export {
  isAllowedEmbedUrl,
  parseBulkCuratedReelUrls,
  parseCuratedReelUrl,
  reorderCuratedReels,
  sanitizeCuratedReelList,
  type CuratedReelItem,
  type CuratedReelPlatform,
  type CuratedReelsConfig,
};

const SETTINGS_KEY = "curated_reels_feed";
const LOCAL_KEY = "syroo_curated_reels_v1";

function loadLocalCuratedReels(): CuratedReelsConfig {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return { items: [], showOnlyCurated: true };
    const parsed = JSON.parse(raw) as Partial<CuratedReelsConfig>;
    return {
      items: sanitizeCuratedReelList(parsed?.items),
      showOnlyCurated: parsed?.showOnlyCurated !== false,
      updatedAt: typeof parsed?.updatedAt === "string" ? parsed.updatedAt : undefined,
    };
  } catch {
    return { items: [], showOnlyCurated: true };
  }
}

function saveLocalCuratedReels(config: CuratedReelsConfig): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export async function loadCuratedReelsConfig(): Promise<CuratedReelsConfig> {
  if (!isSupabaseConfigured) {
    return loadLocalCuratedReels();
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from("app_settings")
      .select("value, updated_at")
      .eq("key", SETTINGS_KEY)
      .maybeSingle();

    if (error || !data?.value) {
      return loadLocalCuratedReels();
    }

    const val = data.value as Record<string, unknown>;
    return {
      items: sanitizeCuratedReelList(val.items),
      showOnlyCurated: val.showOnlyCurated !== false,
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : undefined,
    };
  } catch {
    return loadLocalCuratedReels();
  }
}

export async function saveCuratedReelsConfig(
  config: CuratedReelsConfig,
  updatedByUserId: string
): Promise<{ ok: boolean; error?: string }> {
  const sanitized: CuratedReelsConfig = {
    items: sanitizeCuratedReelList(config.items),
    showOnlyCurated: config.showOnlyCurated,
    updatedAt: new Date().toISOString(),
  };

  if (!isSupabaseConfigured) {
    saveLocalCuratedReels(sanitized);
    return { ok: true };
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = supabase as any;
    const { error } = await db.from("app_settings").upsert(
      {
        key: SETTINGS_KEY,
        value: {
          items: sanitized.items,
          showOnlyCurated: sanitized.showOnlyCurated,
        },
        updated_by: updatedByUserId,
        updated_at: sanitized.updatedAt,
      },
      { onConflict: "key" }
    );
    if (error) {
      return { ok: false, error: error.message };
    }
    saveLocalCuratedReels(sanitized);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not save curated reels.",
    };
  }
}
