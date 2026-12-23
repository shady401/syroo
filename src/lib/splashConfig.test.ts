import test from "node:test";
import assert from "node:assert/strict";
import {
  SPLASH_MIN_DURATION_MS,
  shouldExitSplash,
  shouldShowSplash,
} from "./splashConfig";

test("shouldShowSplash enables splash on normal app routes", () => {
  assert.equal(shouldShowSplash({ pathname: "/", search: "" }), true);
  assert.equal(shouldShowSplash({ pathname: "/auth", search: "" }), true);
  assert.equal(shouldShowSplash({ pathname: "/chats", search: "?tab=dm" }), true);
  assert.equal(shouldShowSplash({ pathname: "/social", search: "" }), true);
});

test("shouldShowSplash skips /promo and ?nosplash=1", () => {
  assert.equal(shouldShowSplash({ pathname: "/promo", search: "" }), false);
  assert.equal(shouldShowSplash({ pathname: "/promo/", search: "" }), false);
  assert.equal(shouldShowSplash({ pathname: "/", search: "?nosplash=1" }), false);
  assert.equal(shouldShowSplash({ pathname: "/chats", search: "foo=bar&nosplash=1" }), false);
});

test("shouldExitSplash waits for both minimum animation time and auth readiness", () => {
  assert.equal(shouldExitSplash(0, true), false);
  assert.equal(shouldExitSplash(SPLASH_MIN_DURATION_MS - 10, true), false);
  assert.equal(shouldExitSplash(SPLASH_MIN_DURATION_MS, false), false);
  assert.equal(shouldExitSplash(SPLASH_MIN_DURATION_MS * 2, false), false);
  assert.equal(shouldExitSplash(SPLASH_MIN_DURATION_MS, true), true);
  assert.equal(shouldExitSplash(SPLASH_MIN_DURATION_MS + 100, true), true);
});
