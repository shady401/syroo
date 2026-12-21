import type {
  UserProfile,
  Message,
  ConversationRow,
  ConversationMemberRow,
  ApprovalStatus,
} from "@/components/chat/types";
import type { CallLogRow } from "./callTypes";
import { buildDmKey, GLOBAL_CONVERSATION_ID } from "./chatLogic";

const STORAGE_KEY = "syroo_preview_store_v1";
const SESSION_KEY = "syroo_preview_session_uid";
const CHANGE_EVENT = "syroo-preview-store-changed";

export interface DemoReadReceipt {
  conversation_key: string;
  user_id: string;
  last_seen_message_id: string | null;
  last_seen_created_at: string;
  seen_at: string;
}

export interface DemoStoreState {
  profiles: UserProfile[];
  passwords: Record<string, string>;
  conversations: ConversationRow[];
  conversationMembers: ConversationMemberRow[];
  messages: Message[];
  mutedUsernames: string[];
  bannedUsers: Record<string, { reason: string; banned_by: string }>;
  onlineUserIds: string[];
  lastActiveMap: Record<string, string>;
  readReceipts: DemoReadReceipt[];
  callLogs?: CallLogRow[];
}

const minutesAgo = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString();

function createInitialState(): DemoStoreState {
  const adminId = "00000000-0000-4000-8000-000000000001";
  const modId = "00000000-0000-4000-8000-000000000005";
  const mayaId = "00000000-0000-4000-8000-000000000002";
  const devId = "00000000-0000-4000-8000-000000000003";
  const pendingId = "00000000-0000-4000-8000-000000000004";
  const dmConvId = "10000000-0000-4000-8000-000000000001";
  const grpConvId = "10000000-0000-4000-8000-000000000002";

  const profiles: UserProfile[] = [
    {
      id: adminId,
      username: "alex_founder",
      full_name: "Alex Rivera",
      email: "alex@syroo.app",
      avatar_url: null,
      is_admin: true,
      is_moderator: false,
      approval_status: "approved",
      signup_order: 1,
      created_at: minutesAgo(2400),
    },
    {
      id: modId,
      username: "syroo_mod",
      full_name: "Syroo Moderator",
      email: "mod@syroo.app",
      avatar_url: null,
      is_admin: false,
      is_moderator: true,
      approval_status: "approved",
      signup_order: 2,
      created_at: minutesAgo(2000),
    },
    {
      id: mayaId,
      username: "maya_lin",
      full_name: "Maya Lin",
      email: "maya@syroo.app",
      avatar_url: null,
      is_admin: false,
      approval_status: "approved",
      signup_order: 2,
      created_at: minutesAgo(1200),
    },
    {
      id: devId,
      username: "dev_kiran",
      full_name: "Kiran Patel",
      email: "kiran@syroo.app",
      avatar_url: null,
      is_admin: false,
      approval_status: "approved",
      signup_order: 3,
      created_at: minutesAgo(700),
    },
    {
      id: pendingId,
      username: "sara_new",
      full_name: "Sara Chen",
      email: "sara@syroo.app",
      avatar_url: null,
      is_admin: false,
      approval_status: "pending",
      signup_order: 4,
      created_at: minutesAgo(14),
    },
  ];

  const conversations: ConversationRow[] = [
    {
      id: dmConvId,
      type: "dm",
      name: null,
      description: null,
      avatar_url: null,
      created_by: adminId,
      dm_key: buildDmKey(adminId, mayaId),
      created_at: minutesAgo(180),
      updated_at: minutesAgo(12),
    },
    {
      id: grpConvId,
      type: "group",
      name: "Core Builders",
      description: "Product launches, design sprints, and release notes",
      avatar_url: null,
      created_by: adminId,
      dm_key: null,
      created_at: minutesAgo(360),
      updated_at: minutesAgo(25),
    },
  ];

  const conversationMembers: ConversationMemberRow[] = [
    { conversation_id: dmConvId, user_id: adminId, role: "owner", joined_at: minutesAgo(180) },
    { conversation_id: dmConvId, user_id: mayaId, role: "member", joined_at: minutesAgo(180) },
    { conversation_id: grpConvId, user_id: adminId, role: "owner", joined_at: minutesAgo(360) },
    { conversation_id: grpConvId, user_id: mayaId, role: "member", joined_at: minutesAgo(355) },
    { conversation_id: grpConvId, user_id: devId, role: "member", joined_at: minutesAgo(350) },
  ];

  const m1Id = "20000000-0000-4000-8000-000000000001";
  const m2Id = "20000000-0000-4000-8000-000000000002";
  const m3Id = "20000000-0000-4000-8000-000000000003";
  const m4Id = "20000000-0000-4000-8000-000000000004";
  const m5Id = "20000000-0000-4000-8000-000000000005";

  const messages: Message[] = [
    {
      id: m1Id,
      sender_id: mayaId,
      content: "Welcome to Syroo! Global Chat, DMs, and Groups are live.",
      image_url: null,
      reply_to_id: null,
      file_type: null,
      edited_at: null,
      seen_at: minutesAgo(35),
      created_at: minutesAgo(40),
      group_id: null,
      is_spoiler: false,
      is_view_once: false,
      viewed_at: null,
      conversation_id: null,
    },
    {
      id: m2Id,
      sender_id: adminId,
      content: "Good to see everyone online here. Ping me anytime via @alex_founder.",
      image_url: null,
      reply_to_id: null,
      file_type: null,
      edited_at: null,
      seen_at: minutesAgo(18),
      created_at: minutesAgo(20),
      group_id: null,
      is_spoiler: false,
      is_view_once: false,
      viewed_at: null,
      conversation_id: null,
    },
    {
      id: m3Id,
      sender_id: devId,
      content: "Love the clean monochrome sidebar on desktop!",
      image_url: null,
      reply_to_id: null,
      file_type: null,
      edited_at: null,
      seen_at: minutesAgo(4),
      created_at: minutesAgo(5),
      group_id: null,
      is_spoiler: false,
      is_view_once: false,
      viewed_at: null,
      conversation_id: null,
    },
    {
      id: m4Id,
      sender_id: mayaId,
      content: "Hey Alex! Did you review Sara's signup request in the Admin Console?",
      image_url: null,
      reply_to_id: null,
      file_type: null,
      edited_at: null,
      seen_at: minutesAgo(10),
      created_at: minutesAgo(12),
      group_id: null,
      is_spoiler: false,
      is_view_once: false,
      viewed_at: null,
      conversation_id: dmConvId,
    },
    {
      id: m5Id,
      sender_id: devId,
      content: "Shipped the mobile chat view with bottom tab navigation.",
      image_url: null,
      reply_to_id: null,
      file_type: null,
      edited_at: null,
      seen_at: minutesAgo(20),
      created_at: minutesAgo(25),
      group_id: null,
      is_spoiler: false,
      is_view_once: false,
      viewed_at: null,
      conversation_id: grpConvId,
    },
  ];

  const readReceipts: DemoReadReceipt[] = [
    {
      conversation_key: GLOBAL_CONVERSATION_ID,
      user_id: adminId,
      last_seen_message_id: m3Id,
      last_seen_created_at: minutesAgo(5),
      seen_at: minutesAgo(4),
    },
    {
      conversation_key: GLOBAL_CONVERSATION_ID,
      user_id: mayaId,
      last_seen_message_id: m3Id,
      last_seen_created_at: minutesAgo(5),
      seen_at: minutesAgo(3),
    },
    {
      conversation_key: GLOBAL_CONVERSATION_ID,
      user_id: devId,
      last_seen_message_id: m2Id,
      last_seen_created_at: minutesAgo(20),
      seen_at: minutesAgo(18),
    },
  ];

  return {
    profiles,
    passwords: {
      [adminId]: "syroo123",
      [modId]: "syroo123",
      [mayaId]: "syroo123",
      [devId]: "syroo123",
      [pendingId]: "syroo123",
    },
    conversations,
    conversationMembers,
    messages,
    mutedUsernames: [],
    bannedUsers: {},
    onlineUserIds: [adminId, mayaId],
    lastActiveMap: {
      alex_founder: minutesAgo(1),
      maya_lin: minutesAgo(2),
      dev_kiran: minutesAgo(18),
    },
    readReceipts,
    callLogs: [
      {
        id: "30000000-0000-4000-8000-000000000001",
        conversation_id: dmConvId,
        caller_id: mayaId,
        callee_id: adminId,
        call_type: "voice",
        status: "ended",
        started_at: minutesAgo(95),
        answered_at: minutesAgo(94),
        ended_at: minutesAgo(90),
        duration_seconds: 248,
        ended_reason: "hangup",
      },
      {
        id: "30000000-0000-4000-8000-000000000002",
        conversation_id: dmConvId,
        caller_id: mayaId,
        callee_id: adminId,
        call_type: "video",
        status: "missed",
        started_at: minutesAgo(32),
        answered_at: null,
        ended_at: minutesAgo(31),
        duration_seconds: 0,
        ended_reason: "timeout",
      },
    ],
  };
}

