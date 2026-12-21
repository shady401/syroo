import test from "node:test";
import assert from "node:assert/strict";
import { isValidBeholdFeedUrl, normalizeBeholdFeed, parseBeholdFeedInput } from "./instagramFeedHelpers";
import { getProfileRoleLabel, isApprovedProfile, isModeratorProfile, isStaffProfile } from "../chatLogic";
import type { UserProfile } from "@/components/chat/types";

test("isValidBeholdFeedUrl allows only strict https://feeds.behold.so/<id> URLs", () => {
  assert.equal(isValidBeholdFeedUrl("https://feeds.behold.so/AbCdEf1234"), true);
  assert.equal(isValidBeholdFeedUrl("https://feeds.behold.so/my_feed-99"), true);
  assert.equal(isValidBeholdFeedUrl("http://feeds.behold.so/AbCdEf1234"), false);
  assert.equal(isValidBeholdFeedUrl("https://evil.com/AbCdEf1234"), false);
  assert.equal(isValidBeholdFeedUrl("https://feeds.behold.so/"), false);
  assert.equal(isValidBeholdFeedUrl("https://feeds.behold.so/foo/bar"), false);
  assert.equal(isValidBeholdFeedUrl("http://127.0.0.1/AbCd"), false);
  assert.equal(isValidBeholdFeedUrl("javascript:alert(1)"), false);
});

test("parseBeholdFeedInput extracts URL from full URL, widget snippet, or bare feed ID", () => {
  assert.equal(
    parseBeholdFeedInput("https://feeds.behold.so/CfFMYw1ttG3xCrjTm5oy"),
    "https://feeds.behold.so/CfFMYw1ttG3xCrjTm5oy"
  );
  assert.equal(
    parseBeholdFeedInput('<behold-widget feed-id="CfFMYw1ttG3xCrjTm5oy"></behold-widget><script></script>'),
    "https://feeds.behold.so/CfFMYw1ttG3xCrjTm5oy"
  );
  assert.equal(
    parseBeholdFeedInput("CfFMYw1ttG3xCrjTm5oy"),
    "https://feeds.behold.so/CfFMYw1ttG3xCrjTm5oy"
  );
  assert.equal(parseBeholdFeedInput("https://evil.com/CfFMYw1ttG3xCrjTm5oy"), null);
  assert.equal(parseBeholdFeedInput("javascript:alert(1)"), null);
});

test("normalizeBeholdFeed parses v2 Behold payloads and prefers video/reel items", () => {
  const payload = {
    username: "@syroo_official",
    posts: [
      {
        id: "r1",
        mediaType: "VIDEO",
        isReel: true,
        mediaUrl: "https://cdn.example.com/reel1.mp4",
        thumbnailUrl: "https://cdn.example.com/thumb1.jpg",
        permalink: "https://www.instagram.com/reel/XYZ123/",
        caption: "Night walk in Tokyo",
        timestamp: "2026-10-01T12:00:00Z",
      },
      {
        id: "p1",
        mediaType: "IMAGE",
        mediaUrl: "https://cdn.example.com/photo1.jpg",
        permalink: "https://www.instagram.com/p/ABC456/",
        caption: "Static photo",
        timestamp: "2026-09-30T12:00:00Z",
      },
      {
        id: "bad",
        mediaType: "VIDEO",
        mediaUrl: "javascript:alert(1)",
        permalink: "https://www.instagram.com/reel/BAD/",
      },
    ],
  };

  const normalized = normalizeBeholdFeed(payload, { showOnlyInstagram: true, source: "env" });
  assert.equal(normalized.configured, true);
  assert.equal(normalized.username, "syroo_official");
  assert.equal(normalized.reels.length, 1);
  assert.equal(normalized.reels[0].id, "r1");
  assert.equal(normalized.reels[0].mediaUrl, "https://cdn.example.com/reel1.mp4");
  assert.equal(normalized.reels[0].thumbnailUrl, "https://cdn.example.com/thumb1.jpg");
  assert.equal(normalized.reels[0].username, "syroo_official");
});

test("normalizeBeholdFeed supports v1 arrays and falls back to images if no videos exist", () => {
  const normalized = normalizeBeholdFeed([
    {
      id: "i1",
      mediaType: "IMAGE",
      mediaUrl: "https://cdn.example.com/only-photo.jpg",
      permalink: "https://www.instagram.com/p/ONLY1/",
      caption: "Cover shot",
      username: "creator_one",
    },
  ]);
  assert.equal(normalized.reels.length, 1);
  assert.equal(normalized.username, "creator_one");
  assert.equal(normalized.reels[0].mediaType, "IMAGE");
});

test("moderator role helpers grant staff access without promoting to admin", () => {
  const mod: UserProfile = {
    id: "m1",
    username: "syroo_mod",
    full_name: "Syroo Moderator",
    email: "mod@syroo.app",
    avatar_url: null,
    is_admin: false,
    is_moderator: true,
    approval_status: "pending",
  };
  const admin: UserProfile = {
    ...mod,
    id: "a1",
    username: "alex_founder",
    is_admin: true,
    is_moderator: false,
  };
  const member: UserProfile = {
    ...mod,
    id: "u1",
    username: "maya",
    is_admin: false,
    is_moderator: false,
    approval_status: "approved",
  };

  assert.equal(isModeratorProfile(mod), true);
  assert.equal(isStaffProfile(mod), true);
  assert.equal(isApprovedProfile(mod), true);
  assert.equal(getProfileRoleLabel(mod), "Moderator");

  assert.equal(isModeratorProfile(admin), false);
  assert.equal(isStaffProfile(admin), true);
  assert.equal(getProfileRoleLabel(admin), "Founder (Admin)");

  assert.equal(isModeratorProfile(member), false);
  assert.equal(isStaffProfile(member), false);
  assert.equal(getProfileRoleLabel(member), "Member");
});
