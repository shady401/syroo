import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDmKey,
  normalizeUsername,
  isApprovedProfile,
  isPendingProfile,
  isRejectedProfile,
  filterVisibleChatMembers,
  validateGroupCreation,
  filterAndSortConversations,
  isAiComingSoonTrigger,
  GLOBAL_CONVERSATION_ID,
} from "./chatLogic";
import type { UserProfile, ConversationItem } from "../components/chat/types";

const makeUser = (overrides: Partial<UserProfile>): UserProfile => ({
  id: "u1",
  username: "founder",
  full_name: "Founder Admin",
  email: "founder@syroo.app",
  avatar_url: null,
  is_admin: false,
  approval_status: "approved",
  ...overrides,
});

test("buildDmKey produces deterministic order-independent key and blocks self-DM", () => {
  assert.equal(buildDmKey("user-b", "user-a"), "user-a:user-b");
  assert.equal(buildDmKey("user-a", "user-b"), "user-a:user-b");
  assert.equal(buildDmKey("user-a", "user-a"), null);
  assert.equal(buildDmKey("", "user-b"), null);
});

test("normalizeUsername strips leading @ and lowercases", () => {
  assert.equal(normalizeUsername("  @@Alex_99 "), "alex_99");
});

test("approval status helpers always approve 1st admin and gate pending/rejected users", () => {
  const admin = makeUser({ id: "admin-1", is_admin: true, approval_status: "pending" });
  const approved = makeUser({ id: "u2", approval_status: "approved" });
  const pending = makeUser({ id: "u3", approval_status: "pending" });
  const rejected = makeUser({ id: "u4", approval_status: "rejected" });

  assert.equal(isApprovedProfile(admin), true);
  assert.equal(isPendingProfile(admin), false);

  assert.equal(isApprovedProfile(approved), true);
  assert.equal(isPendingProfile(pending), true);
  assert.equal(isApprovedProfile(pending), false);
  assert.equal(isRejectedProfile(rejected), true);
  assert.equal(isApprovedProfile(rejected), false);
});

test("filterVisibleChatMembers includes 1st admin for everyone and excludes pending/rejected accounts", () => {
  const members = [
    makeUser({ id: "admin-1", username: "syroo_admin", is_admin: true, approval_status: "approved" }),
    makeUser({ id: "u2", username: "maya", approval_status: "approved" }),
    makeUser({ id: "u3", username: "newbie", approval_status: "pending" }),
    makeUser({ id: "u4", username: "blocked", approval_status: "rejected" }),
  ];

  const visible = filterVisibleChatMembers(members);
  assert.equal(visible.length, 2);
  assert.equal(visible.some((m) => m.is_admin), true);
  assert.equal(visible.some((m) => m.username === "newbie"), false);
});

test("validateGroupCreation enforces valid name and at least one other member", () => {
  assert.equal(validateGroupCreation("A", ["u2"], "u1").valid, false);
  assert.equal(validateGroupCreation("Design Squad", ["u1"], "u1").valid, false);
  const ok = validateGroupCreation("  Design Squad ", ["u2", "u2", "u3", "u1"], "u1");
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.name, "Design Squad");
    assert.deepEqual(ok.memberIds, ["u2", "u3"]);
  }
});

test("filterAndSortConversations pins Global Chat first and filters by type and @username", () => {
  const items: ConversationItem[] = [
    {
      id: "dm-1",
      type: "dm",
      title: "Maya Lin",
      subtitle: "@maya",
      partner: makeUser({ id: "u2", username: "maya", full_name: "Maya Lin" }),
      lastMessageAt: "2026-12-14T10:00:00Z",
      lastMessagePreview: "Hey there",
      memberIds: ["admin-1", "u2"],
      unreadCount: 2,
    },
    {
      id: GLOBAL_CONVERSATION_ID,
      type: "global",
      title: "Global Chat",
      subtitle: "Everyone in Syroo",
      lastMessageAt: "2026-12-14T09:00:00Z",
      lastMessagePreview: "Welcome to Syroo",
      memberIds: [],
      unreadCount: 0,
    },
    {
      id: "grp-1",
      type: "group",
      title: "Core Team",
      subtitle: "3 members",
      lastMessageAt: "2026-12-14T11:00:00Z",
      lastMessagePreview: "Ship it!",
      memberIds: ["admin-1", "u2", "u3"],
      unreadCount: 1,
    },
  ];

  const allSorted = filterAndSortConversations(items, "all", "");
  assert.deepEqual(
    allSorted.map((c) => c.id),
    [GLOBAL_CONVERSATION_ID, "grp-1", "dm-1"]
  );

  const onlyDms = filterAndSortConversations(items, "dm", "");
  assert.deepEqual(onlyDms.map((c) => c.id), ["dm-1"]);

  const byHandle = filterAndSortConversations(items, "all", "@maya");
  assert.deepEqual(byHandle.map((c) => c.id), ["dm-1"]);
});

test("isAiComingSoonTrigger detects @ai and @ai-image prompts", () => {
  assert.equal(isAiComingSoonTrigger("@ai tell me a joke"), true);
  assert.equal(isAiComingSoonTrigger("@ai-image sunset over ocean"), true);
  assert.equal(isAiComingSoonTrigger("hello @ai"), true);
  assert.equal(isAiComingSoonTrigger("hello @aiden"), false);
  assert.equal(isAiComingSoonTrigger("normal message"), false);
});
