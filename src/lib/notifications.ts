export type NotificationPermissionState = NotificationPermission | "unsupported";

const ENABLED_STORAGE_KEY = "syroo_notifications_enabled_v1";
const BANNER_DISMISSED_KEY = "syroo_notif_banner_dismissed_v1";

export interface AppNotificationOptions {
  title: string;
  body: string;
  tag?: string;
  icon?: string;
  requireInteraction?: boolean;
  onClick?: () => void;
}

export interface MessageNotificationInput {
  isSelf: boolean;
  isDeleted: boolean;
  isTabFocused: boolean;
}

export function isNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) return "unsupported";
  return Notification.permission;
}

export function getNotificationsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(ENABLED_STORAGE_KEY);
    if (raw === null) return true;
    return raw === "true";
  } catch {
    return true;
  }
}

export function setNotificationsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ENABLED_STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    // ignore storage errors
  }
}

export function isNotificationBannerDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(BANNER_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissNotificationBanner(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(BANNER_DISMISSED_KEY, "1");
  } catch {
    // ignore
  }
}

export function areNotificationsActive(): boolean {
  return (
    isNotificationSupported() &&
    Notification.permission === "granted" &&
    getNotificationsEnabled()
  );
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return "unsupported";
  try {
    const result = await Notification.requestPermission();
    if (result === "granted") {
      setNotificationsEnabled(true);
    }
    return result;
  } catch {
    return getNotificationPermission();
  }
}

export function shouldNotifyForMessage(input: MessageNotificationInput): boolean {
  if (input.isSelf || input.isDeleted) return false;
  return !input.isTabFocused;
}

export function formatMessageNotificationBody(
  content: string | null | undefined,
  opts?: { fileType?: string | null; hasAttachment?: boolean }
): string {
  const trimmed = (content ?? "").trim();
  if (trimmed.length > 0 && !trimmed.startsWith("http")) {
    return trimmed.length > 140 ? `${trimmed.slice(0, 137)}...` : trimmed;
  }

  const kind = (opts?.fileType || "").toLowerCase();
  if (kind.startsWith("image")) return "Sent a photo";
  if (kind.startsWith("video")) return "Sent a video";
  if (kind.startsWith("audio")) return "Sent a voice message";
  if (opts?.hasAttachment || kind) return "Sent an attachment";
  if (trimmed.length > 0) return trimmed.length > 140 ? `${trimmed.slice(0, 137)}...` : trimmed;
  return "Sent a new message";
}

export async function closeNotificationsByTag(tag: string): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || typeof reg.getNotifications !== "function") return;
    const items = await reg.getNotifications({ tag });
    items.forEach((n) => n.close());
  } catch {
    // ignore
  }
}

export function showAppNotification(
  options: AppNotificationOptions,
  force = false
): Notification | null {
  if (!isNotificationSupported()) return null;
  if (Notification.permission !== "granted") return null;
  if (!force && !getNotificationsEnabled()) return null;

  const icon = options.icon || "/pwa-192x192.png";
  const payload: NotificationOptions = {
    body: options.body,
    icon,
    badge: icon,
    tag: options.tag,
    requireInteraction: options.requireInteraction,
  };

  // Prefer Service Worker showNotification so alerts work on Android Chrome / installed PWAs
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg && typeof reg.showNotification === "function") {
          return reg.showNotification(options.title, payload);
        }
        const notif = new Notification(options.title, payload);
        notif.onclick = () => {
          window.focus();
          options.onClick?.();
          notif.close();
        };
        return undefined;
      })
      .catch(() => {
        try {
          const notif = new Notification(options.title, payload);
          notif.onclick = () => {
            window.focus();
            options.onClick?.();
            notif.close();
          };
        } catch {
          // ignore on browsers disallowing constructor notifications
        }
      });
    return null;
  }

  try {
    const notif = new Notification(options.title, payload);
    notif.onclick = () => {
      window.focus();
      options.onClick?.();
      notif.close();
    };
    return notif;
  } catch {
    return null;
  }
}