export function loadDemoStore(): DemoStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoStoreState;
      if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
        // Ensure spare Moderator account exists in already-seeded preview stores
        const hasMod = parsed.profiles.some(
          (p) => p.is_moderator || p.username.toLowerCase() === "syroo_mod"
        );
        if (!hasMod) {
          const modId = "00000000-0000-4000-8000-000000000005";
          parsed.profiles.splice(1, 0, {
            id: modId,
            username: "syroo_mod",
            full_name: "Syroo Moderator",
            email: "mod@syroo.app",
            avatar_url: null,
            is_admin: false,
            is_moderator: true,
            approval_status: "approved",
            signup_order: 2,
            created_at: minutesAgo(2000),
          });
          parsed.passwords = { ...(parsed.passwords || {}), [modId]: "syroo123" };
          saveDemoStore(parsed);
        }
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  const initial = createInitialState();
  saveDemoStore(initial);
  return initial;
}

export function saveDemoStore(next: DemoStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function subscribeDemoStore(listener: () => void): () => void {
  const onEvent = () => listener();
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === STORAGE_KEY || e.key === SESSION_KEY) {
      listener();
    }
  };
  window.addEventListener(CHANGE_EVENT, onEvent);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onEvent);
    window.removeEventListener("storage", onStorage);
  };
}

