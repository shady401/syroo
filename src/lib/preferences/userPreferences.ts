export type ChatThemeId = "obsidian" | "midnight" | "graphite" | "daylight";
export type BubbleStyleId = "rounded" | "classic" | "sharp";
export type WallpaperId = "doodle" | "none" | "grid" | "aurora";
export type AccentId = "monochrome" | "sky" | "violet" | "emerald" | "amber";
export type FontChoiceId = "syne" | "system" | "mono";
export type VisibilityScope = "everyone" | "followers" | "nobody";
export type ProfileVisibility = "public" | "private";
export type NotificationSoundId = "chime" | "pop" | "silent";

export interface AppearancePreferences {
  theme: ChatThemeId;
  bubbleStyle: BubbleStyleId;
  wallpaper: WallpaperId;
  accent: AccentId;
  font: FontChoiceId;
  notificationSound: NotificationSoundId;
  perChatThemes: Record<string, ChatThemeId>;
}

export interface PrivacyPreferences {
  profileVisibility: ProfileVisibility;
  whoCanMessage: VisibilityScope;
  whoCanCall: VisibilityScope;
  lastSeenVisibility: VisibilityScope;
  showOnlineStatus: boolean;
  sendReadReceipts: boolean;
  loginAlerts: boolean;
}

export interface AiPreferences {
  /** Must be explicitly turned ON before any text is sent to /api/ai-assist. */
  enabled: boolean;
  smartReplies: boolean;
  translation: boolean;
  writingAssist: boolean;
  summaries: boolean;
  defaultTargetLanguage: string;
}

export interface SyrooUserPreferences {
  appearance: AppearancePreferences;
  privacy: PrivacyPreferences;
  ai: AiPreferences;
  profileStatusText: string;
  profileMusicTitle: string;
  profileMusicUrl: string;
  updatedAt: string;
}

export const ACCENT_HEX: Record<AccentId, { primary: string; fg: string; label: string }> = {
  monochrome: { primary: "#ffffff", fg: "#000000", label: "Monochrome" },
  sky: { primary: "#38bdf8", fg: "#04121d", label: "Sky" },
  violet: { primary: "#a78bfa", fg: "#0f0920", label: "Violet" },
  emerald: { primary: "#34d399", fg: "#031a12", label: "Emerald" },
  amber: { primary: "#fbbf24", fg: "#1c1202", label: "Amber" },
};

export const THEME_META: Record<
  ChatThemeId,
  { label: string; bg: string; surface: string; border: string; text: string; isLight: boolean }
> = {
  obsidian: {
    label: "Obsidian",
    bg: "#000000",
    surface: "#0a0a0a",
    border: "rgba(255,255,255,0.14)",
    text: "#ffffff",
    isLight: false,
  },
  midnight: {
    label: "Midnight",
    bg: "#050914",
    surface: "#0b1224",
    border: "rgba(148,163,184,0.2)",
    text: "#f8fafc",
    isLight: false,
  },
  graphite: {
    label: "Graphite",
    bg: "#121215",
    surface: "#1a1a1f",
    border: "rgba(255,255,255,0.14)",
    text: "#f4f4f5",
    isLight: false,
  },
  daylight: {
    label: "Daylight",
    bg: "#f5f5f7",
    surface: "#ffffff",
    border: "rgba(15,23,42,0.12)",
    text: "#0a0a0c",
    isLight: true,
  },
};

export const STORAGE_KEY = "syroo_user_preferences_v1";
export const PREFS_EVENT = "syroo-preferences-updated";

export function createDefaultPreferences(): SyrooUserPreferences {
  return {
    appearance: {
      theme: "obsidian",
      bubbleStyle: "rounded",
      wallpaper: "doodle",
      accent: "monochrome",
      font: "syne",
      notificationSound: "chime",
      perChatThemes: {},
    },
    privacy: {
      profileVisibility: "public",
      whoCanMessage: "everyone",
      whoCanCall: "everyone",
      lastSeenVisibility: "everyone",
      showOnlineStatus: true,
      sendReadReceipts: true,
      loginAlerts: true,
    },
    ai: {
      enabled: false, // Strictly opt-in by default
      smartReplies: false,
      translation: true,
      writingAssist: true,
      summaries: true,
      defaultTargetLanguage: "English",
    },
    profileStatusText: "",
    profileMusicTitle: "",
    profileMusicUrl: "",
    updatedAt: new Date(0).toISOString(),
  };
}

function isSafeHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function sanitizePreferences(raw: unknown): SyrooUserPreferences {
  const base = createDefaultPreferences();
  if (!raw || typeof raw !== "object") return base;
  const src = raw as Partial<SyrooUserPreferences>;

  if (src.appearance && typeof src.appearance === "object") {
    const a = src.appearance;
    if (a.theme && a.theme in THEME_META) base.appearance.theme = a.theme;
    if (a.bubbleStyle && ["rounded", "classic", "sharp"].includes(a.bubbleStyle)) {
      base.appearance.bubbleStyle = a.bubbleStyle;
    }
    if (a.wallpaper && ["doodle", "none", "grid", "aurora"].includes(a.wallpaper)) {
      base.appearance.wallpaper = a.wallpaper;
    }
    if (a.accent && a.accent in ACCENT_HEX) base.appearance.accent = a.accent;
    if (a.font && ["syne", "system", "mono"].includes(a.font)) base.appearance.font = a.font;
    if (a.notificationSound && ["chime", "pop", "silent"].includes(a.notificationSound)) {
      base.appearance.notificationSound = a.notificationSound;
    }
    if (a.perChatThemes && typeof a.perChatThemes === "object") {
      const cleaned: Record<string, ChatThemeId> = {};
      for (const [k, v] of Object.entries(a.perChatThemes)) {
        if (typeof k === "string" && k.length < 120 && typeof v === "string" && v in THEME_META) {
          cleaned[k] = v as ChatThemeId;
        }
      }
      base.appearance.perChatThemes = cleaned;
    }
  }

  if (src.privacy && typeof src.privacy === "object") {
    const p = src.privacy;
    if (p.profileVisibility === "public" || p.profileVisibility === "private") {
      base.privacy.profileVisibility = p.profileVisibility;
    }
    const scopes: VisibilityScope[] = ["everyone", "followers", "nobody"];
    if (p.whoCanMessage && scopes.includes(p.whoCanMessage)) {
      base.privacy.whoCanMessage = p.whoCanMessage;
    }
    if (p.whoCanCall && scopes.includes(p.whoCanCall)) {
      base.privacy.whoCanCall = p.whoCanCall;
    }
    if (p.lastSeenVisibility && scopes.includes(p.lastSeenVisibility)) {
      base.privacy.lastSeenVisibility = p.lastSeenVisibility;
    }
    if (typeof p.showOnlineStatus === "boolean") base.privacy.showOnlineStatus = p.showOnlineStatus;
    if (typeof p.sendReadReceipts === "boolean") base.privacy.sendReadReceipts = p.sendReadReceipts;
    if (typeof p.loginAlerts === "boolean") base.privacy.loginAlerts = p.loginAlerts;
  }

  if (src.ai && typeof src.ai === "object") {
    const ai = src.ai;
    if (typeof ai.enabled === "boolean") base.ai.enabled = ai.enabled;
    if (typeof ai.smartReplies === "boolean") base.ai.smartReplies = ai.smartReplies;
    if (typeof ai.translation === "boolean") base.ai.translation = ai.translation;
    if (typeof ai.writingAssist === "boolean") base.ai.writingAssist = ai.writingAssist;
    if (typeof ai.summaries === "boolean") base.ai.summaries = ai.summaries;
    if (typeof ai.defaultTargetLanguage === "string" && ai.defaultTargetLanguage.trim()) {
      base.ai.defaultTargetLanguage = ai.defaultTargetLanguage.trim().slice(0, 40);
    }
  }

  if (typeof src.profileStatusText === "string") {
    base.profileStatusText = src.profileStatusText.trim().slice(0, 80);
  }
  if (typeof src.profileMusicTitle === "string") {
    base.profileMusicTitle = src.profileMusicTitle.trim().slice(0, 80);
  }
  if (typeof src.profileMusicUrl === "string" && isSafeHttpsUrl(src.profileMusicUrl)) {
    base.profileMusicUrl = src.profileMusicUrl.trim().slice(0, 300);
  }
  if (typeof src.updatedAt === "string") {
    base.updatedAt = src.updatedAt;
  }

  return base;
}

export function loadUserPreferences(userId?: string | null): SyrooUserPreferences {
  if (typeof window === "undefined") return createDefaultPreferences();
  try {
    const key = userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY;
    const raw = window.localStorage.getItem(key);
    if (!raw) return createDefaultPreferences();
    return sanitizePreferences(JSON.parse(raw));
  } catch {
    return createDefaultPreferences();
  }
}

export function saveUserPreferences(
  prefs: SyrooUserPreferences,
  userId?: string | null
): SyrooUserPreferences {
  const sanitized = sanitizePreferences({ ...prefs, updatedAt: new Date().toISOString() });
  if (typeof window !== "undefined") {
    try {
      const key = userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY;
      window.localStorage.setItem(key, JSON.stringify(sanitized));
    } catch {
      // Storage quota fallback — still apply in memory.
    }
    applyAppearanceToDocument(sanitized.appearance);
    window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: sanitized }));
  }
  return sanitized;
}

export function applyAppearanceToDocument(appearance: AppearancePreferences): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const accent = ACCENT_HEX[appearance.accent] || ACCENT_HEX.monochrome;
  const theme = THEME_META[appearance.theme] || THEME_META.obsidian;

  root.dataset.syrooTheme = appearance.theme;
  root.dataset.syrooBubble = appearance.bubbleStyle;
  root.dataset.syrooWallpaper = appearance.wallpaper;
  root.dataset.syrooAccent = appearance.accent;
  root.dataset.syrooFont = appearance.font;

  root.style.setProperty("--syroo-accent", accent.primary);
  root.style.setProperty("--syroo-accent-fg", accent.fg);
  root.style.setProperty("--syroo-theme-bg", theme.bg);
  root.style.setProperty("--syroo-theme-surface", theme.surface);
  root.style.setProperty("--syroo-theme-border", theme.border);
  root.style.setProperty("--syroo-theme-text", theme.text);
}

export function canUserInteractByPrivacy(
  scope: VisibilityScope,
  isFollower: boolean
): boolean {
  if (scope === "everyone") return true;
  if (scope === "followers") return isFollower;
  return false;
}
