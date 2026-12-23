import test from "node:test";
import assert from "node:assert/strict";
import {
  computeMutualUserIds,
  getBlockedIdsByUser,
  isBlockedBetween,
} from "./safetyStore";

test("isBlockedBetween detects directional blocks symmetrically", () => {
  const blocks = [
    { blocker_id: "u1", blocked_id: "u2", created_at: "2026-01-01T00:00:00Z" },
  ];
  assert.equal(isBlockedBetween(blocks, "u1", "u2"), true);
  assert.equal(isBlockedBetween(blocks, "u2", "u1"), true);
  assert.equal(isBlockedBetween(blocks, "u1", "u3"), false);
  assert.deepEqual(getBlockedIdsByUser(blocks, "u1"), ["u2"]);
  assert.deepEqual(getBlockedIdsByUser(blocks, "u2"), []);
});

test("computeMutualUserIds returns shared connections excluding self and target", () => {
  const follows = [
    { follower_id: "me", following_id: "f1" },
    { follower_id: "me", following_id: "f2" },
    { follower_id: "me", following_id: "target" },
    { follower_id: "f1", following_id: "target" },
    { follower_id: "f3", following_id: "target" },
    { follower_id: "me", following_id: "target" },
  ];
  assert.deepEqual(computeMutualUserIds(follows, "me", "target"), ["f1"]);
  assert.deepEqual(computeMutualUserIds(follows, "me", "me"), []);
});