export function getDemoSessionUserId(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function setDemoSessionUserId(uid: string | null): void {
  try {
    if (uid) {
      sessionStorage.setItem(SESSION_KEY, uid);
      localStorage.setItem(SESSION_KEY, uid);
    } else {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
    }
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // ignore
  }
}

export function demoSignIn(identifier: string, password: string): { profile?: UserProfile; error?: string } {
  const store = loadDemoStore();
  const clean = identifier.trim().replace(/^@+/, "").toLowerCase();
  const found = store.profiles.find(
    (p) => p.username.toLowerCase() === clean || p.email.toLowerCase() === clean
  );
  if (!found) {
    return { error: "Invalid username or password." };
  }
  const expected = store.passwords[found.id];
  if (expected && expected !== password) {
    return { error: "Invalid username or password." };
  }
  setDemoSessionUserId(found.id);
  if (!store.onlineUserIds.includes(found.id)) {
    store.onlineUserIds = [...store.onlineUserIds, found.id];
    saveDemoStore(store);
  }
  return { profile: found };
}

export function demoSignUp(input: {
  full_name: string;
  username: string;
  email: string;
  password: string;
  avatar_url?: string | null;
}): { profile?: UserProfile; error?: string } {
  const store = loadDemoStore();
  const cleanUser = input.username.trim().replace(/^@+/, "").toLowerCase();
  const cleanEmail = input.email.trim().toLowerCase();
  if (store.profiles.some((p) => p.username.toLowerCase() === cleanUser)) {
    return { error: "That username is already taken." };
  }
  if (store.profiles.some((p) => p.email.toLowerCase() === cleanEmail)) {
    return { error: "An account with that email already exists." };
  }

  const isFirst = store.profiles.length === 0;
  const newProfile: UserProfile = {
    id: crypto.randomUUID(),
    username: cleanUser,
    full_name: input.full_name.trim(),
    email: cleanEmail,
    avatar_url: input.avatar_url || null,
    is_admin: isFirst,
    approval_status: isFirst ? "approved" : "pending",
    signup_order: store.profiles.length + 1,
    created_at: new Date().toISOString(),
  };

  store.profiles = [...store.profiles, newProfile];
  store.passwords[newProfile.id] = input.password;
  saveDemoStore(store);
  setDemoSessionUserId(newProfile.id);
  return { profile: newProfile };
}

export function demoSetApprovalStatus(targetId: string, status: ApprovalStatus): UserProfile | null {
  const store = loadDemoStore();
  let updated: UserProfile | null = null;
  store.profiles = store.profiles.map((p) => {
    if (p.id === targetId && !p.is_admin) {
      updated = { ...p, approval_status: status, updated_at: new Date().toISOString() };
      return updated;
    }
    return p;
  });
  saveDemoStore(store);
  return updated;
}

export function demoSetModeratorStatus(targetId: string, isModerator: boolean): UserProfile | null {
  const store = loadDemoStore();
  let updated: UserProfile | null = null;
  store.profiles = store.profiles.map((p) => {
    if (p.id === targetId && !p.is_admin) {
      updated = {
        ...p,
        is_moderator: isModerator,
        approval_status: isModerator ? "approved" : p.approval_status,
        updated_at: new Date().toISOString(),
      };
      return updated;
    }
    return p;
  });
  saveDemoStore(store);
  return updated;
}

export function demoCreateOrGetDm(currentUserId: string, targetUserId: string): ConversationRow | null {
  const dmKey = buildDmKey(currentUserId, targetUserId);
  if (!dmKey) return null;
  const store = loadDemoStore();
  const existing = store.conversations.find((c) => c.type === "dm" && c.dm_key === dmKey);
  if (existing) return existing;

  const now = new Date().toISOString();
  const conv: ConversationRow = {
    id: crypto.randomUUID(),
    type: "dm",
    name: null,
    description: null,
    avatar_url: null,
    created_by: currentUserId,
    dm_key: dmKey,
    created_at: now,
    updated_at: now,
  };
  store.conversations = [conv, ...store.conversations];
  store.conversationMembers = [
    ...store.conversationMembers,
    { conversation_id: conv.id, user_id: currentUserId, role: "owner", joined_at: now },
    { conversation_id: conv.id, user_id: targetUserId, role: "member", joined_at: now },
  ];
  saveDemoStore(store);
  return conv;
}

export function demoCreateGroup(
  currentUserId: string,
  name: string,
  description: string | null,
  memberIds: string[]
): ConversationRow {
  const store = loadDemoStore();
  const now = new Date().toISOString();
  const conv: ConversationRow = {
    id: crypto.randomUUID(),
    type: "group",
    name: name.trim(),
    description: description?.trim() || null,
    avatar_url: null,
    created_by: currentUserId,
    dm_key: null,
    created_at: now,
    updated_at: now,
  };
  const uniqueMembers = Array.from(new Set(memberIds.filter((id) => id !== currentUserId)));
  store.conversations = [conv, ...store.conversations];
  store.conversationMembers = [
    ...store.conversationMembers,
    { conversation_id: conv.id, user_id: currentUserId, role: "owner", joined_at: now },
    ...uniqueMembers.map((uid) => ({
      conversation_id: conv.id,
      user_id: uid,
      role: "member" as const,
      joined_at: now,
    })),
  ];
  saveDemoStore(store);
  return conv;
}

export function demoAddGroupMember(conversationId: string, userId: string): void {
  const store = loadDemoStore();
  const exists = store.conversationMembers.some(
    (m) => m.conversation_id === conversationId && m.user_id === userId
  );
  if (!exists) {
    store.conversationMembers = [
      ...store.conversationMembers,
      {
        conversation_id: conversationId,
        user_id: userId,
        role: "member",
        joined_at: new Date().toISOString(),
      },
    ];
    saveDemoStore(store);
  }
}

export function demoRemoveGroupMember(conversationId: string, userId: string): void {
  const store = loadDemoStore();
  store.conversationMembers = store.conversationMembers.filter(
    (m) => !(m.conversation_id === conversationId && m.user_id === userId)
  );
  saveDemoStore(store);
}

export function demoInsertMessage(msg: Message): Message {
  const store = loadDemoStore();
  store.messages = [...store.messages, msg];
  if (msg.conversation_id) {
    store.conversations = store.conversations.map((c) =>
      c.id === msg.conversation_id ? { ...c, updated_at: msg.created_at } : c
    );
  }
  saveDemoStore(store);
  return msg;
}

export function demoMarkConversationSeen(receipt: DemoReadReceipt): void {
  const store = loadDemoStore();
  const idx = store.readReceipts.findIndex(
    (r) => r.conversation_key === receipt.conversation_key && r.user_id === receipt.user_id
  );
  if (idx >= 0) {
    const existing = store.readReceipts[idx];
    if (
      existing.last_seen_message_id === receipt.last_seen_message_id &&
      existing.last_seen_created_at === receipt.last_seen_created_at
    ) {
      return;
    }
    store.readReceipts[idx] = receipt;
  } else {
    store.readReceipts = [...store.readReceipts, receipt];
  }
  saveDemoStore(store);
}

export function demoGetCallLogs(userId: string): CallLogRow[] {
  const store = loadDemoStore();
  const list = Array.isArray(store.callLogs) ? store.callLogs : [];
  return list
    .filter((c) => c.caller_id === userId || c.callee_id === userId)
    .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime());
}

