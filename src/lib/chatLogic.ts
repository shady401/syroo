import type { UserProfile, ConversationItem, ConversationFilter } from "@/components/chat/types";

export const GLOBAL_CONVERSATION_ID = "global";

export function normalizeUsername(input: string): string {
  return input.trim().replace(/^@+/, "").toLowerCase();
}

export function buildDmKey(userIdA: string, userIdB: string): string | null {
  const a = userIdA.trim();
  const b = userIdB.trim();
  if (!a || !b || a === b) return null;
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function isModeratorProfile(profile: UserProfile | null | undefined): boolean {
  return Boolean(profile?.is_moderator && !profile?.is_admin);
}

export function isStaffProfile(profile: UserProfile | null | undefined): boolean {
  return Boolean(profile?.is_admin || profile?.is_moderator);
}

export function getProfileRoleLabel(profile: UserProfile | null | undefined): string {
  if (!profile) return "Member";
  if (profile.is_admin) return "Founder (Admin)";
  if (profile.is_moderator) return "Moderator";
  return "Member";
}

export function isApprovedProfile(profile: UserProfile | null | undefined): boolean {
  if (!profile) return false;
  if (profile.is_admin || profile.is_moderator) return true;
  return (profile.approval_status ?? "approved") === "approved";
}

export function isPendingProfile(profile: UserProfile | null | undefined): boolean {
  if (!profile || profile.is_admin || profile.is_moderator) return false;
  return profile.approval_status === "pending";
}

export function isRejectedProfile(profile: UserProfile | null | undefined): boolean {
  if (!profile || profile.is_admin || profile.is_moderator) return false;
  return profile.approval_status === "rejected";
}

/**
 * Returns all approved members visible in chat directories, presence lists, and seen-by popups.
 * The 1st signed-up admin is ALWAYS visible to every user (no ghost hiding).
 */
export function filterVisibleChatMembers(members: UserProfile[]): UserProfile[] {
  return members.filter((m) => isApprovedProfile(m));
}

export function validateGroupCreation(
  rawName: string,
  memberIds: string[],
  currentUserId: string
): { valid: true; name: string; memberIds: string[] } | { valid: false; error: string } {
  const name = rawName.trim();
  if (name.length < 2) {
    return { valid: false, error: "Group name must be at least 2 characters." };
  }
  if (name.length > 50) {
    return { valid: false, error: "Group name must be 50 characters or fewer." };
  }
  const uniqueOthers = Array.from(
    new Set(memberIds.map((id) => id.trim()).filter((id) => id && id !== currentUserId))
  );
  if (uniqueOthers.length === 0) {
    return { valid: false, error: "Select at least one member to create a group." };
  }
  return { valid: true, name, memberIds: uniqueOthers };
}

export function filterAndSortConversations(
  conversations: ConversationItem[],
  filter: ConversationFilter,
  query: string
): ConversationItem[] {
  const q = query.trim().toLowerCase().replace(/^@+/, "");

  const filtered = conversations.filter((conv) => {
    if (filter === "dm" && conv.type !== "dm") return false;
    if (filter === "group" && conv.type !== "group") return false;

    if (!q) return true;
    const haystacks = [
      conv.title,
      conv.subtitle || "",
      conv.partner?.username || "",
      conv.partner?.full_name || "",
      conv.lastMessagePreview || "",
    ];
    return haystacks.some((h) => h.toLowerCase().includes(q));
  });

  return [...filtered].sort((a, b) => {
    if (a.type === "global" && b.type !== "global") return -1;
    if (b.type === "global" && a.type !== "global") return 1;
    const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
    const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
    if (aTime !== bTime) return bTime - aTime;
    return a.title.localeCompare(b.title);
  });
}

export function isAiComingSoonTrigger(text: string): boolean {
  const trimmed = text.trim();
  return /^@ai(?:-image)?(?:\s|$)/i.test(trimmed) || /@ai(?:-image)?\b/i.test(trimmed);
}

export function getConversationKey(conversationId?: string | null): string {
  return conversationId || GLOBAL_CONVERSATION_ID;
}

/**
 * Returns the conversation ID currently open and visible to the user, or null
 * when on mobile viewing the chats list (so unread badges still show like WhatsApp).
 */
export function getOpenConversationId(
  activeConversationId: string,
  isDesktop: boolean,
  mobileView: "list" | "chat"
): string | null {
  if (isDesktop) return activeConversationId;
  return mobileView === "chat" ? activeConversationId : null;
}

export interface UnreadCountMessageLike {
  sender_id: string;
  conversation_id?: string | null;
  created_at: string;
}

/**
 * Computes WhatsApp-style unread counts per conversation:
 * - Messages sent by the current user never count as unread.
 * - The currently open conversation always has 0 unread messages.
 * - Any message from another user newer than lastSeenByConv[convKey] increments unread count.
 */
export function computeUnreadCounts(
  messages: UnreadCountMessageLike[],
  currentUserId: string,
  lastSeenByConv: Record<string, number>,
  openConversationId: string | null
): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const msg of messages) {
    if (!msg || msg.sender_id === currentUserId) continue;
    const convKey = getConversationKey(msg.conversation_id);
    if (openConversationId && convKey === openConversationId) continue;

    const msgMs = new Date(msg.created_at).getTime();
    if (Number.isNaN(msgMs)) continue;

    const seenMs = lastSeenByConv[convKey] ?? 0;
    if (msgMs > seenMs) {
      counts[convKey] = (counts[convKey] || 0) + 1;
    }
  }

  return counts;
}

