import test from "node:test";
import assert from "node:assert/strict";
import {
  canUserInteractByPrivacy,
  createDefaultPreferences,
  sanitizePreferences,
} from "./userPreferences";

test("createDefaultPreferences keeps AI strictly opt-in and obsidian default", () => {
  const defaults = createDefaultPreferences();
  assert.equal(defaults.ai.enabled, false);
  assert.equal(defaults.ai.smartReplies, false);
  assert.equal(defaults.appearance.theme, "obsidian");
  assert.equal(defaults.privacy.profileVisibility, "public");
});

test("sanitizePreferences strips invalid theme values and unsafe music URLs", () => {
  const cleaned = sanitizePreferences({
    appearance: {
      theme: "neon-invalid",
      accent: "sky",
      bubbleStyle: "sharp",
      perChatThemes: { "dm:1": "midnight", bad: "fake-theme" },
    },
    privacy: { whoCanMessage: "followers", showOnlineStatus: false },
    ai: { enabled: true, defaultTargetLanguage: "Japanese" },
    profileMusicUrl: "javascript:alert(1)",
    profileStatusText: "  Shipping Syroo  ",
  });

  assert.equal(cleaned.appearance.theme, "obsidian");
  assert.equal(cleaned.appearance.accent, "sky");
  assert.equal(cleaned.appearance.bubbleStyle, "sharp");
  assert.deepEqual(cleaned.appearance.perChatThemes, { "dm:1": "midnight" });
  assert.equal(cleaned.privacy.whoCanMessage, "followers");
  assert.equal(cleaned.privacy.showOnlineStatus, false);
  assert.equal(cleaned.ai.enabled, true);
  assert.equal(cleaned.ai.defaultTargetLanguage, "Japanese");
  assert.equal(cleaned.profileMusicUrl, "");
  assert.equal(cleaned.profileStatusText, "Shipping Syroo");
});

test("canUserInteractByPrivacy enforces everyone/followers/nobody scopes", () => {
  assert.equal(canUserInteractByPrivacy("everyone", false), true);
  assert.equal(canUserInteractByPrivacy("followers", false), false);
  assert.equal(canUserInteractByPrivacy("followers", true), true);
  assert.equal(canUserInteractByPrivacy("nobody", true), false);
});
