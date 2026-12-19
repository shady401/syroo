import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_GROUP_CALL_PARTICIPANTS,
  canJoinGroupCall,
  getGroupGridClass,
  isGlobalGroupCallBusy,
  pruneStaleGroupRooms,
  removeGroupParticipant,
  removeGroupRoomSummary,
  setGlobalGroupCallBusy,
  shouldInitiateOffer,
  upsertGroupParticipant,
  upsertGroupRoomSummary,
  validateGroupCallSignal,
} from "./groupCallLogic.ts";
import type { GroupCallParticipant, GroupCallRoomSummary } from "./groupCallTypes.ts";

test("shouldInitiateOffer deterministically breaks ties to prevent WebRTC glare", () => {
  assert.equal(shouldInitiateOffer("user-b", "user-a"), true);
  assert.equal(shouldInitiateOffer("user-a", "user-b"), false);
  assert.equal(shouldInitiateOffer("user-a", "user-a"), false);
  assert.equal(shouldInitiateOffer("", "user-a"), false);
});

test("canJoinGroupCall enforces 1:1 conflict, duplicate join, and max capacity", () => {
  assert.deepEqual(
    canJoinGroupCall({ isOneToOneBusy: false, groupPhase: "idle", currentParticipantCount: 2 }),
    { ok: true }
  );
  assert.equal(
    canJoinGroupCall({ isOneToOneBusy: true, groupPhase: "idle", currentParticipantCount: 1 }).ok,
    false
  );
  assert.equal(
    canJoinGroupCall({ isOneToOneBusy: false, groupPhase: "active", currentParticipantCount: 2 }).ok,
    false
  );
  assert.equal(
    canJoinGroupCall({
      isOneToOneBusy: false,
      groupPhase: "idle",
      currentParticipantCount: MAX_GROUP_CALL_PARTICIPANTS,
    }).ok,
    false
  );
});

test("getGroupGridClass scales cleanly for 1 through 8 participants", () => {
  assert.equal(getGroupGridClass(1), "grid-cols-1 grid-rows-1");
  assert.ok(getGroupGridClass(2).includes("md:grid-cols-2"));
  assert.equal(getGroupGridClass(3), "grid-cols-2 grid-rows-2");
  assert.equal(getGroupGridClass(4), "grid-cols-2 grid-rows-2");
  assert.ok(getGroupGridClass(6).includes("md:grid-cols-3"));
  assert.ok(getGroupGridClass(8).includes("md:grid-cols-4"));
});

test("upsertGroupParticipant and removeGroupParticipant are idempotent", () => {
  const p1: GroupCallParticipant = {
    userId: "u1",
    profile: { id: "u1", username: "a", full_name: "Alice", avatar_url: null },
    isMuted: false,
    isCameraOff: false,
    connectionState: "connected",
    joinedAt: "2026-01-01T00:00:00Z",
    isLocal: true,
  };
  let list = upsertGroupParticipant([], p1);
  assert.equal(list.length, 1);
  list = upsertGroupParticipant(list, { ...p1, isMuted: true });
  assert.equal(list.length, 1);
  assert.equal(list[0].isMuted, true);
  list = removeGroupParticipant(list, "u1");
  assert.equal(list.length, 0);
  list = removeGroupParticipant(list, "nonexistent");
  assert.equal(list.length, 0);
});

test("room summary upsert, remove, and stale pruning work accurately", () => {
  const baseRoom: GroupCallRoomSummary = {
    roomId: "r1",
    conversationKey: "grp-1",
    conversationTitle: "Core Team",
    callType: "video",
    hostUserId: "u1",
    participantIds: ["u1"],
    participants: [{ id: "u1", username: "a", full_name: "Alice", avatar_url: null }],
    startedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:10.000Z",
  };
  let rooms = upsertGroupRoomSummary({}, baseRoom);
  assert.ok(rooms["grp-1"]);
  assert.equal(removeGroupRoomSummary(rooms, "grp-1", "other-room")["grp-1"]?.roomId, "r1");

  const fresh = pruneStaleGroupRooms(rooms, Date.parse("2026-01-01T00:00:25.000Z"), 25_000);
  assert.ok(fresh["grp-1"]);

  const stale = pruneStaleGroupRooms(rooms, Date.parse("2026-01-01T00:01:00.000Z"), 25_000);
  assert.equal(stale["grp-1"], undefined);

  rooms = removeGroupRoomSummary(rooms, "grp-1", "r1");
  assert.equal(Object.keys(rooms).length, 0);
});

test("validateGroupCallSignal validates required fields and rejects bad payloads", () => {
  assert.equal(validateGroupCallSignal(null), null);
  assert.equal(validateGroupCallSignal({ kind: "invalid" }), null);
  const valid = validateGroupCallSignal({
    kind: "group_join",
    roomId: "room-1",
    conversationKey: "global",
    conversationTitle: "Global Chat",
    callType: "video",
    fromUserId: "u1",
    sentAt: "2026-01-01T00:00:00Z",
  });
  assert.equal(valid?.kind, "group_join");
  assert.equal(valid?.roomId, "room-1");
});

test("global group call busy flag toggles cleanly", () => {
  setGlobalGroupCallBusy(false);
  assert.equal(isGlobalGroupCallBusy(), false);
  setGlobalGroupCallBusy(true);
  assert.equal(isGlobalGroupCallBusy(), true);
  setGlobalGroupCallBusy(false);
  assert.equal(isGlobalGroupCallBusy(), false);
});
