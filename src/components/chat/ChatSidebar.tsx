import { useEffect, useMemo, useState } from "react";
import {
  Globe,
  Users,
  Search,
  MessageSquarePlus,
  UserPlus,
  Phone,
  Bell,
  X,
} from "lucide-react";
import { UserAvatar } from "./UserAvatar";
import type { ConversationFilter, ConversationItem, UserProfile } from "./types";
import { filterAndSortConversations, GLOBAL_CONVERSATION_ID } from "@/lib/chatLogic";
import {
  dismissNotificationBanner,
  getNotificationPermission,
  isNotificationBannerDismissed,
  requestNotificationPermission,
  showAppNotification,
  type NotificationPermissionState,
} from "@/lib/notifications";

interface ChatSidebarProps {
  currentUser: UserProfile;
  conversations: ConversationItem[];
  activeConversationId: string;
  openConversationId: string | null;
  onSelectConversation: (conversationId: string) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  filter: ConversationFilter;
  onFilterChange: (f: ConversationFilter) => void;
  onlineUserIds: Set<string>;
  visibleMembers: UserProfile[];
  pendingApprovalsCount: number;
  missedCallCount?: number;
  mobileTab: "chats" | "people";
  onMobileTabChange: (tab: "chats" | "people") => void;
  onOpenNewDm: () => void;
  onOpenNewGroup: () => void;
  onOpenCallHistory?: () => void;
  onStartDirectChat: (member: UserProfile) => void;
  onOpenProfileCard: (member: UserProfile) => void;
  onLogout: () => void;
}

const formatRelativeTime = (iso?: string | null): string => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 60_000) return "now";
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
};

type UnifiedFilter = ConversationFilter | "people";

