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

export function isApprovedProfile(profile: UserProfile | null | undefined): boolean {
  if (!profile) return false;
  if (profile.is_admin) return true;
  return (profile.approval_status ?? "approved") === "approved";
}

export function isPendingProfile(profile: UserProfile | null | undefined): boolean {
  if (!profile || profile.is_admin) return false;
  return profile.approval_status === "pending";
}

export function isRejectedProfile(profile: UserProfile | null | undefined): boolean {
  if (!profile || profile.is_admin) return false;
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
