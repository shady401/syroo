import test from "node:test";
import assert from "node:assert/strict";
import {
  formatMessageNotificationBody,
  shouldNotifyForMessage,
} from "./notifications.ts";

test("shouldNotifyForMessage notifies only for others' non-deleted messages when tab is unfocused", () => {
  assert.equal(shouldNotifyForMessage({ isSelf: false, isDeleted: false, isTabFocused: false }), true);
  assert.equal(shouldNotifyForMessage({ isSelf: true, isDeleted: false, isTabFocused: false }), false);
  assert.equal(shouldNotifyForMessage({ isSelf: false, isDeleted: true, isTabFocused: false }), false);
  assert.equal(shouldNotifyForMessage({ isSelf: false, isDeleted: false, isTabFocused: true }), false);
});

test("formatMessageNotificationBody formats text, media, and long previews cleanly", () => {
  assert.equal(formatMessageNotificationBody("Hello there"), "Hello there");
  assert.equal(formatMessageNotificationBody("", { fileType: "image/png" }), "Sent a photo");
  assert.equal(formatMessageNotificationBody("", { fileType: "video/mp4" }), "Sent a video");
  assert.equal(formatMessageNotificationBody("", { fileType: "audio/webm" }), "Sent a voice message");
  assert.equal(formatMessageNotificationBody("", { hasAttachment: true }), "Sent an attachment");
  assert.equal(formatMessageNotificationBody(""), "Sent a new message");

  const longMsg = "a".repeat(200);
  const formatted = formatMessageNotificationBody(longMsg);
  assert.equal(formatted.length, 140);
  assert.ok(formatted.endsWith("..."));
});
