import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Globe,
  Users,
  Search,
  MessageSquarePlus,
  UserPlus,
  Shield,
  Settings,
  LogOut,
  MessageSquare,
  Phone,
  Bell,
  X,
  Gamepad2,
  Compass,
  Clapperboard,
  Heart,
  Plus,
  PlusSquare,
} from "lucide-react";
import { UserAvatar } from "./UserAvatar";
import { SocialAvatar } from "@/components/social/SocialAvatar";
import { StoryViewerModal } from "@/components/social/StoryViewerModal";
import { useSocial } from "@/contexts/SocialContext";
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
  pendingApprovalsCount,
  missedCallCount = 0,
  mobileTab,
  onMobileTabChange,
  onOpenNewDm,
  onOpenNewGroup,
  onOpenCallHistory,
  onStartDirectChat,
  onOpenProfileCard,
  onLogout,
}: ChatSidebarProps) => {
  const navigate = useNavigate();
  const {
    storyGroups,
    profilesById,
    unreadNotifCount,
    openComposer,
  } = useSocial();
  const [storyAuthorId, setStoryAuthorId] = useState<string | null>(null);
  const myStoryGroup = storyGroups.find((g) => g.author_id === currentUser.id);
  const otherStoryGroups = storyGroups.filter((g) => g.author_id !== currentUser.id);
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const [notifBannerDismissed, setNotifBannerDismissed] = useState<boolean>(() =>
    isNotificationBannerDismissed()
  );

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

  const totalUnreadCount = useMemo(
    () =>
      conversations.reduce(
        (sum, conv) => sum + (conv.id === openConversationId ? 0 : conv.unreadCount || 0),
        0
      ),
    [conversations, openConversationId]
  );

  return (
    <aside
      aria-label="Conversations sidebar"
      className="flex flex-col w-full md:w-[320px] lg:w-[356px] shrink-0 h-full bg-[#050505] md:border-r border-white/10 select-none"
    >
      {/* Top Brand Header */}
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/syroo-logo.svg" alt="Syroo" className="w-7 h-7 rounded-lg shrink-0" />
          <div className="min-w-0">
            <h1 className="font-syne text-base font-bold tracking-tight text-white leading-none">
              Syroo
            </h1>
            <p
              title={`${totalOnlineCount} online · ${visibleMembers.length} members`}
              className="text-[11px] text-white/45 mt-0.5 tabular-nums truncate"
            >
              {totalOnlineCount} online
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            data-testid="sidebar-games-btn"
            onClick={() => navigate("/games")}
            title="Games Hub"
            aria-label="Open Games Hub"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors"
          >
            <Gamepad2 className="w-[16px] h-[16px]" />
          </button>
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
              className="relative h-8 w-8 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors"
            >
              <Phone className="w-[16px] h-[16px]" />
              {missedCallCount > 0 && (
                <span
                  data-testid="missed-call-badge"
                  className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums"
                >
                  {missedCallCount > 99 ? "99+" : missedCallCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenNewDm}
            title="New direct message"
            aria-label="New direct message"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors"
          >
            <MessageSquarePlus className="w-[17px] h-[17px]" />
          </button>
          <button
            type="button"
            onClick={onOpenNewGroup}
            title="Create group"
            aria-label="Create group"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors"
          >
            <UserPlus className="w-[17px] h-[17px]" />
          </button>
          {currentUser.is_admin && (
            <button
              type="button"
              onClick={() => navigate("/admin")}
              title="Open Admin Console"
              aria-label="Open Admin Console"
              className="relative h-8 px-2 ml-0.5 rounded-lg hidden md:flex items-center gap-1 text-xs font-medium text-white bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 transition-colors"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Admin</span>
              {pendingApprovalsCount > 0 && (
                <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-white text-black text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {pendingApprovalsCount}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Prominent Social Navigation + Live Stories Bar (Instagram-style right inside Syroo) */}
      <div className="px-3 pt-2.5 pb-2 border-b border-white/[0.08] shrink-0 space-y-2.5 bg-[#07070a]">
        <div className="grid grid-cols-5 gap-1">
          <button
            type="button"
            data-testid="sidebar-feed-pill"
            onClick={() => navigate("/social")}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] text-white/85 hover:text-white transition-colors min-w-0"
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-medium truncate">Feed</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/social?tab=reels")}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] text-white/85 hover:text-white transition-colors min-w-0"
          >
            <Clapperboard className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-medium truncate">Reels</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/social?tab=explore")}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] text-white/85 hover:text-white transition-colors min-w-0"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-medium truncate">Explore</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/social?tab=activity")}
            className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] text-white/85 hover:text-white transition-colors min-w-0"
          >
            <div className="relative">
              <Heart className="w-4 h-4 shrink-0" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium truncate">Activity</span>
          </button>
          <button
            type="button"
            onClick={() => openComposer("post")}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg bg-white text-black hover:bg-zinc-200 transition-colors min-w-0"
          >
            <PlusSquare className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-semibold truncate">Post</span>
          </button>
        </div>

        {/* Compact Stories Row */}
        <div
          aria-label="Stories"
          className="flex items-center gap-3 overflow-x-auto pb-0.5 scrollbar-none"
        >
          <div className="flex flex-col items-center gap-1 shrink-0 w-12">
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  myStoryGroup ? setStoryAuthorId(currentUser.id) : openComposer("story")
                }
                aria-label={myStoryGroup ? "View your story" : "Add your story"}
                className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <SocialAvatar
                  profile={currentUser}
                  size="md"
                  storyState={myStoryGroup ? (myStoryGroup.hasUnseen ? "unseen" : "seen") : "none"}
                />
              </button>
              <button
                type="button"
                onClick={() => openComposer("story")}
                aria-label="Create new story"
                className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white text-black border border-[#07070a] flex items-center justify-center hover:bg-zinc-200"
              >
                <Plus className="w-2.5 h-2.5 stroke-[3]" />
              </button>
            </div>
            <span className="text-[9.5px] text-white/65 truncate max-w-full">Story</span>
          </div>

          {otherStoryGroups.map((group) => {
            const author = profilesById[group.author_id];
            if (!author) return null;
            return (
              <button
                key={group.author_id}
                type="button"
                onClick={() => setStoryAuthorId(group.author_id)}
                aria-label={`View ${author.username}'s story`}
                className="flex flex-col items-center gap-1 shrink-0 w-12 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-lg"
              >
                <SocialAvatar
                  profile={author}
                  size="md"
                  storyState={group.hasUnseen ? "unseen" : "seen"}
                />
                <span
                  className={`text-[9.5px] truncate max-w-full ${
                    group.hasUnseen ? "text-white font-medium" : "text-white/45"
                  }`}
                >
                  {author.username.split("_")[0]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search + Segmented Filter */}
      <div className="px-3 pt-2.5 pb-2 space-y-2 border-b border-white/[0.07] shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder={
              mobileTab === "people"
                ? "Search members by @username..."
                : "Search chats, groups, or @username..."
            }
            className="w-full h-10 md:h-9 pl-9 pr-8 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/30 transition-colors"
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

        {/* Filter tabs — visible on desktop always, and on mobile when on Chats tab */}
        <div
          className={`${
            mobileTab === "people" ? "hidden md:grid" : "grid"
          } grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]`}
          role="tablist"
          aria-label="Filter conversations"
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "dm", label: "Direct" },
              { id: "group", label: "Groups" },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange(tab.id)}
                className={`h-8 md:h-7 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? "bg-white text-black font-semibold"
                    : "text-white/60 hover:text-white hover:bg-white/[0.06]"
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

      {/* Main Scrollable List */}
      <div className="flex-1 overflow-y-auto px-2 py-2 pb-16 md:pb-2 space-y-0.5">
        {/* Mobile People Directory Tab */}
        {mobileTab === "people" ? (
          <div className="md:hidden space-y-1">
            <div className="px-2 py-1.5 flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-white/45">
                People on Syroo
              </span>
              <span className="text-[11px] text-white/40 tabular-nums">
                {filteredPeople.length}
              </span>
            </div>
            {filteredPeople.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-white/45">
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
                          <span className="text-[11px] text-white/50">· Admin</span>
                        )}
                      </div>
                      <p className="text-xs text-white/45 truncate">
                        @{member.username} · {isOnline ? "Online" : "Offline"}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartDirectChat(member)}
                      className="h-9 px-3 rounded-lg bg-white text-black text-xs font-semibold hover:bg-white/90 transition-colors shrink-0"
                    >
                      Message
                    </button>
                  </div>
                );
              })
            )}
          </div>
        ) : null}

        {/* Conversations List (always shown on desktop; shown on mobile when mobileTab === "chats") */}
        <div className={mobileTab === "people" ? "hidden md:block space-y-0.5" : "space-y-0.5"}>
          {filteredConversations.length === 0 ? (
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
              const isSelectedDesktop = conv.id === activeConversationId && openConversationId !== null;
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
                      ? "bg-white/[0.12] text-white"
                      : "text-white/85 hover:bg-white/[0.05]"
                  }`}
                >
                  {/* Conversation Avatar */}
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

                  {/* Conversation Meta */}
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
                            ? `${totalOnlineCount} online · Global workspace`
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
      </div>

      {/* Desktop Current User Footer */}
      <div className="hidden md:flex items-center justify-between gap-2.5 px-3.5 py-2.5 border-t border-white/10 bg-[#050505] shrink-0">
        <button
          type="button"
          onClick={() => onOpenProfileCard(currentUser)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left group"
        >
          <div className="relative shrink-0">
            <UserAvatar
              name={currentUser.full_name}
              avatarUrl={currentUser.avatar_url}
              size="md"
            />
            <span
              className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#22c55e] ring-2 ring-[#050505]"
              title="Online"
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate group-hover:underline">
              {currentUser.full_name}
            </p>
            <p className="text-[11px] text-white/45 truncate">
              @{currentUser.username}
              {currentUser.is_admin ? " · Admin" : ""}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => navigate("/settings")}
            title="Settings"
            aria-label="Settings"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/60 hover:text-red-400 hover:bg-white/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar (56px height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 h-14 bg-[#050505]/95 backdrop-blur-md border-t border-white/10 flex items-center justify-around px-1 z-30"
      >
        <button
          type="button"
          onClick={() => onMobileTabChange("chats")}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg transition-colors ${
            mobileTab === "chats" ? "text-white" : "text-white/45"
          }`}
        >
          <div className="relative">
            <MessageSquare className="w-5 h-5" />
            {totalUnreadCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                {totalUnreadCount > 99 ? "99+" : totalUnreadCount}
              </span>
            )}
          </div>
          <span className="text-[10px] font-medium truncate">Chats</span>
        </button>

        <button
          type="button"
          onClick={() => onMobileTabChange("people")}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg transition-colors ${
            mobileTab === "people" ? "text-white" : "text-white/45"
          }`}
        >
          <Users className="w-5 h-5" />
          <span className="text-[10px] font-medium truncate">People</span>
        </button>

        <button
          type="button"
          onClick={() => navigate("/social")}
          className="flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg text-white/55 hover:text-white transition-colors"
        >
          <Compass className="w-5 h-5" />
          <span className="text-[10px] font-medium truncate">Feed</span>
        </button>

        <button
          type="button"
          onClick={() => navigate("/games")}
          className="flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg text-white/55 hover:text-white transition-colors"
        >
          <Gamepad2 className="w-5 h-5" />
          <span className="text-[10px] font-medium truncate">Games</span>
        </button>

        {currentUser.is_admin && (
          <button
            type="button"
            onClick={() => navigate("/admin")}
            className="relative flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg text-white/55 hover:text-white transition-colors"
          >
            <div className="relative">
              <Shield className="w-5 h-5" />
              {pendingApprovalsCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-white text-black text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {pendingApprovalsCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium truncate">Admin</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => navigate("/settings")}
          className="flex flex-col items-center justify-center gap-0.5 flex-1 min-w-0 h-11 rounded-lg text-white/55 hover:text-white transition-colors"
        >
          <Settings className="w-5 h-5" />
          <span className="text-[10px] font-medium truncate">Settings</span>
        </button>
      </nav>

      {storyAuthorId && storyGroups.length > 0 && (
        <StoryViewerModal
          groups={storyGroups}
          initialAuthorId={storyAuthorId}
          onClose={() => setStoryAuthorId(null)}
          onOpenProfile={(uname) => navigate(`/profile/${encodeURIComponent(uname)}`)}
        />
      )}
    </aside>
  );
};
