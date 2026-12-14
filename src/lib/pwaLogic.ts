export type PwaPlatform = "ios" | "android" | "desktop";

export type PwaInstallState =
  | "installed"
  | "native-prompt"
  | "ios-guide"
  | "manual-guide";

export interface PwaInstallStep {
  title: string;
  detail: string;
}

export function detectPwaPlatform(userAgent: string, maxTouchPoints = 0): PwaPlatform {
  const ua = (userAgent || "").toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return "ios";
  }
  // iPadOS Safari reports Macintosh with touch points > 1
  if (ua.includes("macintosh") && maxTouchPoints > 1) {
    return "ios";
  }
  if (ua.includes("android")) {
    return "android";
  }
  return "desktop";
}

export function getPwaInstallState(params: {
  isStandalone: boolean;
  hasDeferredPrompt: boolean;
  platform: PwaPlatform;
}): PwaInstallState {
  if (params.isStandalone) return "installed";
  if (params.hasDeferredPrompt) return "native-prompt";
  if (params.platform === "ios") return "ios-guide";
  return "manual-guide";
}

export function getPlatformInstallSteps(platform: PwaPlatform): PwaInstallStep[] {
  if (platform === "ios") {
    return [
      {
        title: "Open in Safari",
        detail: "Make sure you are viewing Syroo in Safari on your iPhone or iPad.",
      },
      {
        title: "Tap the Share icon",
        detail: "Tap the Share button (square with upward arrow) in Safari's toolbar.",
      },
      {
        title: "Add to Home Screen",
        detail: "Scroll down, tap Add to Home Screen, then tap Add to launch Syroo like a native app.",
      },
    ];
  }

  if (platform === "android") {
    return [
      {
        title: "Open browser menu",
        detail: "Tap the three-dot menu in the top-right corner of Chrome or Edge.",
      },
      {
        title: "Tap Install app",
        detail: "Choose Install app or Add to Home screen from the browser menu.",
      },
      {
        title: "Confirm installation",
        detail: "Tap Install — Syroo will appear on your home screen and app drawer.",
      },
    ];
  }

  return [
    {
      title: "Use Chrome, Edge, or Brave",
      detail: "Open Syroo in a Chromium-based desktop browser (Chrome, Edge, or Brave).",
    },
    {
      title: "Click the Install icon",
      detail: "Click the Install App icon on the right side of the address bar, or open the browser menu and select Install Syroo.",
    },
    {
      title: "Launch standalone",
      detail: "Confirm Install to open Syroo in its own dedicated app window from your dock or Start menu.",
    },
  ];
}