export const ChatSidebar = ({
  currentUser,
  conversations,
  activeConversationId,
  openConversationId,
  onSelectConversation,
  searchQuery,
  onSearchQueryChange,
  filter,
  onFilterChange,
  onlineUserIds,
  visibleMembers,
  missedCallCount = 0,
  mobileTab,
  onMobileTabChange,
  onOpenNewDm,
  onOpenNewGroup,
  onOpenCallHistory,
  onStartDirectChat,
  onOpenProfileCard,
}: ChatSidebarProps) => {
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const [notifBannerDismissed, setNotifBannerDismissed] = useState<boolean>(() =>
    isNotificationBannerDismissed()
  );

  const activeTab: UnifiedFilter = mobileTab === "people" ? "people" : filter;

  const handleSelectTab = (tab: UnifiedFilter) => {
    if (tab === "people") {
      onMobileTabChange("people");
    } else {
      onMobileTabChange("chats");
      onFilterChange(tab);
    }
  };

  useEffect(() => {
    const sync = () => setNotifPerm(getNotificationPermission());
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  const handleEnableNotifications = async () => {
    const res = await requestNotificationPermission();
    setNotifPerm(res);
    if (res === "granted") {
      showAppNotification(
        {
          title: "Syroo Notifications Enabled",
          body: "You will be alerted for incoming calls and messages.",
          tag: "syroo-notif-enabled",
        },
        true
      );
    }
  };

  const handleDismissNotifBanner = () => {
    dismissNotificationBanner();
    setNotifBannerDismissed(true);
  };

  const filteredConversations = useMemo(
    () => filterAndSortConversations(conversations, filter, searchQuery),
    [conversations, filter, searchQuery]
  );

  const filteredPeople = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@+/, "");
    const list = visibleMembers.filter((m) => m.id !== currentUser.id);
    const matched = q
      ? list.filter(
          (m) =>
            m.full_name.toLowerCase().includes(q) ||
            m.username.toLowerCase().includes(q)
        )
      : list;
    return [...matched].sort((a, b) => {
      const aOnline = onlineUserIds.has(a.id) ? 1 : 0;
      const bOnline = onlineUserIds.has(b.id) ? 1 : 0;
      if (aOnline !== bOnline) return bOnline - aOnline;
      return a.full_name.localeCompare(b.full_name);
    });
  }, [visibleMembers, currentUser.id, searchQuery, onlineUserIds]);

  const totalOnlineCount = useMemo(
    () => visibleMembers.filter((m) => onlineUserIds.has(m.id)).length,
    [visibleMembers, onlineUserIds]
  );

  return (
    <aside
      aria-label="Messages sidebar"
      className="flex flex-col w-full md:w-[310px] lg:w-[344px] shrink-0 h-full bg-[#050505] md:border-r border-white/[0.08] select-none"
    >
      {/* Clean Focused Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-white/[0.08] shrink-0">
        <div className="min-w-0">
          <h1 className="font-syne text-base font-bold tracking-tight text-white leading-none">
            Messages
          </h1>
          <p className="text-[11px] text-white/45 mt-1 tabular-nums">
            {totalOnlineCount} online
          </p>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {onOpenCallHistory && (
            <button
              type="button"
              data-testid="open-call-history-btn"
              onClick={onOpenCallHistory}
              title="Call history"
              aria-label={
                missedCallCount > 0
                  ? `Call history (${missedCallCount} missed)`
                  : "Call history"
              }
              className="relative h-9 w-9 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <Phone className="w-[17px] h-[17px]" />
              {missedCallCount > 0 && (
                <span
                  data-testid="missed-call-badge"
                  className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums"
                >
                  {missedCallCount > 99 ? "99+" : missedCallCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenNewDm}
            title="New message"
            aria-label="New message"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
          >
            <MessageSquarePlus className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={onOpenNewGroup}
            title="New group"
            aria-label="New group"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
          >
            <UserPlus className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {/* Search + Unified 4-Tab Filter (All · Direct · Groups · People) */}
      <div className="px-3 pt-3 pb-2.5 space-y-2.5 border-b border-white/[0.07] shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder={
              activeTab === "people"
                ? "Search people by @username..."
                : "Search chats or @username..."
            }
            className="w-full h-9 pl-9 pr-8 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/30 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/45 hover:text-white p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div
          className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07]"
          role="tablist"
          aria-label="Filter messages"
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "dm", label: "Direct" },
              { id: "group", label: "Groups" },
              { id: "people", label: "People" },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectTab(tab.id)}
                className={`h-7 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-white text-black font-semibold"
                    : "text-white/55 hover:text-white hover:bg-white/[0.06]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {notifPerm === "default" && !notifBannerDismissed && (
        <div
          data-testid="sidebar-notif-prompt"
          className="mx-3 mt-2.5 px-3 py-2 rounded-xl border border-white/12 bg-white/[0.04] flex items-center justify-between gap-2 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-3.5 h-3.5 text-white shrink-0" />
            <span className="text-[11px] text-white/80 truncate">
              Enable call &amp; message alerts
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="sidebar-allow-notif-btn"
              onClick={() => void handleEnableNotifications()}
              className="h-6 px-2.5 rounded-lg bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 transition-colors whitespace-nowrap"
            >
              Allow
            </button>
            <button
              type="button"
              onClick={handleDismissNotifBanner}
              aria-label="Dismiss notification prompt"
              className="h-6 w-6 rounded-lg flex items-center justify-center text-white/45 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Scrollable List: Conversations OR People Directory (identical on desktop & mobile) */}
      <div className="flex-1 overflow-y-auto px-2 py-2 pb-16 md:pb-2 space-y-0.5">
        {activeTab === "people" ? (
          <div className="space-y-0.5">
            {filteredPeople.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-white/45">
                No members match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredPeople.map((member) => {
                const isOnline = onlineUserIds.has(member.id);
                return (
                  <div
                    key={member.id}
                    className="flex items-center gap-3 px-2.5 py-2.5 rounded-xl hover:bg-white/[0.06] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfileCard(member)}
                      className="relative shrink-0"
                    >
                      <UserAvatar
                        name={member.full_name}
                        avatarUrl={member.avatar_url}
                        size="md"
                      />
                      {isOnline && (
                        <span
                          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#22c55e] ring-2 ring-[#050505]"
                          title="Online"
                        />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartDirectChat(member)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-medium text-white truncate">
                          {member.full_name}
                        </span>
                        {member.is_admin && (
                          <span className="text-[11px] text-white/45">· Admin</span>
                        )}
                      </div>
                      <p className="text-xs text-white/45 truncate">
                        @{member.username} · {isOnline ? "Online" : "Offline"}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartDirectChat(member)}
                      className="h-8 px-3 rounded-lg bg-white text-black text-xs font-semibold hover:bg-white/90 transition-colors shrink-0"
                    >
                      Message
                    </button>
                  </div>
                );
              })
            )}
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="px-4 py-12 text-center space-y-3">
            <p className="text-sm text-white/50">
              {searchQuery
                ? `No conversations matching "${searchQuery}".`
                : filter === "dm"
                ? "No direct messages yet."
                : filter === "group"
                ? "No groups yet."
                : "No conversations yet."}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenNewDm}
                className="h-9 px-3.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-white/90 transition-colors"
              >
                New Chat
              </button>
              <button
                type="button"
                onClick={onOpenNewGroup}
                className="h-9 px-3.5 rounded-lg bg-white/[0.08] text-white text-xs font-medium hover:bg-white/[0.14] transition-colors"
              >
                New Group
              </button>
            </div>
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const isOpen = conv.id === openConversationId;
            const isSelectedDesktop =
              conv.id === activeConversationId && openConversationId !== null;
            const showUnreadBadge = conv.unreadCount > 0 && !isOpen;
            const isGlobal = conv.id === GLOBAL_CONVERSATION_ID || conv.type === "global";
            const isPartnerOnline =
              conv.type === "dm" && conv.partner ? onlineUserIds.has(conv.partner.id) : false;

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelectConversation(conv.id)}
                className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition-colors min-h-[60px] ${
                  isSelectedDesktop
                    ? "bg-white/[0.11] text-white"
                    : "text-white/85 hover:bg-white/[0.05]"
                }`}
              >
                <div className="relative shrink-0">
                  {isGlobal ? (
                    <div className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                      <Globe className="w-5 h-5" />
                    </div>
                  ) : conv.type === "group" ? (
                    <div className="w-11 h-11 rounded-full bg-white/[0.1] border border-white/15 text-white flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                  ) : (
                    <UserAvatar
                      name={conv.partner?.full_name || conv.title}
                      avatarUrl={conv.partner?.avatar_url || conv.avatarUrl}
                      size="lg"
                    />
                  )}
                  {isPartnerOnline && (
                    <span
                      className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#22c55e] ring-2 ring-[#050505]"
                      title="Online"
                    />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-white truncate">
                      {conv.title}
                    </span>
                    {conv.lastMessageAt && (
                      <span
                        className={`text-[11px] shrink-0 tabular-nums ${
                          showUnreadBadge ? "text-red-400 font-semibold" : "text-white/40"
                        }`}
                      >
                        {formatRelativeTime(conv.lastMessageAt)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p
                      className={`text-xs truncate ${
                        conv.typingLabel
                          ? "text-white font-medium italic"
                          : showUnreadBadge
                          ? "text-white/80 font-medium"
                          : "text-white/50"
                      }`}
                    >
                      {conv.typingLabel ||
                        conv.lastMessagePreview ||
                        (isGlobal
                          ? `${totalOnlineCount} online · Global room`
                          : conv.type === "dm" && conv.partner
                          ? `@${conv.partner.username}`
                          : `${conv.memberIds.length} members`)}
                    </p>
                    {showUnreadBadge && (
                      <div className="flex items-center gap-1 shrink-0">
                        {conv.hasUnreadMention && (
                          <span
                            data-testid={`unread-mention-badge-${conv.id}`}
                            aria-label="You were mentioned"
                            className="w-[20px] h-[20px] rounded-full bg-white text-black text-[11px] font-bold flex items-center justify-center shrink-0"
                          >
                            @
                          </span>
                        )}
                        <span
                          data-testid={`unread-badge-${conv.id}`}
                          aria-label={`${conv.unreadCount} unread messages`}
                          className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums shadow-sm"
                        >
                          {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
