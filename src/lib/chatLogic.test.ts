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
  getOpenConversationId,
  computeUnreadCounts,
  getConversationMembers,
  filterTypingUsersForConversation,
  computeSeenAvatarsForConversation,
  getSeenUsersForConversationMessage,
  extractMentionQuery,
  getMentionCandidates,
  applyMentionSelection,
  parseMessageMentions,
  computeUnreadMentionByConv,
  getTypingUsersByConversation,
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

test("getOpenConversationId treats mobile list view as no open chat", () => {
  assert.equal(getOpenConversationId(GLOBAL_CONVERSATION_ID, true, "list"), GLOBAL_CONVERSATION_ID);
  assert.equal(getOpenConversationId(GLOBAL_CONVERSATION_ID, false, "list"), null);
  assert.equal(getOpenConversationId("dm-1", false, "chat"), "dm-1");
});

test("computeUnreadCounts counts unseen messages from others, hides open chat, and clears after seen", () => {
  const msgs = [
    { sender_id: "u2", conversation_id: null, created_at: "2026-12-14T10:00:00.000Z" },
    { sender_id: "u3", conversation_id: null, created_at: "2026-12-14T10:05:00.000Z" },
    { sender_id: "u1", conversation_id: null, created_at: "2026-12-14T10:06:00.000Z" }, // own message
    { sender_id: "u2", conversation_id: "dm-1", created_at: "2026-12-14T10:02:00.000Z" },
    { sender_id: "u3", conversation_id: "grp-1", created_at: "2026-12-14T10:03:00.000Z" },
    { sender_id: "u2", conversation_id: "grp-1", created_at: "2026-12-14T10:04:00.000Z" },
  ];

  // Desktop with Global open: Global is 0, dm-1 is 1, grp-1 is 2
  const desktopCounts = computeUnreadCounts(msgs, "u1", {}, GLOBAL_CONVERSATION_ID);
  assert.equal(desktopCounts[GLOBAL_CONVERSATION_ID] ?? 0, 0);
  assert.equal(desktopCounts["dm-1"], 1);
  assert.equal(desktopCounts["grp-1"], 2);

  // Mobile on list screen (openConversationId = null): Global also shows 2 (excluding own message)
  const mobileListCounts = computeUnreadCounts(msgs, "u1", {}, null);
  assert.equal(mobileListCounts[GLOBAL_CONVERSATION_ID], 2);
  assert.equal(mobileListCounts["dm-1"], 1);
  assert.equal(mobileListCounts["grp-1"], 2);

  // After opening dm-1 and marking seen up to 10:02:00Z, dm-1 drops to 0 even when closed
  const afterSeen = computeUnreadCounts(
    msgs,
    "u1",
    { "dm-1": new Date("2026-12-14T10:02:00.000Z").getTime() },
    null
  );
  assert.equal(afterSeen["dm-1"] ?? 0, 0);
  assert.equal(afterSeen["grp-1"], 2);
});

test("getConversationMembers scopes members properly for Global, DM, and Group dropdowns", () => {
  const admin = makeUser({ id: "u1", username: "admin", is_admin: true });
  const maya = makeUser({ id: "u2", username: "maya", full_name: "Maya Lin" });
  const kiran = makeUser({ id: "u3", username: "kiran", full_name: "Kiran Patel" });
  const all = [admin, maya, kiran];
  const map = { u1: admin, u2: maya, u3: kiran };

  const dmConv: ConversationItem = {
    id: "dm-1",
    type: "dm",
    title: "Maya Lin",
    partner: maya,
    memberIds: ["u1", "u2"],
    unreadCount: 0,
  };
  const dmMembers = getConversationMembers(dmConv, all, map, admin);
  assert.deepEqual(dmMembers.map((m) => m.id).sort(), ["u1", "u2"]);

  const grpConv: ConversationItem = {
    id: "grp-1",
    type: "group",
    title: "Launch",
    memberIds: ["u1", "u3"],
    unreadCount: 0,
  };
  const grpMembers = getConversationMembers(grpConv, all, map, admin);
  assert.deepEqual(grpMembers.map((m) => m.id).sort(), ["u1", "u3"]);
});