export function demoUpsertCallLog(log: CallLogRow): CallLogRow {
  const store = loadDemoStore();
  const list = Array.isArray(store.callLogs) ? [...store.callLogs] : [];
  const idx = list.findIndex((c) => c.id === log.id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...log };
  } else {
    list.unshift(log);
  }
  store.callLogs = list.slice(0, 200);
  saveDemoStore(store);
  return log;
}

export function demoUpdateCallLog(id: string, patch: Partial<CallLogRow>): CallLogRow | null {
  const store = loadDemoStore();
  const list = Array.isArray(store.callLogs) ? [...store.callLogs] : [];
  const idx = list.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  const existing = list[idx];
  const hasChange = Object.entries(patch).some(
    ([k, v]) => existing[k as keyof CallLogRow] !== v
  );
  if (!hasChange) return existing;
  const updated: CallLogRow = { ...existing, ...patch, updated_at: new Date().toISOString() };
  list[idx] = updated;
  store.callLogs = list;
  saveDemoStore(store);
  return updated;
}

export function demoDeleteCallLog(id: string): void {
  const store = loadDemoStore();
  const list = Array.isArray(store.callLogs) ? store.callLogs : [];
  store.callLogs = list.filter((c) => c.id !== id);
  saveDemoStore(store);
}
