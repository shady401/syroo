import test from "node:test";
import assert from "node:assert/strict";
import {
  detectPwaPlatform,
  getPwaInstallState,
  getPlatformInstallSteps,
} from "./pwaLogic.ts";

test("detectPwaPlatform identifies iOS, iPadOS, Android, and Desktop user agents", () => {
  assert.equal(
    detectPwaPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15"),
    "ios"
  );
  assert.equal(
    detectPwaPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", 5),
    "ios"
  );
  assert.equal(
    detectPwaPlatform("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0"),
    "android"
  );
  assert.equal(
    detectPwaPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0", 0),
    "desktop"
  );
});

test("getPwaInstallState prioritizes installed, then native prompt, then platform guides", () => {
  assert.equal(
    getPwaInstallState({ isStandalone: true, hasDeferredPrompt: true, platform: "android" }),
    "installed"
  );
  assert.equal(
    getPwaInstallState({ isStandalone: false, hasDeferredPrompt: true, platform: "desktop" }),
    "native-prompt"
  );
  assert.equal(
    getPwaInstallState({ isStandalone: false, hasDeferredPrompt: false, platform: "ios" }),
    "ios-guide"
  );
  assert.equal(
    getPwaInstallState({ isStandalone: false, hasDeferredPrompt: false, platform: "android" }),
    "manual-guide"
  );
});

test("getPlatformInstallSteps returns 3 actionable steps for each platform", () => {
  for (const platform of ["ios", "android", "desktop"] as const) {
    const steps = getPlatformInstallSteps(platform);
    assert.equal(steps.length, 3);
    assert.ok(steps.every((s) => s.title.length > 0 && s.detail.length > 0));
  }
});