/**
 * Resolves the member list to display in the header online/presence dropdown
 * for Global Chat, Private DM, and Group Chat.
 */
export function getConversationMembers(
  conversation: ConversationItem | undefined,
  visibleMembers: UserProfile[],
  profilesMap: Record<string, UserProfile>,
  currentUser: UserProfile
): UserProfile[] {
  if (!conversation || conversation.type === "global") {
    return visibleMembers;
  }

  const resolved: UserProfile[] = [];
  const seen = new Set<string>();

  const addProfile = (p?: UserProfile | null) => {
    if (!p || seen.has(p.id)) return;
    seen.add(p.id);
    resolved.push(p);
  };

  if (conversation.type === "dm") {
    if (conversation.partner) addProfile(conversation.partner);
    for (const id of conversation.memberIds) {
      addProfile(profilesMap[id] || visibleMembers.find((m) => m.id === id));
    }
    addProfile(currentUser);
    return resolved;
  }

  // Group chat
  for (const id of conversation.memberIds) {
    addProfile(profilesMap[id] || visibleMembers.find((m) => m.id === id));
  }
  return resolved;
}

export interface TypingPresenceEntry {
  id: string;
  name: string;
  conversationId: string | null;
}

/**
 * Strictly isolates typing indicators to the currently open conversation and its members.
 * Prevents someone typing in Global Chat from appearing in Private DMs or Groups (and vice versa).
 */
export function filterTypingUsersForConversation(
  entries: TypingPresenceEntry[],
  params: {
    activeConversationId: string;
    openConversationId: string | null;
    currentUserId: string;
    allowedMemberIds: Set<string>;
  }
): Array<{ id: string; name: string }> {
  if (!params.openConversationId || params.openConversationId !== params.activeConversationId) {
    return [];
  }
  const seen = new Set<string>();
  const result: Array<{ id: string; name: string }> = [];
  for (const entry of entries) {
    if (!entry?.id || entry.id === params.currentUserId) continue;
    if (!entry.conversationId || entry.conversationId !== params.activeConversationId) continue;
    if (!params.allowedMemberIds.has(entry.id)) continue;
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    result.push({ id: entry.id, name: entry.name });
  }
  return result;
}

export interface ConversationReadReceipt {
  conversation_key: string;
  user_id: string;
  last_seen_message_id: string | null;
  last_seen_created_at: string;
  seen_at: string;
}

export interface SeenMessageLike {
  id: string;
  sender_id: string;
  created_at: string;
  file_type?: string | null;
  conversation_id?: string | null;
}

export interface SeenAvatarEntry {
  userId: string;
  profile?: UserProfile;
  seenAt: string;
}

/**
 * Computes which message in the active conversation displays each member's "seen" avatar.
 * Strictly scoped to receipts matching activeConversationId AND users who are members of that chat.
 */
