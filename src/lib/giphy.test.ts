import test from "node:test";
import assert from "node:assert/strict";
import { buildGiphyUpstreamUrl, cleanGiphyApiKey, parseGiphyPayload } from "./giphy.ts";

test("cleanGiphyApiKey strips quotes and surrounding whitespace", () => {
  assert.equal(cleanGiphyApiKey('  "abc123XYZ"  '), "abc123XYZ");
  assert.equal(cleanGiphyApiKey(" 'my_key_99' \n"), "my_key_99");
  assert.equal(cleanGiphyApiKey(undefined), "");
});

test("buildGiphyUpstreamUrl constructs trending and search URLs with clamped limit", () => {
  const trending = buildGiphyUpstreamUrl({ apiKey: ' "testKey" ', type: "gif", limit: 25, offset: 0 });
  assert.match(trending, /^https:\/\/api\.giphy\.com\/v1\/gifs\/trending\?/);
  assert.ok(trending.includes("api_key=testKey"));
  assert.ok(trending.includes("limit=25"));

  const search = buildGiphyUpstreamUrl({ apiKey: "testKey", type: "sticker", query: "happy cat", limit: 100, offset: -5 });
  assert.match(search, /^https:\/\/api\.giphy\.com\/v1\/stickers\/search\?/);
  assert.ok(search.includes("q=happy+cat"));
  assert.ok(search.includes("limit=50"));
  assert.ok(search.includes("offset=0"));
});

test("parseGiphyPayload falls back to webp and original URLs when fixed_height.url is missing", () => {
  const parsed = parseGiphyPayload({
    data: [
      {
        id: "gif1",
        title: "Wave",
        images: {
          fixed_height: { url: "", webp: "https://media.giphy.com/media/gif1/200.webp" },
          fixed_height_small: { webp: "https://media.giphy.com/media/gif1/100.webp" },
        },
      },
      {
        id: "gif2",
        title: "Fallback Original",
        images: {
          original: { url: "https://media.giphy.com/media/gif2/giphy.gif" },
        },
      },
      {
        id: "broken",
        title: "No images",
        images: {},
      },
    ],
    pagination: { total_count: 100 },
    meta: { status: 200, msg: "OK" },
  });

  assert.equal(parsed.error, undefined);
  assert.equal(parsed.totalCount, 100);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].url, "https://media.giphy.com/media/gif1/200.webp");
  assert.equal(parsed.items[0].preview, "https://media.giphy.com/media/gif1/100.webp");
  assert.equal(parsed.items[1].url, "https://media.giphy.com/media/gif2/giphy.gif");
  assert.equal(parsed.items[1].preview, "https://media.giphy.com/media/gif2/giphy.gif");
});

test("parseGiphyPayload returns actionable error on 401/403/429 responses", () => {
  const unauthorized = parseGiphyPayload({ meta: { status: 403, msg: "Invalid authentication credentials" }, data: [] });
  assert.match(unauthorized.error || "", /Invalid or unauthorized GIPHY API key/i);

  const limited = parseGiphyPayload({ meta: { status: 429, msg: "API rate limit exceeded" }, data: [] });
  assert.match(limited.error || "", /rate limit/i);
});
