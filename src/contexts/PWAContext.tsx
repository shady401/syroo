import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  detectPwaPlatform,
  getPwaInstallState,
  type PwaInstallState,
  type PwaPlatform,
} from "@/lib/pwaLogic";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PWAContextValue {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  platform: PwaPlatform;
  installState: PwaInstallState;
  isOnline: boolean;
  install: () => Promise<"accepted" | "dismissed" | "unavailable">;
}

const PWAContext = createContext<PWAContextValue | null>(null);

function checkIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export const PWAProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkIsStandalone());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  const platform = useMemo<PwaPlatform>(() => {
    if (typeof navigator === "undefined") return "desktop";
    return detectPwaPlatform(navigator.userAgent, navigator.maxTouchPoints || 0);
  }, []);

  useEffect(() => {
    setIsInstalled(checkIsStandalone());

    const mq = window.matchMedia("(display-mode: standalone)");
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    mq.addEventListener?.("change", handleDisplayModeChange);
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      mq.removeEventListener?.("change", handleDisplayModeChange);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const install = useCallback(async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    if (!deferredPrompt) return "unavailable";
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return "accepted";
      }
      return "dismissed";
    } catch {
      return "unavailable";
    }
  }, [deferredPrompt]);

  const installState = useMemo(
    () =>
      getPwaInstallState({
        isStandalone: isInstalled,
        hasDeferredPrompt: Boolean(deferredPrompt),
        platform,
      }),
    [isInstalled, deferredPrompt, platform]
  );

  const value = useMemo<PWAContextValue>(
    () => ({
      isInstallable: Boolean(deferredPrompt),
      isInstalled,
      isIOS: platform === "ios",
      platform,
      installState,
      isOnline,
      install,
    }),
    [deferredPrompt, isInstalled, platform, installState, isOnline, install]
  );

  return <PWAContext.Provider value={value}>{children}</PWAContext.Provider>;
};

export function usePWAInstall(): PWAContextValue {
  const ctx = useContext(PWAContext);
  if (!ctx) {
    return {
      isInstallable: false,
      isInstalled: false,
      isIOS: false,
      platform: "desktop",
      installState: "manual-guide",
      isOnline: true,
      install: async () => "unavailable",
    };
  }
  return ctx;
}

export function useOnlineStatus(): boolean {
  return usePWAInstall().isOnline;
}
