import test from "node:test";
import assert from "node:assert/strict";
import {
  isAllowedEmbedUrl,
  parseBulkCuratedReelUrls,
  parseCuratedReelUrl,
  reorderCuratedReels,
  sanitizeCuratedReelList,
} from "./curatedReelsHelpers";

test("parseCuratedReelUrl parses public Instagram Reel/post URLs and rejects profiles/evil hosts", () => {
  const ig = parseCuratedReelUrl("https://www.instagram.com/reel/CxYz123AbCd/?igsh=abc");
  assert.ok(ig);
  assert.equal(ig.platform, "instagram");
  assert.equal(ig.code, "CxYz123AbCd");
  assert.equal(ig.url, "https://www.instagram.com/reel/CxYz123AbCd/");
  assert.equal(ig.embedUrl, "https://www.instagram.com/reel/CxYz123AbCd/embed/");

  const igPost = parseCuratedReelUrl("instagram.com/p/AbCdE12345/");
  assert.ok(igPost);
  assert.equal(igPost.platform, "instagram");
  assert.equal(igPost.code, "AbCdE12345");

  assert.equal(parseCuratedReelUrl("https://www.instagram.com/somecreator/"), null);
  assert.equal(parseCuratedReelUrl("https://evil.com/reel/CxYz123AbCd/"), null);
  assert.equal(parseCuratedReelUrl("javascript:alert(1)"), null);
});

test("parseCuratedReelUrl parses YouTube Shorts, youtu.be, and watch URLs safely", () => {
  const ytShort = parseCuratedReelUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share");
  assert.ok(ytShort);
  assert.equal(ytShort.platform, "youtube");
  assert.equal(ytShort.code, "dQw4w9WgXcQ");
  assert.equal(
    ytShort.embedUrl,
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&playsinline=1&modestbranding=1"
  );

  const ytBe = parseCuratedReelUrl("https://youtu.be/dQw4w9WgXcQ");
  assert.ok(ytBe);
  assert.equal(ytBe.code, "dQw4w9WgXcQ");

  const ytWatch = parseCuratedReelUrl("https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=5");
  assert.ok(ytWatch);
  assert.equal(ytWatch.code, "dQw4w9WgXcQ");

  assert.equal(parseCuratedReelUrl("https://youtube.com/shorts/short"), null);
});

test("parseBulkCuratedReelUrls deduplicates, skips invalid tokens, and supports single-link caption", () => {
  const single = parseBulkCuratedReelUrls("https://www.instagram.com/reel/AbCd12345/", {
    caption: "Weekend drift clip",
  });
  assert.equal(single.added.length, 1);
  assert.equal(single.added[0].caption, "Weekend drift clip");
  assert.equal(single.rejected.length, 0);

  const bulk = parseBulkCuratedReelUrls(
    `
      https://www.instagram.com/reel/AbCd12345/
      https://www.youtube.com/shorts/dQw4w9WgXcQ
      https://www.instagram.com/profile_only/
      https://youtu.be/dQw4w9WgXcQ
    `,
    { existing: single.added }
  );
  assert.equal(bulk.added.length, 1);
  assert.equal(bulk.added[0].platform, "youtube");
  assert.equal(bulk.duplicates, 2);
  assert.equal(bulk.rejected.length, 1);
});

test("reorderCuratedReels, sanitizeCuratedReelList, and isAllowedEmbedUrl enforce invariants", () => {
  const list = sanitizeCuratedReelList([
    { url: "https://www.instagram.com/reel/FirstReel1/", caption: "One" },
    { url: "https://www.youtube.com/shorts/dQw4w9WgXcQ", caption: "Two" },
    { url: "https://evil.example.com/reel/bad123/", caption: "Bad" },
  ]);
  assert.equal(list.length, 2);
  assert.equal(isAllowedEmbedUrl(list[0].embedUrl), true);
  assert.equal(isAllowedEmbedUrl(list[1].embedUrl), true);
  assert.equal(isAllowedEmbedUrl("https://evil.example.com/embed/123"), false);

  const swapped = reorderCuratedReels(list, 1, "up");
  assert.equal(swapped[0].platform, "youtube");
  assert.equal(swapped[1].platform, "instagram");
});
