import test from "node:test";
import assert from "node:assert/strict";
import {
  extractHashtags,
  extractMentions,
  extractTrendingHashtags,
  filterExplorePosts,
  formatCompactCount,
  formatTimeAgo,
  getFilterCss,
  groupStoriesByAuthor,
  isStoryActive,
  sanitizeWebsiteUrl,
} from "./helpers";
import type { SocialPost, SocialStory } from "./types";

test("extractHashtags and extractMentions deduplicate and normalize", () => {
  const text = "Midnight rain in #Tokyo #NightPhoto #tokyo with @maya_lin and @Alex_Founder!";
  assert.deepEqual(extractHashtags(text), ["tokyo", "nightphoto"]);
  assert.deepEqual(extractMentions(text), ["maya_lin", "alex_founder"]);
});

test("isStoryActive validates 24h expiry timestamp", () => {
  const now = Date.parse("2026-06-01T12:00:00.000Z");
  assert.equal(isStoryActive({ expires_at: "2026-06-01T13:00:00.000Z" }, now), true);
  assert.equal(isStoryActive({ expires_at: "2026-06-01T11:59:59.000Z" }, now), false);
});

test("groupStoriesByAuthor puts viewer first, unseen before seen, and filters expired", () => {
  const now = Date.parse("2026-06-01T12:00:00.000Z");
  const stories: SocialStory[] = [
    {
      id: "s-expired",
      author_id: "u3",
      media_url: "/x.jpg",
      media_type: "image",
      caption: "",
      filter_id: "normal",
      created_at: "2026-05-30T10:00:00.000Z",
      expires_at: "2026-05-31T10:00:00.000Z",
    },
    {
      id: "s-seen",
      author_id: "u2",
      media_url: "/b.jpg",
      media_type: "image",
      caption: "",
      filter_id: "normal",
      created_at: "2026-06-01T11:00:00.000Z",
      expires_at: "2026-06-02T11:00:00.000Z",
    },
    {
      id: "s-unseen",
      author_id: "u4",
      media_url: "/c.jpg",
      media_type: "image",
      caption: "",
      filter_id: "normal",
      created_at: "2026-06-01T09:00:00.000Z",
      expires_at: "2026-06-02T09:00:00.000Z",
    },
    {
      id: "s-me",
      author_id: "u1",
      media_url: "/a.jpg",
      media_type: "image",
      caption: "",
      filter_id: "normal",
      created_at: "2026-06-01T08:00:00.000Z",
      expires_at: "2026-06-02T08:00:00.000Z",
    },
  ];

  const groups = groupStoriesByAuthor(stories, "u1", new Set(["s-seen"]), now);
  assert.deepEqual(
    groups.map((g) => g.author_id),
    ["u1", "u4", "u2"]
  );
  assert.equal(groups[1].hasUnseen, true);
  assert.equal(groups[2].hasUnseen, false);
});

test("filterExplorePosts filters by hashtag, mention, location, and author", () => {
  const posts: SocialPost[] = [
    {
      id: "p1",
      author_id: "u1",
      post_type: "post",
      caption: "Rain in the alley #tokyo",
      location: "Shinjuku",
      media_items: [{ url: "/1.jpg", type: "image" }],
      filter_id: "normal",
      hashtags: ["tokyo"],
      mentions: ["maya_lin"],
      tagged_user_ids: [],
      created_at: "2026-06-01T10:00:00.000Z",
      updated_at: "2026-06-01T10:00:00.000Z",
    },
    {
      id: "p2",
      author_id: "u2",
      post_type: "reel",
      caption: "Brutalist light #architecture",
      location: "Berlin",
      media_items: [{ url: "/2.jpg", type: "image" }],
      filter_id: "bw",
      hashtags: ["architecture"],
      mentions: [],
      tagged_user_ids: [],
      created_at: "2026-06-01T11:00:00.000Z",
      updated_at: "2026-06-01T11:00:00.000Z",
    },
  ];
  const profiles = {
    u1: { id: "u1", username: "alex_founder", full_name: "Alex Rivera" },
    u2: { id: "u2", username: "maya_lin", full_name: "Maya Lin" },
  };

  assert.deepEqual(filterExplorePosts(posts, "#tokyo", profiles).map((p) => p.id), ["p1"]);
  assert.deepEqual(filterExplorePosts(posts, "@maya_lin", profiles).map((p) => p.id), ["p1", "p2"]);
  assert.deepEqual(filterExplorePosts(posts, "berlin", profiles).map((p) => p.id), ["p2"]);
  assert.deepEqual(filterExplorePosts(posts, "", profiles).map((p) => p.id), ["p1", "p2"]);
  assert.deepEqual(extractTrendingHashtags(posts).map((t) => t.tag), ["architecture", "tokyo"]);
});

test("formatCompactCount, formatTimeAgo, getFilterCss, sanitizeWebsiteUrl", () => {
  assert.equal(formatCompactCount(42), "42");
  assert.equal(formatCompactCount(1250), "1.3K");
  assert.equal(formatCompactCount(2400000), "2.4M");
  const now = Date.parse("2026-06-01T12:00:00.000Z");
  assert.equal(formatTimeAgo("2026-06-01T11:59:30.000Z", now), "now");
  assert.equal(formatTimeAgo("2026-06-01T11:45:00.000Z", now), "15m");
  assert.equal(formatTimeAgo("2026-06-01T09:00:00.000Z", now), "3h");
  assert.equal(formatTimeAgo("2026-05-30T12:00:00.000Z", now), "2d");
  assert.match(getFilterCss("bw"), /grayscale/);
  assert.equal(sanitizeWebsiteUrl("syroo.app"), "https://syroo.app");
  assert.equal(sanitizeWebsiteUrl("javascript:alert(1)"), "");
});