export function computeSeenAvatarsForConversation(params: {
  conversationId: string;
  messages: SeenMessageLike[];
  readReceiptsForConv: Record<string, ConversationReadReceipt> | undefined;
  currentUserId: string;
  allowedMemberIds: Set<string>;
  profilesMap: Record<string, UserProfile>;
  hiddenToVisibleId?: Map<string, string>;
}): Record<string, SeenAvatarEntry[]> {
  const map: Record<string, SeenAvatarEntry[]> = {};
  if (!params.readReceiptsForConv || params.messages.length === 0) return map;

  const msgById = new Map<string, SeenMessageLike>();
  for (const m of params.messages) {
    msgById.set(m.id, m);
  }

  Object.values(params.readReceiptsForConv).forEach((receipt) => {
    if (!receipt?.user_id) return;
    if (receipt.conversation_key !== params.conversationId) return;
    if (receipt.user_id === params.currentUserId) return;
    if (!params.allowedMemberIds.has(receipt.user_id)) return;
    if (!receipt.last_seen_message_id && !receipt.last_seen_created_at) return;

    let targetMsg: SeenMessageLike | undefined = receipt.last_seen_message_id
      ? msgById.get(receipt.last_seen_message_id)
      : undefined;

    if (!targetMsg && receipt.last_seen_created_at) {
      const receiptTs = new Date(receipt.last_seen_created_at).getTime();
      if (!Number.isNaN(receiptTs)) {
        for (let i = params.messages.length - 1; i >= 0; i--) {
          const m = params.messages[i];
          if (m.id.startsWith("optimistic-") || m.file_type === "ai" || m.file_type === "ai-image") {
            continue;
          }
          const msgTs = new Date(m.created_at).getTime();
          if (!Number.isNaN(msgTs) && msgTs <= receiptTs) {
            targetMsg = m;
            break;
          }
        }
      }
    }

    if (!targetMsg) return;

    const renderedId = params.hiddenToVisibleId?.get(targetMsg.id) || targetMsg.id;
    const renderedMsg = msgById.get(renderedId) || targetMsg;

    if (renderedMsg.sender_id === receipt.user_id) return;

    if (!map[renderedMsg.id]) map[renderedMsg.id] = [];
    map[renderedMsg.id].push({
      userId: receipt.user_id,
      profile: params.profilesMap[receipt.user_id],
      seenAt: receipt.seen_at,
    });
  });

  return map;
}

/**
 * Returns all members of the active conversation who have seen a specific message.
 * Never leaks read receipts from other conversations or non-members.
 */
export function getSeenUsersForConversationMessage(params: {
  conversationId: string;
  msg: SeenMessageLike;
  readReceiptsForConv: Record<string, ConversationReadReceipt> | undefined;
  allowedMemberIds: Set<string>;
  profilesMap: Record<string, UserProfile>;
}): SeenAvatarEntry[] {
  if (!params.readReceiptsForConv) return [];
  const msgTs = new Date(params.msg.created_at).getTime();
  const list: SeenAvatarEntry[] = [];

  Object.values(params.readReceiptsForConv).forEach((receipt) => {
    if (!receipt?.user_id) return;
    if (receipt.conversation_key !== params.conversationId) return;
    if (receipt.user_id === params.msg.sender_id) return;
    if (!params.allowedMemberIds.has(receipt.user_id)) return;
    if (!receipt.last_seen_message_id && !receipt.last_seen_created_at) return;

    const receiptTs = new Date(receipt.last_seen_created_at).getTime();
    if (
      receipt.last_seen_message_id === params.msg.id ||
      (!Number.isNaN(receiptTs) && !Number.isNaN(msgTs) && receiptTs >= msgTs)
    ) {
      list.push({
        userId: receipt.user_id,
        profile: params.profilesMap[receipt.user_id],
        seenAt: receipt.seen_at,
      });
    }
  });

  return list.sort((a, b) => new Date(b.seenAt).getTime() - new Date(a.seenAt).getTime());
}

export interface MentionMatch {
  query: string;
  start: number;
  end: number;
}

/**
 * Extracts an active WhatsApp-style `@query` immediately before the cursor.
 * Ignores email addresses (e.g. `alex@syroo.app`) by requiring start-of-string or whitespace before `@`.
 */
export function extractMentionQuery(text: string, cursorPos: number): MentionMatch | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length));
  const before = text.slice(0, safeCursor);
  const match = before.match(/(^|[\s(])@([a-zA-Z0-9_]*)$/);
  if (!match) return null;
  const prefixLen = match[1].length;
  const start = before.length - match[0].length + prefixLen;
  return {
    query: match[2],
    start,
    end: safeCursor,
  };
}

export interface MentionCandidate {
  id: string;
  type: "all" | "user";
  handle: string;
  label: string;
  subtitle: string;
  avatarUrl?: string | null;
  isAdmin?: boolean;
  isOnline?: boolean;
}

/**
 * Builds filtered WhatsApp-style mention candidates for the active conversation.
 * Includes `@all` in Global Chat and Group Chats, plus conversation members matching the query.
 */
export function getMentionCandidates(params: {
  query: string;
  conversationType: "global" | "dm" | "group";
  members: UserProfile[];
  currentUserId: string;
  onlineUserIds?: Set<string>;
}): MentionCandidate[] {
  const q = params.query.trim().toLowerCase();
  const candidates: MentionCandidate[] = [];

  const otherMembers = params.members.filter((m) => m.id !== params.currentUserId);

  // Include @all in Global and Group chats
  if (
    params.conversationType !== "dm" &&
    (!q || "all".startsWith(q) || "everyone".startsWith(q))
  ) {
    candidates.push({
      id: "__mention_all__",
      type: "all",
      handle: "all",
      label: "All members",
      subtitle: `Notify everyone (${params.members.length} ${params.members.length === 1 ? "member" : "members"})`,
    });
  }

  for (const member of otherMembers) {
    const uname = (member.username || "").toLowerCase();
    const fname = (member.full_name || "").toLowerCase();
    if (!q || uname.includes(q) || fname.includes(q)) {
      candidates.push({
        id: member.id,
        type: "user",
        handle: member.username,
        label: member.full_name || member.username,
        subtitle: `@${member.username}`,
        avatarUrl: member.avatar_url,
        isAdmin: member.is_admin,
        isOnline: params.onlineUserIds?.has(member.id) ?? false,
      });
    }
  }

  return candidates;
}