test("filterTypingUsersForConversation isolates typing strictly to the active conversation and its members", () => {
  const entries = [
    { id: "u2", name: "Maya", conversationId: GLOBAL_CONVERSATION_ID },
    { id: "u3", name: "Kiran", conversationId: "dm-1" },
    { id: "u4", name: "Outsider", conversationId: "dm-1" },
    { id: "u1", name: "Self", conversationId: "dm-1" },
  ];

  // In dm-1 with members {u1, u3}: ONLY Kiran shows, never Maya (typing in Global), Outsider, or Self
  const dmTyping = filterTypingUsersForConversation(entries, {
    activeConversationId: "dm-1",
    openConversationId: "dm-1",
    currentUserId: "u1",
    allowedMemberIds: new Set(["u1", "u3"]),
  });
  assert.deepEqual(dmTyping, [{ id: "u3", name: "Kiran" }]);

  // In Global Chat: ONLY Maya shows, never Kiran (typing in private DM)
  const globalTyping = filterTypingUsersForConversation(entries, {
    activeConversationId: GLOBAL_CONVERSATION_ID,
    openConversationId: GLOBAL_CONVERSATION_ID,
    currentUserId: "u1",
    allowedMemberIds: new Set(["u1", "u2", "u3"]),
  });
  assert.deepEqual(globalTyping, [{ id: "u2", name: "Maya" }]);

  // On mobile list view (openConversationId = null): nothing shows
  const closedTyping = filterTypingUsersForConversation(entries, {
    activeConversationId: "dm-1",
    openConversationId: null,
    currentUserId: "u1",
    allowedMemberIds: new Set(["u1", "u3"]),
  });
  assert.deepEqual(closedTyping, []);
});

test("computeSeenAvatarsForConversation and getSeenUsersForConversationMessage prevent cross-chat seen leaks", () => {
  const admin = makeUser({ id: "u1", username: "admin", is_admin: true });
  const maya = makeUser({ id: "u2", username: "maya", full_name: "Maya Lin" });
  const kiran = makeUser({ id: "u3", username: "kiran", full_name: "Kiran Patel" });
  const profilesMap = { u1: admin, u2: maya, u3: kiran };

  const dmMessages = [
    { id: "m-dm-1", sender_id: "u1", created_at: "2026-12-14T10:00:00.000Z", conversation_id: "dm-1" },
  ];

  // Maya has ONLY seen Global Chat, NOT dm-1 -> dm-1 must show ZERO seen avatars
  const dmSeenBeforeOpen = computeSeenAvatarsForConversation({
    conversationId: "dm-1",
    messages: dmMessages,
    readReceiptsForConv: undefined,
    currentUserId: "u1",
    allowedMemberIds: new Set(["u1", "u2"]),
    profilesMap,
  });
  assert.deepEqual(dmSeenBeforeOpen, {});

  // Even if a global receipt or non-member receipt were passed in, it must be ignored
  const dmSeenGuarded = computeSeenAvatarsForConversation({
    conversationId: "dm-1",
    messages: dmMessages,
    readReceiptsForConv: {
      u2: {
        conversation_key: GLOBAL_CONVERSATION_ID,
        user_id: "u2",
        last_seen_message_id: "m-global-9",
        last_seen_created_at: "2026-12-14T10:05:00.000Z",
        seen_at: "2026-12-14T10:05:00.000Z",
      },
      u3: {
        conversation_key: "dm-1",
        user_id: "u3", // not a member of dm-1
        last_seen_message_id: "m-dm-1",
        last_seen_created_at: "2026-12-14T10:05:00.000Z",
        seen_at: "2026-12-14T10:05:00.000Z",
      },
    },
    currentUserId: "u1",
    allowedMemberIds: new Set(["u1", "u2"]),
    profilesMap,
  });
  assert.deepEqual(dmSeenGuarded, {});

  // Once Maya actually opens dm-1 and sees m-dm-1 -> Maya's seen avatar appears on m-dm-1
  const validDmReceipts = {
    u2: {
      conversation_key: "dm-1",
      user_id: "u2",
      last_seen_message_id: "m-dm-1",
      last_seen_created_at: "2026-12-14T10:00:00.000Z",
      seen_at: "2026-12-14T10:01:00.000Z",
    },
  };
  const dmSeenAfterOpen = computeSeenAvatarsForConversation({
    conversationId: "dm-1",
    messages: dmMessages,
    readReceiptsForConv: validDmReceipts,
    currentUserId: "u1",
    allowedMemberIds: new Set(["u1", "u2"]),
    profilesMap,
  });
  assert.equal(dmSeenAfterOpen["m-dm-1"]?.length, 1);
  assert.equal(dmSeenAfterOpen["m-dm-1"]?.[0].userId, "u2");

  const viewers = getSeenUsersForConversationMessage({
    conversationId: "dm-1",
    msg: dmMessages[0],
    readReceiptsForConv: validDmReceipts,
    allowedMemberIds: new Set(["u1", "u2"]),
    profilesMap,
  });
  assert.equal(viewers.length, 1);
  assert.equal(viewers[0].userId, "u2");
});