export function applyMentionSelection(
  text: string,
  match: MentionMatch,
  handle: string
): { nextText: string; nextCursor: number } {
  const inserted = `@${handle} `;
  const before = text.slice(0, match.start);
  const after = text.slice(match.end).replace(/^\s+/, "");
  const nextText = `${before}${inserted}${after}`;
  return {
    nextText,
    nextCursor: before.length + inserted.length,
  };
}

export interface MentionSegment {
  type: "text" | "mention";
  value: string;
  handle?: string;
}

/**
 * Splits a plain text string into text and `@mention` segments while preserving email addresses untouched.
 */
export function parseMessageMentions(text: string): MentionSegment[] {
  if (!text || !text.includes("@")) return [{ type: "text", value: text }];
  const segments: MentionSegment[] = [];
  const regex = /(^|[\s(])(@(?:all|ai-image|ai|[a-zA-Z0-9_]{2,24}))\b/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const leading = match[1];
    const token = match[2];
    const tokenStart = match.index + leading.length;
    if (tokenStart > lastIdx) {
      segments.push({ type: "text", value: text.slice(lastIdx, tokenStart) });
    }
    segments.push({
      type: "mention",
      value: token,
      handle: token.slice(1).toLowerCase(),
    });
    lastIdx = tokenStart + token.length;
  }

  if (lastIdx < text.length) {
    segments.push({ type: "text", value: text.slice(lastIdx) });
  }
  return segments;
}

/**
 * Computes which closed conversations contain at least one unread message from someone else
 * that explicitly mentions `@currentUsername` or `@all`.
 */
export function computeUnreadMentionByConv(
  messages: Array<{
    sender_id: string;
    content?: string | null;
    created_at: string;
    conversation_id?: string | null;
  }>,
  currentUserId: string,
  currentUsername: string,
  lastSeenByConv: Record<string, number>,
  openConversationId: string | null
): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  const myHandle = normalizeUsername(currentUsername);

  for (const msg of messages) {
    if (!msg.content || msg.sender_id === currentUserId) continue;
    const convKey = getConversationKey(msg.conversation_id);
    if (openConversationId && convKey === openConversationId) continue;
    if (result[convKey]) continue;

    const msgTs = new Date(msg.created_at).getTime();
    if (Number.isNaN(msgTs)) continue;
    const seenTs = lastSeenByConv[convKey] ?? 0;
    if (msgTs <= seenTs) continue;

    const segments = parseMessageMentions(msg.content);
    const mentionsMeOrAll = segments.some(
      (s) =>
        s.type === "mention" &&
        (s.handle === "all" || (myHandle.length > 0 && s.handle === myHandle))
    );
    if (mentionsMeOrAll) {
      result[convKey] = true;
    }
  }

  return result;
}

/**
 * Maps each conversation ID to strictly member-verified typing users inside THAT conversation only.
 * Prevents typing from ever leaking into other chats in the sidebar list.
 */
export function getTypingUsersByConversation(
  entries: TypingPresenceEntry[],
  conversations: Array<{ id: string; memberIds: string[] }>,
  currentUserId: string
): Record<string, Array<{ id: string; name: string }>> {
  const membersByConv = new Map<string, Set<string>>();
  for (const conv of conversations) {
    membersByConv.set(conv.id, new Set(conv.memberIds));
  }

  const byConv: Record<string, Array<{ id: string; name: string }>> = {};
  const seenPerConv = new Map<string, Set<string>>();

  for (const entry of entries) {
    if (!entry?.id || !entry.conversationId || entry.id === currentUserId) continue;
    const allowed = membersByConv.get(entry.conversationId);
    if (!allowed || !allowed.has(entry.id)) continue;

    if (!seenPerConv.has(entry.conversationId)) {
      seenPerConv.set(entry.conversationId, new Set());
    }
    const seen = seenPerConv.get(entry.conversationId)!;
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);

    if (!byConv[entry.conversationId]) byConv[entry.conversationId] = [];
    byConv[entry.conversationId].push({ id: entry.id, name: entry.name });
  }

  return byConv;
}