test("@mention helpers extract queries, include @all in Global/Group only, apply selection, and parse message tokens", () => {
  assert.deepEqual(extractMentionQuery("Hey @ma", 7), { query: "ma", start: 4, end: 7 });
  assert.deepEqual(extractMentionQuery("@", 1), { query: "", start: 0, end: 1 });
  assert.equal(extractMentionQuery("email alex@syroo.app", 20), null);

  const admin = makeUser({ id: "u1", username: "alex_founder", full_name: "Alex Rivera", is_admin: true });
  const maya = makeUser({ id: "u2", username: "maya_lin", full_name: "Maya Lin" });
  const kiran = makeUser({ id: "u3", username: "dev_kiran", full_name: "Kiran Patel" });

  const groupCandidates = getMentionCandidates({
    query: "",
    conversationType: "group",
    members: [admin, maya, kiran],
    currentUserId: "u1",
    onlineUserIds: new Set(["u1", "u2"]),
  });
  assert.equal(groupCandidates[0].handle, "all");
  assert.deepEqual(
    groupCandidates.map((c) => c.handle),
    ["all", "maya_lin", "dev_kiran"]
  );

  const dmCandidates = getMentionCandidates({
    query: "",
    conversationType: "dm",
    members: [admin, maya],
    currentUserId: "u1",
  });
  assert.deepEqual(
    dmCandidates.map((c) => c.handle),
    ["maya_lin"]
  );

  const match = extractMentionQuery("Hi @ma check this", 6)!;
  const applied = applyMentionSelection("Hi @ma check this", match, "maya_lin");
  assert.equal(applied.nextText, "Hi @maya_lin check this");
  assert.equal(applied.nextCursor, 13);

  const parsed = parseMessageMentions("Hey @all and @maya_lin email alex@syroo.app");
  assert.deepEqual(
    parsed.filter((s) => s.type === "mention").map((s) => s.handle),
    ["all", "maya_lin"]
  );
});

test("computeUnreadMentionByConv flags closed chats mentioning @all or @username and clears once open or seen", () => {
  const msgs = [
    { id: "1", sender_id: "u2", content: "Hey @all check this out", created_at: "2026-12-15T10:05:00.000Z", conversation_id: "grp-1" },
    { id: "2", sender_id: "u2", content: "Ping @alex_founder please", created_at: "2026-12-15T10:06:00.000Z", conversation_id: "dm-1" },
    { id: "3", sender_id: "u2", content: "Ping @dev_kiran only", created_at: "2026-12-15T10:07:00.000Z", conversation_id: null },
    { id: "4", sender_id: "u1", content: "Self mention @all", created_at: "2026-12-15T10:08:00.000Z", conversation_id: "grp-2" },
  ];

  const lastSeen = { [GLOBAL_CONVERSATION_ID]: Date.parse("2026-12-15T10:00:00.000Z") };
  const mentions = computeUnreadMentionByConv(msgs, "u1", "alex_founder", lastSeen, GLOBAL_CONVERSATION_ID);
  assert.equal(mentions["grp-1"], true);
  assert.equal(mentions["dm-1"], true);
  assert.equal(mentions[GLOBAL_CONVERSATION_ID], undefined);
  assert.equal(mentions["grp-2"], undefined);

  // Opening grp-1 clears its unread mention flag
  const afterOpen = computeUnreadMentionByConv(msgs, "u1", "alex_founder", lastSeen, "grp-1");
  assert.equal(afterOpen["grp-1"], undefined);
  assert.equal(afterOpen["dm-1"], true);
});

test("getTypingUsersByConversation maps typing strictly per conversation and excludes non-members", () => {
  const entries = [
    { id: "u2", name: "Maya Lin", conversationId: "dm-1" },
    { id: "u3", name: "Kiran Patel", conversationId: "dm-1" }, // NOT a member of dm-1
    { id: "u3", name: "Kiran Patel", conversationId: "grp-1" },
    { id: "u1", name: "Alex Rivera", conversationId: "grp-1" }, // self
  ];
  const convs = [
    { id: GLOBAL_CONVERSATION_ID, memberIds: ["u1", "u2", "u3"] },
    { id: "dm-1", memberIds: ["u1", "u2"] },
    { id: "grp-1", memberIds: ["u1", "u2", "u3"] },
  ];

  const byConv = getTypingUsersByConversation(entries, convs, "u1");
  assert.equal(byConv[GLOBAL_CONVERSATION_ID], undefined);
  assert.deepEqual(byConv["dm-1"], [{ id: "u2", name: "Maya Lin" }]);
  assert.deepEqual(byConv["grp-1"], [{ id: "u3", name: "Kiran Patel" }]);
});


