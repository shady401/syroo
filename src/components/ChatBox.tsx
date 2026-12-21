import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { TelegramIcon } from "@/components/icons/TelegramIcon";
import { Chess } from "chess.js";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import {
  ChessGame, INITIAL_FEN,
  type ChessState,
} from "./GameComponents";
import { format } from "date-fns";
import { toast } from "@/hooks/use-toast";
import RunCat from "@/components/RunCat";
import { encrypt, decrypt, decryptMessages } from "@/lib/crypto";
import type { Database as DB } from "@/integrations/supabase/types";
import {
  Send, Paperclip, Camera, X, Reply, Check, Play, Volume2,
  Mic, Square, Trash2, VolumeX,
  History, Video, Users, Phone,
  Eye, EyeOff, SmilePlus, Sparkles,
  ArrowLeft, Globe, MessageSquare, Info, ChevronDown, Gamepad2,
} from "lucide-react";

// ─── Chat sub-modules ──────────────────────────────────────────────────────────
import type {
  Message, Reaction, MessageUpdate, MessageInsert,
  ChatBoxProps, GameSession, GameScore, UserProfile,
  ConversationFilter, ConversationItem, ConversationMemberRow, ConversationRow,
} from "./chat/types";
import {
  isEmojiOnly, detectFileType, detectFileTypeFromUrl,
  isFullInvisibleMessage, getInvisibleContent, hasInlineInvisible,
  isGameMessage, isCallMessage,
  getGameType, extractYouTubeId, isInstagramUrl, isSpotifyUrl, isAppleMusicUrl,
} from "./chat/utils";
import { isPinterestUrl, usePinterestData } from "./chat/PinterestEmbed";
import {
  InlineInvisibleText, LinkifyText, MediaViewer,
  SlashCommandMenu, SlashCommandPopup, VoiceMessagePlayer, FileMessageBubble,
  getFileIcon, getFileTypeLabel, formatFileSize,
} from "./chat/MediaComponents";
import { LinkPreviewCard } from "./chat/LinkPreview";
import {
  IgDotsIcon, IgSmileIcon, ReplyPreviewBlock, ReactionBadge, MessageActionMenu,
  EmojiGifPicker, EmojiReactionPicker, type EmojiGifPickerHandle,
} from "./chat/EmojiReactionPicker";
import type { StarredMediaItem } from "./chat/EmojiReactionPicker";
import { EditHistoryInlinePopup } from "./chat/EditHistoryPopup";
import { useInstagramData } from "./chat/InstagramEmbed";
import {
  RPSGame, type RPSChoice, type RPSState, type TTTState, getRPSWinner,
  checkTTTWinner, TTTGame, LeaderboardMessage, CallMessageBubble,
} from "./chat/LocalGameComponents";
import { ChatSidebar } from "./chat/ChatSidebar";
import {
  NewDirectChatModal,
  CreateGroupModal,
  GroupInfoModal,
} from "./chat/ConversationModals";
import { MediaGroup } from "./chat/MediaGroup";
import { UnreadDivider } from "./chat/UnreadDivider";
import { SpoilerImage } from "./chat/SpoilerImage";
import { UserAvatar } from "./chat/UserAvatar";
import { CameraCaptureModal, type CameraCaptureResult } from "./chat/CameraCaptureModal";
import { MentionMenu } from "./chat/MentionMenu";
import { CallHistoryModal } from "./calls/CallHistoryModal";
import { ActiveGroupCallBanner } from "./calls/ActiveGroupCallBanner";
import { useCall } from "@/contexts/CallContext";
import { useGroupCall } from "@/contexts/GroupCallContext";
import { GamePickerModal } from "./games/GamePickerModal";
import { ChatGameInviteCard } from "./games/ChatGameInviteCard";
import { parseGameInviteMessage } from "@/lib/games/catalog";
import { downloadFile, copyImageToClipboard } from "@/lib/mediaActions";
import { backupSingleMessageToDiscord } from "@/lib/discordBackup";
import {
  formatMessageNotificationBody,
  shouldNotifyForMessage,
  showAppNotification,
} from "@/lib/notifications";
import {
  GLOBAL_CONVERSATION_ID,
  buildDmKey,
  filterVisibleChatMembers,
  isApprovedProfile,
  isPendingProfile,
  isAiComingSoonTrigger,
  getConversationKey,
  getOpenConversationId,
  computeUnreadCounts,
  getConversationMembers,
  filterTypingUsersForConversation,
  computeSeenAvatarsForConversation,
  getSeenUsersForConversationMessage,
  extractMentionQuery,
  getMentionCandidates,
  applyMentionSelection,
  computeUnreadMentionByConv,
  getTypingUsersByConversation,
  type TypingPresenceEntry,
  type ConversationReadReceipt,
  type MentionMatch,
  type MentionCandidate,
} from "@/lib/chatLogic";
import {
  loadDemoStore,
  subscribeDemoStore,
  demoCreateOrGetDm,
  demoCreateGroup,
  demoAddGroupMember,
  demoRemoveGroupMember,
  demoInsertMessage,
  demoMarkConversationSeen,
} from "@/lib/demoStore";
type Json = DB["public"]["Tables"]["game_sessions"]["Row"]["state"];


// ─── Instagram Reply Thumbnail (needs hook so must be its own component) ──────
const IgReplyThumb = ({ url }: { url: string }) => {
  const { data } = useInstagramData(url);
  if (!data?.thumbnail_url) return <span className="text-base leading-none">📸</span>;
  return <img src={data.thumbnail_url} alt="ig" className="w-9 h-12 rounded-md object-cover shrink-0" />;
};

// ─── Pinterest Reply Thumbnail ─────────────────────────────────────────────────
const PinReplyThumb = ({ url }: { url: string }) => {
  const data = usePinterestData(url);
  if (!data?.thumbnail_url) return <span className="text-base leading-none">📌</span>;
  return <img src={data.thumbnail_url} alt="pin" className="w-9 h-12 rounded-md object-cover shrink-0" />;
};

// ─── Main ChatBox ─────────────────────────────────────────────────────────────
const ChatBox = ({ profile, onLogout, onBanned, onMobileViewChange }: ChatBoxProps) => {
  const navigate = useNavigate();
  const userId = profile.id;
  const userDisplayName = profile.username;
  const userFullName = profile.full_name || profile.username;
  // Admin panel is shown ONLY to the 1st signed-up user (profiles.is_admin === true)
  const isAdmin = !!profile.is_admin;

  const [profilesMap, setProfilesMap] = useState<Record<string, UserProfile>>({
    [profile.id]: profile,
  });
  const profilesMapRef = useRef<Record<string, UserProfile>>({ [profile.id]: profile });
  const membersList = useMemo(() => Object.values(profilesMap), [profilesMap]);
  // All approved members — INCLUDING the 1st signed-up Admin — are visible to everyone
  const visibleMembers = useMemo(
    () => filterVisibleChatMembers(membersList),
    [membersList]
  );
  const pendingApprovalsCount = useMemo(
    () => membersList.filter((m) => isPendingProfile(m)).length,
    [membersList]
  );
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(
    () => new Set([profile.id])
  );
  const visibleOnlineUserIds = useMemo(() => {
    const next = new Set<string>();
    onlineUserIds.forEach((id) => {
      const p = profilesMap[id];
      if (!p || isApprovedProfile(p)) next.add(id);
    });
    return next;
  }, [onlineUserIds, profilesMap]);

  // ── Multi-conversation state (Global Chat, Personal DMs, Groups) ───────────
  const {
    startCall,
    missedCallCount,
    isCallHistoryOpen,
    setCallHistoryOpen,
  } = useCall();
  const { startGroupCall, activeRooms } = useGroupCall();
  const [showGamePicker, setShowGamePicker] = useState(false);
  const location = useLocation();
  const [activeConversationId, setActiveConversationId] = useState<string>(GLOBAL_CONVERSATION_ID);
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [sidebarFilter, setSidebarFilter] = useState<ConversationFilter>("all");
  const [mobileView, setMobileView] = useState<"list" | "chat">("list");
  useEffect(() => {
    onMobileViewChange?.(mobileView);
  }, [mobileView, onMobileViewChange]);
  const [mobileTab, setMobileTab] = useState<"chats" | "people">(() =>
    new URLSearchParams(window.location.search).get("tab") === "people" ? "people" : "chats"
  );
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 768px)").matches : true
  );
  const [lastSeenByConv, setLastSeenByConv] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(`syroo_last_seen_v1_${profile.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed as Record<string, number>;
      }
    } catch { /* ignore */ }
    return {};
  });
  const [rawConversations, setRawConversations] = useState<ConversationRow[]>([]);
  const [rawConversationMembers, setRawConversationMembers] = useState<ConversationMemberRow[]>([]);
  const [showNewDm, setShowNewDm] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const [showAiPopup, setShowAiPopup] = useState(false);
  const aiPopupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia("(min-width: 768px)");
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const tabParam = new URLSearchParams(location.search).get("tab");
    if (tabParam === "people") {
      setMobileTab("people");
      setMobileView("list");
    }
  }, [location.search]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`syroo_last_seen_v1_${profile.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          setLastSeenByConv(parsed as Record<string, number>);
          return;
        }
      }
    } catch { /* ignore */ }
    setLastSeenByConv({});
  }, [profile.id]);

  const openConversationId = useMemo(
    () => getOpenConversationId(activeConversationId, isDesktop, mobileView),
    [activeConversationId, isDesktop, mobileView]
  );
  const openConversationIdRef = useRef<string | null>(openConversationId);
  useEffect(() => {
    openConversationIdRef.current = openConversationId;
  }, [openConversationId]);
  const lastTypingTrackAtRef = useRef<number>(0);

  const [rawTypingEntries, setRawTypingEntries] = useState<TypingPresenceEntry[]>([]);
  const [mutedUsersSet, setMutedUsersSet] = useState<Set<string>>(new Set());
  const [bannedUsersSet, setBannedUsersSet] = useState<Set<string>>(new Set());
  const [readReceiptsByConv, setReadReceiptsByConv] = useState<
    Record<string, Record<string, ConversationReadReceipt>>
  >({});
  const [seenByModalMsg, setSeenByModalMsg] = useState<Message | null>(null);
  const [lastActiveMap, setLastActiveMap] = useState<Record<string, string>>({});
  const [profileCardUser, setProfileCardUser] = useState<UserProfile | null>(null);
  const lastReportedSeenByConvRef = useRef<Record<string, string>>({});
  const messagesChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const moderationChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    profilesMapRef.current = profilesMap;
  }, [profilesMap]);

  useEffect(() => {
    setProfilesMap((prev) => ({ ...prev, [profile.id]: profile }));
  }, [profile]);

  useEffect(() => {
    if (!profileCardUser && !seenByModalMsg) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setProfileCardUser(null);
        setSeenByModalMsg(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [profileCardUser, seenByModalMsg]);

  const getSenderProfile = useCallback(
    (senderId: string): UserProfile | undefined => profilesMap[senderId],
    [profilesMap]
  );

  const getProfileName = useCallback(
    (senderId: string): string => {
      if (senderId === userId) return userFullName;
      const p = profilesMap[senderId];
      return p ? p.full_name || p.username : "Member";
    },
    [profilesMap, userId, userFullName]
  );

  const [allMessages, setMessages] = useState<Message[]>([]);
  const activeConversationDbId =
    activeConversationId === GLOBAL_CONVERSATION_ID ? null : activeConversationId;
  const messages = useMemo(
    () =>
      allMessages.filter(
        (m) => (m.conversation_id ?? null) === activeConversationDbId
      ),
    [allMessages, activeConversationDbId]
  );

  const unreadCountsByConv = useMemo(
    () => computeUnreadCounts(allMessages, userId, lastSeenByConv, openConversationId),
    [allMessages, userId, lastSeenByConv, openConversationId]
  );

  const unreadMentionByConv = useMemo(
    () =>
      computeUnreadMentionByConv(
        allMessages,
        userId,
        userDisplayName,
        lastSeenByConv,
        openConversationId
      ),
    [allMessages, userId, userDisplayName, lastSeenByConv, openConversationId]
  );

  const markConversationSeen = useCallback(
    (convId: string, latestMsg?: Message | null) => {
      const latestMs = latestMsg ? new Date(latestMsg.created_at).getTime() : 0;
      const markMs = Math.max(Date.now(), Number.isNaN(latestMs) ? 0 : latestMs);

      setLastSeenByConv((prev) => {
        if ((prev[convId] ?? 0) >= markMs) return prev;
        const next = { ...prev, [convId]: markMs };
        try {
          localStorage.setItem(`syroo_last_seen_v1_${userId}`, JSON.stringify(next));
        } catch { /* ignore */ }
        return next;
      });

      if (
        latestMsg &&
        !latestMsg.id.startsWith("optimistic-") &&
        latestMsg.file_type !== "ai" &&
        latestMsg.file_type !== "ai-image" &&
        lastReportedSeenByConvRef.current[convId] !== latestMsg.id
      ) {
        lastReportedSeenByConvRef.current[convId] = latestMsg.id;
        const receipt: ConversationReadReceipt = {
          conversation_key: convId,
          user_id: userId,
          last_seen_message_id: latestMsg.id,
          last_seen_created_at: latestMsg.created_at,
          seen_at: new Date(markMs).toISOString(),
        };
        setReadReceiptsByConv((prev) => ({
          ...prev,
          [convId]: {
            ...(prev[convId] || {}),
            [userId]: receipt,
          },
        }));
        if (isSupabaseConfigured) {
          (supabase.from("conversation_read_receipts" as any) as any)
            .upsert(receipt, { onConflict: "conversation_key,user_id" })
            .then(() => {}, () => {});
          messagesChannelRef.current?.send({
            type: "broadcast",
            event: "conv_read_receipt",
            payload: receipt,
          });
        } else {
          demoMarkConversationSeen(receipt);
        }
      }
    },
    [userId]
  );

  // Clear local unread marker only when the conversation is open and tab is focused (remote seen receipt is emitted in the tabFocused effect below)
  useEffect(() => {
    if (!openConversationId || !tabFocusedRef.current) return;
    let latest: Message | null = null;
    for (let i = allMessages.length - 1; i >= 0; i--) {
      const m = allMessages[i];
      if (getConversationKey(m.conversation_id) === openConversationId) {
        latest = m;
        break;
      }
    }
    markConversationSeen(openConversationId, latest);
  }, [openConversationId, allMessages, markConversationSeen]);

  const conversationItems = useMemo<ConversationItem[]>(() => {
    const membersByConv = new Map<string, string[]>();
    for (const cm of rawConversationMembers) {
      if (!membersByConv.has(cm.conversation_id)) membersByConv.set(cm.conversation_id, []);
      membersByConv.get(cm.conversation_id)!.push(cm.user_id);
    }

    const latestByConv = new Map<string, Message>();
    for (const m of allMessages) {
      const key = m.conversation_id || GLOBAL_CONVERSATION_ID;
      const prev = latestByConv.get(key);
      if (!prev || new Date(m.created_at).getTime() >= new Date(prev.created_at).getTime()) {
        latestByConv.set(key, m);
      }
    }

    const previewOf = (m?: Message): string | null => {
      if (!m) return null;
      const gameInvite = parseGameInviteMessage(m.content);
      if (gameInvite) return `Game invite: ${gameInvite.gameTitle}`;
      if (m.content?.startsWith("__GAME__:")) return "Game started";
      if (m.content === "__LEADERBOARD__") return "Leaderboard";
      if (m.content?.startsWith("__GROUP__:")) return "Photo album";
      if (m.content) {
        const sender = m.sender_id === userId ? "You" : getProfileName(m.sender_id).split(" ")[0];
        return `${sender}: ${m.content}`;
      }
      if (m.file_type === "audio") return "Voice message";
      if (m.file_type === "video") return "Video";
      if (m.image_url) return "Attachment";
      return null;
    };

    const items: ConversationItem[] = [];

    const convMembersList: Array<{ id: string; memberIds: string[] }> = [
      { id: GLOBAL_CONVERSATION_ID, memberIds: visibleMembers.map((m) => m.id) },
      ...rawConversations.map((c) => ({ id: c.id, memberIds: membersByConv.get(c.id) || [] })),
    ];
    const typingByConv = getTypingUsersByConversation(rawTypingEntries, convMembersList, userId);
    const formatTypingLabel = (convId: string): string | null => {
      const typers = typingByConv[convId];
      if (!typers || typers.length === 0) return null;
      return typers.length === 1
        ? `${typers[0].name.split(" ")[0]} is typing…`
        : `${typers.length} people typing…`;
    };

    const globalLast = latestByConv.get(GLOBAL_CONVERSATION_ID);
    items.push({
      id: GLOBAL_CONVERSATION_ID,
      type: "global",
      title: "Global Chat",
      subtitle: `${visibleOnlineUserIds.size} online · ${visibleMembers.length} members`,
      memberIds: visibleMembers.map((m) => m.id),
      lastMessagePreview: previewOf(globalLast),
      lastMessageAt: globalLast?.created_at ?? null,
      unreadCount: unreadCountsByConv[GLOBAL_CONVERSATION_ID] || 0,
      hasUnreadMention: !!unreadMentionByConv[GLOBAL_CONVERSATION_ID],
      typingLabel: formatTypingLabel(GLOBAL_CONVERSATION_ID),
    });

    for (const conv of rawConversations) {
      const memberIds = membersByConv.get(conv.id) || [];
      if (!memberIds.includes(userId)) continue;
      const last = latestByConv.get(conv.id);

      if (conv.type === "dm") {
        const partnerId = memberIds.find((id) => id !== userId);
        const partner = partnerId ? profilesMap[partnerId] : undefined;
        items.push({
          id: conv.id,
          type: "dm",
          title: partner ? partner.full_name || partner.username : "Direct Chat",
          subtitle: partner ? `@${partner.username}` : undefined,
          avatarUrl: partner?.avatar_url ?? null,
          partner,
          createdBy: conv.created_by,
          memberIds,
          lastMessagePreview: previewOf(last),
          lastMessageAt: last?.created_at ?? conv.updated_at,
          unreadCount: unreadCountsByConv[conv.id] || 0,
          hasUnreadMention: !!unreadMentionByConv[conv.id],
          typingLabel: formatTypingLabel(conv.id),
        });
      } else {
        items.push({
          id: conv.id,
          type: "group",
          title: conv.name || "Untitled Group",
          subtitle: `${memberIds.length} members`,
          description: conv.description,
          avatarUrl: conv.avatar_url,
          createdBy: conv.created_by,
          memberIds,
          lastMessagePreview: previewOf(last),
          lastMessageAt: last?.created_at ?? conv.updated_at,
          unreadCount: unreadCountsByConv[conv.id] || 0,
          hasUnreadMention: !!unreadMentionByConv[conv.id],
          typingLabel: formatTypingLabel(conv.id),
        });
      }
    }

    return items;
  }, [
    rawConversations,
    rawConversationMembers,
    allMessages,
    userId,
    profilesMap,
    visibleMembers,
    visibleOnlineUserIds,
    getProfileName,
    unreadCountsByConv,
    unreadMentionByConv,
    rawTypingEntries,
  ]);

  const activeConversation = useMemo<ConversationItem>(
    () =>
      conversationItems.find((c) => c.id === activeConversationId) ||
      conversationItems[0],
    [conversationItems, activeConversationId]
  );

  // If the user leaves or is removed from the active group/DM, fall back cleanly to Global Chat
  useEffect(() => {
    if (
      activeConversationId !== GLOBAL_CONVERSATION_ID &&
      rawConversations.length > 0 &&
      !conversationItems.some((c) => c.id === activeConversationId)
    ) {
      setActiveConversationId(GLOBAL_CONVERSATION_ID);
    }
  }, [activeConversationId, rawConversations.length, conversationItems]);

  const activeChatMembers = useMemo(
    () => getConversationMembers(activeConversation, visibleMembers, profilesMap, profile),
    [activeConversation, visibleMembers, profilesMap, profile]
  );

  const activeOnlineMembers = useMemo(
    () =>
      activeChatMembers
        .filter((m) => visibleOnlineUserIds.has(m.id))
        .sort((a, b) => a.full_name.localeCompare(b.full_name)),
    [activeChatMembers, visibleOnlineUserIds]
  );

  const activeOfflineMembers = useMemo(
    () =>
      activeChatMembers
        .filter((m) => !visibleOnlineUserIds.has(m.id))
        .sort((a, b) => a.full_name.localeCompare(b.full_name)),
    [activeChatMembers, visibleOnlineUserIds]
  );

  const activeMemberIdSet = useMemo(
    () => new Set(activeChatMembers.map((m) => m.id)),
    [activeChatMembers]
  );

  const activeTypingUsers = useMemo(
    () =>
      filterTypingUsersForConversation(rawTypingEntries, {
        activeConversationId,
        openConversationId,
        currentUserId: userId,
        allowedMemberIds: activeMemberIdSet,
      }),
    [rawTypingEntries, activeConversationId, openConversationId, userId, activeMemberIdSet]
  );

  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const oldestCursorRef = useRef<string | null>(null);
  const replyPreviewCacheRef = useRef<Map<string, { name: string; content: string | null; hasImage: boolean; isInvisible: boolean; imageUrl?: string | null; fileType?: string | null } | null>>(new Map());
  const fetchingReplyIdsRef = useRef<Set<string>>(new Set());
  const MSG_PAGE = 40;

  // ── Pending scroll restore (set when older messages are about to be prepended) ──
  const pendingScrollRestoreRef = useRef<number | null>(null);
  const justPrependedRef = useRef(false);

  // ── Load older messages on scroll-to-top (per-conversation cursor) ─────────
  const loadOlderMessages = useCallback(async () => {
    const oldestForConv = messages[0]?.created_at || oldestCursorRef.current;
    if (!isSupabaseConfigured || loadingOlder || !hasOlderMessages || !oldestForConv) return;
    setLoadingOlder(true);
    const container = messagesContainerRef.current;
    try {
      let query = supabase
        .from("messages")
        .select("*")
        .order("created_at", { ascending: false })
        .lt("created_at", oldestForConv)
        .limit(40);
      query = activeConversationDbId
        ? query.eq("conversation_id", activeConversationDbId)
        : query.is("conversation_id", null);
      const { data: older } = await query;
      if (older && older.length > 0) {
        const sorted = [...older].reverse();
        const decrypted = await decryptMessages(sorted as unknown as Message[]);
        oldestCursorRef.current = decrypted[0].created_at;
        setHasOlderMessages(older.length === 40);
        // Capture scroll height immediately before committing the prepend
        pendingScrollRestoreRef.current = container?.scrollHeight ?? 0;
        justPrependedRef.current = true;
        setMessages(prev => {
          const existingIds = new Set(prev.map(m => m.id));
          const fresh = decrypted.filter(m => !existingIds.has(m.id));
          return [...fresh, ...prev];
        });
      } else {
        setHasOlderMessages(false);
      }
    } catch { /* ignore */ }
    finally { setLoadingOlder(false); }
  }, [loadingOlder, hasOlderMessages, activeConversationDbId, messages]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [gameSessions, setGameSessions] = useState<GameSession[]>([]);
  const [gameScores, setGameScores] = useState<GameScore[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [editText, setEditText] = useState("");
  const [editBubbleWidth, setEditBubbleWidth] = useState<number | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tabFocused, setTabFocused] = useState(() => document.hasFocus());
  const [mediaViewer, setMediaViewer] = useState<{ url: string; type: string; msg?: Message; items?: Array<{ url: string; type: string; msg: Message }>; initialIndex?: number; viewOnce?: boolean } | null>(null);
  const [emojiPickerState, setEmojiPickerState] = useState<{ msgId: string; isMine: boolean; rect?: DOMRect } | null>(null);
  const [actionMenuState, setActionMenuState] = useState<{ msgId: string; isMine: boolean; rect?: DOMRect } | null>(null);
  const [reactionsModalMsgId, setReactionsModalMsgId] = useState<string | null>(null);
  const [reactionsModalTab, setReactionsModalTab] = useState<string>("all");
  const reactingLockRef = useRef<Set<string>>(new Set());
  const [tapVisibleMsgId, setTapVisibleMsgId] = useState<string | null>(null);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [mentionMatch, setMentionMatch] = useState<MentionMatch | null>(null);
  const [mentionActiveIndex, setMentionActiveIndex] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [revealedMessages, setRevealedMessages] = useState<Set<string>>(new Set());
  const [revealedInlineParts, setRevealedInlineParts] = useState<Set<string>>(new Set());
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [editHistoryMsgId, setEditHistoryMsgId] = useState<string | null>(null);
  const [editHistoryContent, setEditHistoryContent] = useState<string | null>(null);
  const [editHistoryIsMine, setEditHistoryIsMine] = useState(false);
  const [editHistoryAnchorRect, setEditHistoryAnchorRect] = useState<DOMRect | null>(null);
  const [showSlashCommandPopup, setShowSlashCommandPopup] = useState(false);
  const [isMultiline, setIsMultiline] = useState(false);
  const [showEmojiGifPicker, setShowEmojiGifPicker] = useState(false);
  const emojiGifPickerRef = useRef<EmojiGifPickerHandle>(null);
  const [showPresencePopup, setShowPresencePopup] = useState(false);
  const [showVideoCallPopup, setShowVideoCallPopup] = useState(false);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [nextViewOnce, setNextViewOnce] = useState(false);
  const [spoilerStates, setSpoilerStates] = useState<boolean[]>([]);
  const [isSpoiler, setIsSpoiler] = useState(false);
  const imageFilesRef = useRef<File[]>([]);
  useEffect(() => { imageFilesRef.current = imageFiles; }, [imageFiles]);
  const [firstUnreadId, setFirstUnreadId] = useState<string | null>(null);
  const [initialUnreadCount, setInitialUnreadCount] = useState(0);
  const [imgContextMenu, setImgContextMenu] = useState<{ x: number; y: number; url: string } | null>(null);
  const lastSeenIdsRef = useRef<Set<string>>(new Set());
  const [starredUrls, setStarredUrls] = useState<Set<string>>(new Set());
  const [starredItems, setStarredItems] = useState<StarredMediaItem[]>([]);

  const fetchStarred = useCallback(async () => {
    if (!userId || !isSupabaseConfigured) return;
    const { data: rows } = await (supabase as any).from("starred_media").select("*").eq("user_id", userId).order("starred_at", { ascending: false });
    if (rows) {
      setStarredItems((rows as any[]).map((r) => ({ id: r.id, url: r.url, preview: r.preview_url, title: r.title || "" })));
      setStarredUrls(new Set((rows as any[]).map((r) => r.url as string)));
    }
  }, [userId]);

  useEffect(() => { fetchStarred(); }, [fetchStarred]);

  const toggleStar = useCallback(async (url: string, previewUrl: string, title: string, type: "gif" | "sticker") => {
    if (starredUrls.has(url)) {
      if (isSupabaseConfigured) {
        await (supabase as any).from("starred_media").delete().eq("user_id", userId).eq("url", url);
      }
      setStarredUrls(prev => { const n = new Set(prev); n.delete(url); return n; });
      setStarredItems(prev => prev.filter(i => i.url !== url));
    } else {
      let rowId = `local-${Date.now()}`;
      if (isSupabaseConfigured) {
        const { data } = await (supabase as any).from("starred_media").insert({ user_id: userId, type, url, preview_url: previewUrl, title }).select().single();
        if (data?.id) rowId = data.id;
      }
      const newItem: StarredMediaItem = { id: rowId, url, preview: previewUrl, title };
      setStarredUrls(prev => new Set([...prev, url]));
      setStarredItems(prev => [newItem, ...prev]);
    }
  }, [userId, starredUrls]);
  const presencePopupRef = useRef<HTMLDivElement>(null);
  const videoCallPopupRef = useRef<HTMLDivElement>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const editInputRef = useRef<HTMLTextAreaElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const presenceChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const isTypingRef = useRef(false);
  const typingConvRef = useRef<string | null>(null);
  const presenceSubscribedRef = useRef(false);
  const typingStalenessRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const missedSessionIdsRef = useRef<Set<string>>(new Set());
  const originalTitleRef = useRef("Syroo");
  const originalFaviconRef = useRef("/syroo-logo.svg");
  const tabFocusedRef = useRef(document.hasFocus());
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doubleTapRef = useRef<{ id: string; time: number } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const bubbleRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const innerBubbleRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const getBubbleAnchorRect = useCallback((msgId: string): DOMRect | null => {
    const el = bubbleRefs.current[msgId];
    return el ? el.getBoundingClientRect() : null;
  }, []);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef(true);
  const sendButtonRef = useRef<HTMLButtonElement>(null);
  const emojiPickerBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    isMountedRef.current = true;
    const urlsRef = objectUrlsRef.current;
    return () => { isMountedRef.current = false; urlsRef.forEach(url => URL.revokeObjectURL(url)); urlsRef.clear(); };
  }, []);

  const createTrackedObjectUrl = useCallback((file: File | Blob): string => {
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeTrackedObjectUrl = useCallback((url: string) => {
    if (objectUrlsRef.current.has(url)) { URL.revokeObjectURL(url); objectUrlsRef.current.delete(url); }
  }, []);

  useEffect(() => {
    // Bug 3 fix: read the real favicon from the DOM instead of using a hardcoded filename
    const linkEl = document.querySelector("link[rel='icon']") as HTMLLinkElement;
    if (linkEl) originalFaviconRef.current = linkEl.href;

    const handleFocus = () => {
      tabFocusedRef.current = true;
      setTabFocused(true);
      setUnreadCount(0);
      document.title = originalTitleRef.current;
      const link = document.querySelector("link[rel='icon']") as HTMLLinkElement;
      if (link) link.href = originalFaviconRef.current;
    };
    const handleBlur = () => {
      tabFocusedRef.current = false;
      setTabFocused(false);
    };
    window.addEventListener("focus", handleFocus);
    window.addEventListener("blur", handleBlur);
    return () => { window.removeEventListener("focus", handleFocus); window.removeEventListener("blur", handleBlur); };
  }, []);

  // Close presence popup on outside click
  useEffect(() => {
    if (!showPresencePopup) return;
    const handler = (e: MouseEvent) => {
      if (presencePopupRef.current && !presencePopupRef.current.contains(e.target as Node)) {
        setShowPresencePopup(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showPresencePopup]);

  // Close video call dropdown on outside click
  useEffect(() => {
    if (!showVideoCallPopup) return;
    const handler = (e: MouseEvent) => {
      if (videoCallPopupRef.current && !videoCallPopupRef.current.contains(e.target as Node)) {
        setShowVideoCallPopup(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showVideoCallPopup]);

  // Close AI dropdown on outside click
  useEffect(() => {
    if (!showAiPopup) return;
    const handler = (e: MouseEvent) => {
      if (aiPopupRef.current && !aiPopupRef.current.contains(e.target as Node)) {
        setShowAiPopup(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showAiPopup]);

  useEffect(() => {
    if (unreadCount > 0 && !tabFocused) {
      document.title = `(${unreadCount}) New message${unreadCount > 1 ? "s" : ""}`;
      const canvas = document.createElement("canvas");
      canvas.width = 32; canvas.height = 32;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ef4444"; ctx.beginPath(); ctx.arc(16, 16, 14, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.font = "bold 18px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(unreadCount > 9 ? "9+" : String(unreadCount), 16, 17);
        const link = document.querySelector("link[rel='icon']") as HTMLLinkElement;
        if (link) link.href = canvas.toDataURL();
      }
    }
  }, [unreadCount, tabFocused]);

  // Load all profiles & conversations (with preview fallback when Supabase env vars are unset)
  useEffect(() => {
    if (!isSupabaseConfigured) {
      let knownDemoMsgIds: Set<string> | null = null;
      const syncDemo = () => {
        const store = loadDemoStore();
        const map: Record<string, UserProfile> = { [profile.id]: profile };
        for (const row of store.profiles) map[row.id] = row;
        setProfilesMap(map);
        setRawConversations(store.conversations);
        setRawConversationMembers(store.conversationMembers);
        setMessages(store.messages);
        if (knownDemoMsgIds !== null) {
          for (const msg of store.messages) {
            if (knownDemoMsgIds.has(msg.id)) continue;
            if (
              shouldNotifyForMessage({
                isSelf: msg.sender_id === profile.id,
                isDeleted: false,
                isTabFocused: tabFocusedRef.current,
              })
            ) {
              const sender = map[msg.sender_id];
              const senderName = sender?.full_name || sender?.username || "New message";
              const msgConvKey = getConversationKey(msg.conversation_id);
              showAppNotification({
                title: msgConvKey === GLOBAL_CONVERSATION_ID ? `${senderName} · Global` : senderName,
                body: formatMessageNotificationBody(msg.content, {
                  fileType: msg.file_type,
                  hasAttachment: Boolean(msg.image_url),
                }),
                tag: `syroo-msg-${msgConvKey}`,
              });
            }
          }
        }
        knownDemoMsgIds = new Set(store.messages.map((m) => m.id));
        setOnlineUserIds(new Set([...store.onlineUserIds, profile.id]));
        setLastActiveMap(store.lastActiveMap);
        setMutedUsersSet(new Set(store.mutedUsernames.map((u) => u.toLowerCase())));
        setIsMuted(store.mutedUsernames.map((u) => u.toLowerCase()).includes(userDisplayName.toLowerCase()));
        setBannedUsersSet(new Set(Object.keys(store.bannedUsers).map((u) => u.toLowerCase())));
        const byConv: Record<string, Record<string, ConversationReadReceipt>> = {};
        for (const r of store.readReceipts) {
          if (!r?.conversation_key || !r?.user_id) continue;
          if (!byConv[r.conversation_key]) byConv[r.conversation_key] = {};
          byConv[r.conversation_key][r.user_id] = {
            conversation_key: r.conversation_key,
            user_id: r.user_id,
            last_seen_message_id: r.last_seen_message_id,
            last_seen_created_at: r.last_seen_created_at,
            seen_at: r.seen_at,
          };
        }
        setReadReceiptsByConv(byConv);
      };
      syncDemo();
      return subscribeDemoStore(syncDemo);
    }

    const loadProfilesAndConversations = async () => {
      const [{ data: profileRows }, { data: convRows }, { data: memberRows }] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: true }),
        (supabase.from("conversations" as any) as any).select("*").order("updated_at", { ascending: false }),
        (supabase.from("conversation_members" as any) as any).select("*"),
      ]);
      if (profileRows) {
        const map: Record<string, UserProfile> = { [profile.id]: profile };
        for (const row of profileRows as UserProfile[]) {
          map[row.id] = row;
        }
        setProfilesMap(map);
      }
      if (convRows && Array.isArray(convRows)) {
        setRawConversations(convRows as ConversationRow[]);
      }
      if (memberRows && Array.isArray(memberRows)) {
        setRawConversationMembers(memberRows as ConversationMemberRow[]);
      }
    };
    loadProfilesAndConversations();

    const profilesChannel = supabase
      .channel("syroo-profiles-rt")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        (payload) => {
          if (payload.eventType === "DELETE" && payload.old) {
            const oldId = (payload.old as { id?: string }).id;
            if (oldId) {
              setProfilesMap((prev) => {
                const next = { ...prev };
                delete next[oldId];
                return next;
              });
            }
          } else if (payload.new) {
            const row = payload.new as UserProfile;
            setProfilesMap((prev) => ({ ...prev, [row.id]: row }));
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations" },
        () => {
          void loadProfilesAndConversations();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversation_members" },
        () => {
          void loadProfilesAndConversations();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(profilesChannel);
    };
  }, [profile, userDisplayName]);

  // Persist own presence heartbeat in user_presence (INCLUDING 1st admin)
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const markOnline = async () => {
      await supabase.from("user_presence").upsert(
        { user_name: userDisplayName, is_online: true, last_seen_at: new Date().toISOString() },
        { onConflict: "user_name" }
      );
    };
    markOnline();

    const heartbeat = setInterval(() => {
      supabase.from("user_presence").upsert(
        { user_name: userDisplayName, is_online: true, last_seen_at: new Date().toISOString() },
        { onConflict: "user_name" }
      );
    }, 30000);

    const handleBeforeUnload = () => {
      if (presenceSubscribedRef.current && presenceChannelRef.current) {
        presenceChannelRef.current.track({
          user_id: userId,
          username: userDisplayName,
          full_name: userFullName,
          online_at: new Date().toISOString(),
          typing: false,
          typing_conversation_id: null,
        });
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      clearInterval(heartbeat);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      supabase.from("user_presence").upsert(
        { user_name: userDisplayName, is_online: false, last_seen_at: new Date().toISOString() },
        { onConflict: "user_name" }
      );
    };
  }, [userId, userDisplayName, userFullName]);

  // Multi-user realtime presence & strictly conversation-scoped typing indicator
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const presenceChannel = supabase.channel("syroo-global-presence", {
      config: { presence: { key: userId } },
    });
    presenceChannelRef.current = presenceChannel;

    const syncState = () => {
      const state = presenceChannel.presenceState();
      const online = new Set<string>([userId]);
      const typingEntries: TypingPresenceEntry[] = [];

      Object.entries(state).forEach(([key, entries]) => {
        const list = entries as Array<{
          user_id?: string;
          username?: string;
          full_name?: string;
          typing?: boolean;
          typing_conversation_id?: string | null;
        }>;
        if (!list || list.length === 0) return;
        const latest = list[list.length - 1];
        const uid = latest.user_id || key;
        online.add(uid);
        if (uid !== userId && latest.typing && latest.typing_conversation_id) {
          typingEntries.push({
            id: uid,
            name: latest.full_name || latest.username || "Someone",
            conversationId: latest.typing_conversation_id,
          });
        }
      });

      setOnlineUserIds((prevOnline) => {
        const nowIso = new Date().toISOString();
        const wentOffline: string[] = [];
        prevOnline.forEach((prevUid) => {
          if (!online.has(prevUid)) {
            const p = profilesMapRef.current[prevUid];
            if (p && p.username) {
              wentOffline.push(p.username.toLowerCase());
            }
          }
        });
        if (wentOffline.length > 0) {
          setLastActiveMap((prevMap) => {
            const nextMap = { ...prevMap };
            wentOffline.forEach((u) => {
              nextMap[u] = nowIso;
            });
            return nextMap;
          });
        }
        return online;
      });
      setRawTypingEntries(typingEntries);
      if (typingEntries.length > 0) {
        if (typingStalenessRef.current) clearTimeout(typingStalenessRef.current);
        typingStalenessRef.current = setTimeout(() => setRawTypingEntries([]), 5000);
      } else if (typingStalenessRef.current) {
        clearTimeout(typingStalenessRef.current);
        typingStalenessRef.current = null;
      }
    };

    presenceChannel
      .on("presence", { event: "sync" }, syncState)
      .on("presence", { event: "join" }, syncState)
      .on("presence", { event: "leave" }, syncState)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          presenceSubscribedRef.current = true;
          await presenceChannel.track({
            user_id: userId,
            username: userDisplayName,
            full_name: userFullName,
            online_at: new Date().toISOString(),
            typing: false,
            typing_conversation_id: null,
          });
        }
      });

    const handleVisibility = () => {
      if (document.hidden) {
        isTypingRef.current = false;
        typingConvRef.current = null;
        if (presenceSubscribedRef.current && presenceChannelRef.current) {
          presenceChannelRef.current.track({
            user_id: userId,
            username: userDisplayName,
            full_name: userFullName,
            online_at: new Date().toISOString(),
            typing: false,
            typing_conversation_id: null,
          });
        }
        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = null;
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      presenceSubscribedRef.current = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      presenceChannel.untrack();
      supabase.removeChannel(presenceChannel);
    };
  }, [userId, userDisplayName, userFullName]);

  const broadcastTyping = useCallback(
    (isTyping: boolean, explicitConvId?: string | null) => {
      if (!isSupabaseConfigured) return;
      const targetConv = isTyping
        ? (explicitConvId ?? openConversationIdRef.current)
        : null;
      const effectiveTyping = Boolean(isTyping && targetConv);
      const now = Date.now();
      const shouldRefreshHeartbeat =
        effectiveTyping && now - lastTypingTrackAtRef.current >= 3000;
      if (
        isTypingRef.current === effectiveTyping &&
        typingConvRef.current === targetConv &&
        !shouldRefreshHeartbeat
      ) {
        return;
      }
      isTypingRef.current = effectiveTyping;
      typingConvRef.current = targetConv;
      lastTypingTrackAtRef.current = now;
      if (!presenceSubscribedRef.current || !presenceChannelRef.current) return;
      presenceChannelRef.current.track({
        user_id: userId,
        username: userDisplayName,
        full_name: userFullName,
        online_at: new Date().toISOString(),
        typing: effectiveTyping,
        typing_conversation_id: targetConv,
      });
    },
    [userId, userDisplayName, userFullName]
  );

  // Stop broadcasting typing whenever the open conversation changes or closes on mobile
  useEffect(() => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    broadcastTyping(false);
  }, [openConversationId, broadcastTyping]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const fetchData = async () => {
      const [
        { data: msgs },
        { data: rxns },
        { data: sessions },
        { data: scores },
        { data: mutes },
        { data: bans },
      ] = await Promise.all([
        supabase.from("messages").select("*").order("created_at", { ascending: false }).limit(160),
        supabase.from("message_reactions").select("*"),
        supabase.from("game_sessions").select("*").order("created_at", { ascending: true }),
        supabase.from("game_scores").select("*"),
        supabase.from("mute_status").select("*"),
        supabase.from("banned_users").select("*"),
      ]);
      if (msgs) {
        const sorted = [...msgs].reverse();
        const decrypted = await decryptMessages(sorted as unknown as Message[]);
        setMessages(decrypted);
        if (decrypted.length > 0) oldestCursorRef.current = decrypted[0].created_at;
        setHasOlderMessages(msgs.length === 160);
        const globalMsgs = decrypted.filter((m) => (m.conversation_id ?? null) === null);
        const firstUnread = globalMsgs.find((m) => m.sender_id !== userId && !m.seen_at);
        if (firstUnread) {
          setFirstUnreadId(firstUnread.id);
          setInitialUnreadCount(globalMsgs.filter((m) => m.sender_id !== userId && !m.seen_at).length);
        }
      }
      if (rxns) setReactions(rxns as unknown as Reaction[]);
      if (sessions) setGameSessions(sessions as unknown as GameSession[]);
      if (scores) setGameScores(scores as unknown as GameScore[]);
      if (mutes) {
        const activeMutes = new Set<string>();
        for (const r of mutes as Array<{ muted_user: string; is_muted: boolean }>) {
          if (r.is_muted && r.muted_user) activeMutes.add(r.muted_user.toLowerCase());
        }
        setMutedUsersSet(activeMutes);
        setIsMuted(activeMutes.has(userDisplayName.toLowerCase()));
      }
      if (bans) {
        const activeBans = new Set<string>();
        for (const r of bans as Array<{ banned_user: string; is_banned: boolean }>) {
          if (r.is_banned && r.banned_user) activeBans.add(r.banned_user.toLowerCase());
        }
        setBannedUsersSet(activeBans);
      }

      // Fetch strictly per-conversation read receipts for ALL members (never leak Global receipts into DMs/Groups)
      try {
        const { data: convReceipts } = await (supabase.from("conversation_read_receipts" as any) as any)
          .select("conversation_key, user_id, last_seen_message_id, last_seen_created_at, seen_at");
        if (convReceipts && Array.isArray(convReceipts)) {
          const byConv: Record<string, Record<string, ConversationReadReceipt>> = {};
          const mySeenUpdates: Record<string, number> = {};
          for (const row of convReceipts as ConversationReadReceipt[]) {
            if (!row?.conversation_key || !row?.user_id) continue;
            if (!byConv[row.conversation_key]) byConv[row.conversation_key] = {};
            byConv[row.conversation_key][row.user_id] = row;
            if (row.user_id === userId) {
              const ts = Math.max(
                row.last_seen_created_at ? new Date(row.last_seen_created_at).getTime() : 0,
                row.seen_at ? new Date(row.seen_at).getTime() : 0
              );
              if (ts > (mySeenUpdates[row.conversation_key] ?? 0)) {
                mySeenUpdates[row.conversation_key] = ts;
              }
            }
          }
          setReadReceiptsByConv(byConv);
          if (Object.keys(mySeenUpdates).length > 0) {
            setLastSeenByConv((prev) => {
              const next = { ...prev };
              for (const [convKey, ts] of Object.entries(mySeenUpdates)) {
                if (ts > (next[convKey] ?? 0)) next[convKey] = ts;
              }
              try {
                localStorage.setItem(`syroo_last_seen_v1_${userId}`, JSON.stringify(next));
              } catch { /* ignore */ }
              return next;
            });
          }
        }
      } catch {
        // Ignore if conversation_read_receipts table hasn't been migrated yet
      }

      // Fetch last active timestamps from user_presence
      try {
        const { data: presenceRows } = await supabase
          .from("user_presence")
          .select("user_name, last_seen_at");
        if (presenceRows && Array.isArray(presenceRows)) {
          const nextMap: Record<string, string> = {};
          for (const r of presenceRows as Array<{ user_name?: string; last_seen_at?: string }>) {
            if (r.user_name && r.last_seen_at) {
              nextMap[r.user_name.toLowerCase()] = r.last_seen_at;
            }
          }
          setLastActiveMap((prev) => ({ ...prev, ...nextMap }));
        }
      } catch {
        // Ignore if user_presence isn't readable
      }
    };
    fetchData();
  }, [userId, userDisplayName]);

  // Realtime last_seen_at updates from user_presence
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const channel = supabase
      .channel("syroo-user-presence-rt")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_presence" },
        (payload) => {
          const row = payload.new as { user_name?: string; last_seen_at?: string } | undefined;
          if (row?.user_name && row?.last_seen_at) {
            setLastActiveMap((prev) => ({
              ...prev,
              [row.user_name!.toLowerCase()]: row.last_seen_at!,
            }));
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    // Strictly mark messages seen ONLY when tab is focused, exact conversation is open, and user is at the bottom
    if (!tabFocused || showScrollDown || !openConversationId || openConversationId !== activeConversationId) return;
    const convMessages = messages.filter(
      (m) => getConversationKey(m.conversation_id) === openConversationId
    );
    if (isSupabaseConfigured) {
      const unseenFromOther = convMessages.filter(
        (m) => m.sender_id !== userId && !m.seen_at && !lastSeenIdsRef.current.has(m.id)
      );
      if (unseenFromOther.length > 0) {
        const ids = unseenFromOther.map((m) => m.id);
        ids.forEach((id) => lastSeenIdsRef.current.add(id));
        supabase.rpc("mark_messages_seen", { message_ids: ids }).then();
      }
    }

    let latestPersisted: Message | null = null;
    for (let i = convMessages.length - 1; i >= 0; i--) {
      const m = convMessages[i];
      if (!m.id.startsWith("optimistic-") && m.file_type !== "ai" && m.file_type !== "ai-image") {
        latestPersisted = m;
        break;
      }
    }
    if (
      latestPersisted &&
      lastReportedSeenByConvRef.current[openConversationId] !== latestPersisted.id
    ) {
      markConversationSeen(openConversationId, latestPersisted);
    }
  }, [messages, tabFocused, showScrollDown, userId, openConversationId, activeConversationId, markConversationSeen]);

  // Realtime subscription for strictly per-conversation read receipts
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const channel = supabase
      .channel("syroo-conv-read-receipts-rt")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversation_read_receipts" },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { conversation_key?: string; user_id?: string } | undefined;
            if (oldRow?.conversation_key && oldRow?.user_id) {
              setReadReceiptsByConv((prev) => {
                const convMap = prev[oldRow.conversation_key!];
                if (!convMap) return prev;
                const nextConv = { ...convMap };
                delete nextConv[oldRow.user_id!];
                return { ...prev, [oldRow.conversation_key!]: nextConv };
              });
            }
            return;
          }
          const row = payload.new as ConversationReadReceipt | undefined;
          if (!row?.conversation_key || !row?.user_id) return;
          setReadReceiptsByConv((prev) => ({
            ...prev,
            [row.conversation_key]: {
              ...(prev[row.conversation_key] || {}),
              [row.user_id]: row,
            },
          }));
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const channel = supabase.channel("syroo-messages-rt", { config: { broadcast: { self: true } } })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, async (payload) => {
        const raw = payload.new as Message;
        const newMsg = { ...raw, content: await decrypt(raw.content) } as Message;
        const msgConvKey = getConversationKey(newMsg.conversation_id);
        setRawTypingEntries((prev) =>
          prev.filter((t) => !(t.id === newMsg.sender_id && t.conversationId === msgConvKey))
        );
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMsg.id)) return prev;
          const hasOptimistic = prev.some((m) => m.id.startsWith("optimistic-") && m.sender_id === newMsg.sender_id && m.content === newMsg.content);
          if (hasOptimistic) return prev.map((m) => m.id.startsWith("optimistic-") && m.sender_id === newMsg.sender_id && m.content === newMsg.content ? newMsg : m);
          return [...prev, newMsg];
        });
        if (
          shouldNotifyForMessage({
            isSelf: newMsg.sender_id === userId,
            isDeleted: false,
            isTabFocused: tabFocusedRef.current,
          })
        ) {
          setUnreadCount((c) => c + 1);
          const sender = profilesMapRef.current[newMsg.sender_id];
          const senderName = sender?.full_name || sender?.username || "New message";
          showAppNotification({
            title: msgConvKey === GLOBAL_CONVERSATION_ID ? `${senderName} · Global` : senderName,
            body: formatMessageNotificationBody(newMsg.content, {
              fileType: newMsg.file_type,
              hasAttachment: Boolean(newMsg.image_url),
            }),
            tag: `syroo-msg-${msgConvKey}`,
          });
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, async (payload) => {
        const raw = payload.new as Message;
        const updated = { ...raw, content: await decrypt(raw.content) } as Message;
        setMessages((prev) => prev.map((m) => m.id === updated.id ? updated : m));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, (payload) => {
        setMessages((prev) => prev.filter((m) => m.id !== payload.old.id));
      })
      .on("broadcast", { event: "conv_read_receipt" }, (payload) => {
        const row = payload.payload as ConversationReadReceipt | undefined;
        if (!row?.conversation_key || !row?.user_id) return;
        setReadReceiptsByConv((prev) => ({
          ...prev,
          [row.conversation_key]: {
            ...(prev[row.conversation_key] || {}),
            [row.user_id]: row,
          },
        }));
      })
      .subscribe();
    messagesChannelRef.current = channel;
    return () => {
      messagesChannelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [userId]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const channel = supabase.channel("syroo-reactions-rt")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_reactions" }, (payload) => {
        const newRxn = payload.new as Reaction;
        setReactions((prev) => {
          if (prev.some((r) => r.id === newRxn.id)) return prev;
          const filtered = prev.filter(
            (r) => !(r.message_id === newRxn.message_id && r.user_id === newRxn.user_id)
          );
          return [...filtered, newRxn];
        });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "message_reactions" }, (payload) => {
        const updated = payload.new as Reaction;
        setReactions((prev) => {
          const withoutSameUser = prev.filter(
            (r) => r.id === updated.id || !(r.message_id === updated.message_id && r.user_id === updated.user_id)
          );
          if (withoutSameUser.some((r) => r.id === updated.id)) {
            return withoutSameUser.map((r) => (r.id === updated.id ? updated : r));
          }
          return [...withoutSameUser, updated];
        });
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "message_reactions" }, (payload) => {
        setReactions((prev) => prev.filter((r) => r.id !== payload.old.id));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const channel = supabase.channel("syroo-game-sessions-rt")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "game_sessions" }, (payload) => {
        const s = payload.new as GameSession;
        setGameSessions((prev) => { if (prev.some((g) => g.id === s.id)) return prev; return [...prev, s]; });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "game_sessions" }, (payload) => {
        setGameSessions((prev) => prev.map((g) => g.id === (payload.new as GameSession).id ? (payload.new as GameSession) : g));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const channel = supabase.channel("syroo-game-scores-rt")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "game_scores" }, (payload) => {
        const s = payload.new as GameScore;
        setGameScores((prev) => { const idx = prev.findIndex((g) => g.player_name === s.player_name && g.game_type === s.game_type); if (idx >= 0) { const next = [...prev]; next[idx] = s; return next; } return [...prev, s]; });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "game_scores" }, (payload) => {
        const s = payload.new as GameScore;
        setGameScores((prev) => prev.map((g) => g.id === s.id ? s : g));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const handleMuteRow = (row: { muted_user?: string; is_muted?: boolean }) => {
      if (!row?.muted_user) return;
      const key = row.muted_user.toLowerCase();
      setMutedUsersSet((prev) => {
        const next = new Set(prev);
        if (row.is_muted) next.add(key);
        else next.delete(key);
        return next;
      });
      if (key === userDisplayName.toLowerCase()) setIsMuted(!!row.is_muted);
    };
    const channel = supabase
      .channel("syroo-mute-rt")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "mute_status" }, (p) =>
        handleMuteRow(p.new as { muted_user?: string; is_muted?: boolean })
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "mute_status" }, (p) =>
        handleMuteRow(p.new as { muted_user?: string; is_muted?: boolean })
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userDisplayName]);

  // Realtime ban detection + instant moderation broadcast channel
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const banChannel = supabase
      .channel("syroo-ban-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "banned_users" }, (payload) => {
        const row = payload.new as
          | { banned_user?: string; is_banned?: boolean; reason?: string; banned_by?: string }
          | undefined;
        if (!row?.banned_user) return;
        const key = row.banned_user.toLowerCase();
        setBannedUsersSet((prev) => {
          const next = new Set(prev);
          if (row.is_banned) next.add(key);
          else next.delete(key);
          return next;
        });
        if (!isAdmin && key === userDisplayName.toLowerCase() && row.is_banned) {
          onBanned?.({ reason: row.reason, banned_by: row.banned_by });
        }
      })
      .subscribe();

    const modChannel = supabase
      .channel("syroo-moderation-rt", { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "moderation" }, (payload) => {
        const evt = payload.payload as
          | { action?: string; targetUsername?: string; targetUserId?: string; reason?: string; actor?: string }
          | undefined;
        if (!evt?.action || !evt.targetUsername) return;
        const key = evt.targetUsername.toLowerCase();
        const isMe =
          !isAdmin &&
          (key === userDisplayName.toLowerCase() ||
            (evt.targetUserId && evt.targetUserId === userId));

        if (evt.action === "mute" || evt.action === "unmute") {
          const muted = evt.action === "mute";
          setMutedUsersSet((prev) => {
            const next = new Set(prev);
            if (muted) next.add(key);
            else next.delete(key);
            return next;
          });
          if (isMe) setIsMuted(muted);
        } else if (evt.action === "ban" || evt.action === "unban") {
          const banned = evt.action === "ban";
          setBannedUsersSet((prev) => {
            const next = new Set(prev);
            if (banned) next.add(key);
            else next.delete(key);
            return next;
          });
          if (isMe && banned) {
            onBanned?.({ reason: evt.reason || "Banned by admin", banned_by: evt.actor });
          }
        }
      })
      .subscribe();
    moderationChannelRef.current = modChannel;

    return () => {
      moderationChannelRef.current = null;
      supabase.removeChannel(banChannel);
      supabase.removeChannel(modChannel);
    };
  }, [userDisplayName, userId, isAdmin, onBanned]);

  // useEffect to fetch missing game sessions (avoid side effects in render)
  useEffect(() => {
    const ids = Array.from(missedSessionIdsRef.current);
    missedSessionIdsRef.current.clear();
    ids.forEach((msgId) => fetchMissingSession(msgId));
  });

  const initialScrollDoneRef = useRef(false);

  useEffect(() => {
    if (messages.length > 0 && !initialScrollDoneRef.current) {
      initialScrollDoneRef.current = true;
      messagesEndRef.current?.scrollIntoView({ behavior: "instant" as ScrollBehavior });
    }
  }, [messages]);

  // ── Scroll-restore after prepending older messages (runs before paint) ─────
  useLayoutEffect(() => {
    if (pendingScrollRestoreRef.current == null) return;
    const container = messagesContainerRef.current;
    if (container) {
      const prevHeight = pendingScrollRestoreRef.current;
      container.scrollTop = container.scrollHeight - prevHeight;
    }
    pendingScrollRestoreRef.current = null;
    // Clear the "just prepended" guard on the next tick so the auto-scroll
    // effect that fires from the same render is skipped.
    const t = setTimeout(() => { justPrependedRef.current = false; }, 0);
    return () => clearTimeout(t);
  }, [messages]);

  // Track previous message list to detect prepend vs append
  const prevMessagesRef = useRef<Message[]>([]);

  useEffect(() => {
    if (!initialScrollDoneRef.current) return;

    const prev = prevMessagesRef.current;
    const curr = messages;
    prevMessagesRef.current = curr;

    // Skip entirely if we just prepended older messages — the layout effect
    // above has already restored the scroll position.
    if (justPrependedRef.current) return;

    // If the first message changed → messages were PREPENDED (older load)
    if (prev.length > 0 && curr.length > prev.length && curr[0]?.id !== prev[0]?.id) {
      return;
    }

    const lastMsg = curr[curr.length - 1];
    const isOwnMessage = lastMsg?.sender_id === userId;

    const container = messagesContainerRef.current;
    const distFromBottom = container
      ? container.scrollHeight - container.scrollTop - container.clientHeight
      : 0;
    const isNearBottom = distFromBottom < 150;

    if (isOwnMessage && isNearBottom) {
      // Auto-scroll only when user was already near the bottom
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      setShowScrollDown(false);
      setUnreadCount(0);
    } else if (isOwnMessage) {
      // Own message sent while scrolled up — don't jump
      setShowScrollDown(true);
    } else {
      // Other person's message — never auto-scroll
      setShowScrollDown(true);
      setUnreadCount(prev => prev + 1);
    }
  }, [messages, userId]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const handleScroll = () => {
      const distFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
      const scrolledUp = distFromBottom > 200;
      setShowScrollDown(scrolledUp);
      if (!scrolledUp) setUnreadCount(0);
      // Load older messages when scrolled within 80px of the top
      if (container.scrollTop < 80) loadOlderMessages();
    };
    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, [loadOlderMessages]);

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/") || item.kind === "file") {
          const file = item.getAsFile();
          if (!file) continue;
          e.preventDefault();
          const ft = detectFileType(file);
          if (ft === "image" || ft === "video" || ft === "gif" || ft === "spoiler" || (!["pdf","doc","xls","ppt","zip","html","txt","code","file","audio"].includes(ft))) {
            // Image/video — add to imageFiles (up to 5)
            const cur = imageFilesRef.current;
            if (cur.length >= 5) { toast({ title: "Maximum 5 files reached" }); break; }
            const url = createTrackedObjectUrl(file);
            setImageFiles(prev => [...prev, file]);
            setImagePreviews(prev => [...prev, url]);
            setSpoilerStates(prev => [...prev, false]);
            setImageFile(null); setImagePreview(null);
          } else {
            // Non-media single file
            setImageFile(file);
            if (ft === "audio") setImagePreview("audio-file");
            else setImagePreview("file-" + ft);
            setImageFiles([]); setImagePreviews([]); setSpoilerStates([]);
          }
          break;
        }
      }
    };
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [createTrackedObjectUrl]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    const sh = textarea.scrollHeight;
    if (sh > 0) {
      textarea.style.height = Math.min(Math.max(sh, 32), 200) + "px";
      setIsMultiline(sh > 44);
    } else {
      setIsMultiline(false);
    }
  }, [text, mobileView, activeConversationId]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer.files);
    if (dropped.length === 0) return;
    const mediaFiles = dropped.filter(f => f.type.startsWith("image/") || f.type.startsWith("video/"));
    const nonMedia = dropped.find(f => !f.type.startsWith("image/") && !f.type.startsWith("video/"));
    if (mediaFiles.length > 0) {
      const cur = imageFilesRef.current;
      const remaining = 5 - cur.length;
      if (remaining <= 0) { toast({ title: "Maximum 5 files reached" }); return; }
      const toAdd = mediaFiles.slice(0, remaining);
      if (mediaFiles.length > remaining) toast({ title: "Maximum 5 files", description: `Only ${remaining} more added.` });
      setImageFiles(prev => [...prev, ...toAdd]);
      setImagePreviews(prev => [...prev, ...toAdd.map(f => createTrackedObjectUrl(f))]);
      setSpoilerStates(prev => [...prev, ...toAdd.map(() => false)]);
      setImageFile(null); setImagePreview(null);
      return;
    }
    if (nonMedia) {
      const ft = detectFileType(nonMedia);
      setImageFile(nonMedia);
      if (ft === "audio") setImagePreview("audio-file");
      else if (["pdf", "doc", "xls", "ppt", "zip", "html", "txt", "code", "file"].includes(ft)) setImagePreview("file-" + ft);
      else setImagePreview(createTrackedObjectUrl(nonMedia));
      setImageFiles([]); setImagePreviews([]); setSpoilerStates([]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const all = Array.from(e.target.files || []);
    if (all.length === 0) return;
    if (fileInputRef.current) fileInputRef.current.value = "";
    const mediaFiles = all.filter(f => f.type.startsWith("image/") || f.type.startsWith("video/"));
    const nonMedia = all.find(f => !f.type.startsWith("image/") && !f.type.startsWith("video/"));
    if (nonMedia) {
      const ft = detectFileType(nonMedia);
      setImageFile(nonMedia);
      if (ft === "audio") setImagePreview("audio-file");
      else if (["pdf", "doc", "xls", "ppt", "zip", "html", "txt", "code", "file"].includes(ft)) setImagePreview("file-" + ft);
      else setImagePreview(createTrackedObjectUrl(nonMedia));
      setImageFiles([]); setImagePreviews([]); setSpoilerStates([]);
      return;
    }
    if (mediaFiles.length === 0) return;
    const cur = imageFilesRef.current;
    const remaining = 5 - cur.length;
    if (remaining <= 0) { toast({ title: "Maximum 5 files reached" }); return; }
    const toAdd = mediaFiles.slice(0, remaining);
    if (mediaFiles.length > remaining) toast({ title: "Maximum 5 files", description: `Only ${remaining} more added.` });
    setImageFiles(prev => [...prev, ...toAdd]);
    setImagePreviews(prev => [...prev, ...toAdd.map(f => createTrackedObjectUrl(f))]);
    setSpoilerStates(prev => [...prev, ...toAdd.map(() => false)]);
    setImageFile(null); setImagePreview(null);
  };

  const clearImage = useCallback(() => {
    if (imagePreview && imagePreview !== "audio-file") revokeTrackedObjectUrl(imagePreview);
    setImagePreview(null); setImageFile(null);
    imagePreviews.forEach(u => revokeTrackedObjectUrl(u));
    setImageFiles([]); setImagePreviews([]); setSpoilerStates([]); setIsSpoiler(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [imagePreview, imagePreviews, revokeTrackedObjectUrl]);

  const removeFile = useCallback((i: number) => {
    setImagePreviews(prev => { revokeTrackedObjectUrl(prev[i]); return prev.filter((_, idx) => idx !== i); });
    setImageFiles(prev => prev.filter((_, idx) => idx !== i));
    setSpoilerStates(prev => prev.filter((_, idx) => idx !== i));
  }, [revokeTrackedObjectUrl]);

  const toggleSpoilerFile = useCallback((i: number) => {
    setSpoilerStates(prev => prev.map((s, idx) => idx === i ? !s : s));
  }, []);

  const { groupFirstIds, groupSkipIds, msgIdToGroup, msgIdToGroupAll } = useMemo(() => {
    const map = new Map<string, Message[]>();
    const firstSeen = new Map<string, string>();

    // 1. Explicit __GROUP__: multi-select sends
    for (const m of messages) {
      if (!m.content?.startsWith("__GROUP__:")) continue;
      const gId = m.content.slice(10);
      const key = `${m.sender_id}:${gId}`;
      if (!map.has(key)) { map.set(key, []); firstSeen.set(key, m.id); }
      map.get(key)!.push(m);
    }

    // 2. Auto-group consecutive image/video messages from same sender (4+)
    const isAutoGroupable = (m: Message) =>
      !!m.image_url && !m.content &&
      (m.file_type === "image" || m.file_type === "video" || m.file_type === "spoiler" || m.file_type === "gif" || !m.file_type);

    let streak: Message[] = [];
    const flushStreak = () => {
      if (streak.length >= 4) {
        const key = `AUTO:${streak[0].id}`;
        map.set(key, [...streak]);
        firstSeen.set(key, streak[0].id);
      }
      streak = [];
    };
    for (const m of messages) {
      if (m.content?.startsWith("__GROUP__:")) { flushStreak(); continue; }
      if (isAutoGroupable(m)) {
        if (streak.length === 0 || streak[streak.length - 1].sender_id === m.sender_id) {
          streak.push(m);
        } else {
          flushStreak();
          streak = [m];
        }
      } else {
        flushStreak();
      }
    }
    flushStreak();

    const groupFirstIds = new Set(firstSeen.values());
    const groupSkipIds = new Set<string>();
    const msgIdToGroup = new Map<string, Message[]>();
    const msgIdToGroupAll = new Map<string, Message[]>();
    for (const [key, msgs] of map.entries()) {
      msgs.slice(1).forEach(m2 => groupSkipIds.add(m2.id));
      const firstId = firstSeen.get(key)!;
      msgIdToGroup.set(firstId, msgs);
      // Map every member id to the full group so we can detect album replies
      for (const gm of msgs) msgIdToGroupAll.set(gm.id, msgs);
    }
    return { groupFirstIds, groupSkipIds, msgIdToGroup, msgIdToGroupAll };
  }, [messages]);

  const uploadFile = async (file: File): Promise<string | null> => {
    try {
      const ext = file.name.split(".").pop();
      const path = `${userId}/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("chat-images").upload(path, file);
      if (error) { toast({ title: "Upload failed", description: error.message, variant: "destructive" }); return null; }
      const { data } = supabase.storage.from("chat-images").getPublicUrl(path);
      return data.publicUrl;
    } catch { toast({ title: "Upload failed", variant: "destructive" }); return null; }
  };

  const uploadFileToSupabase = async (file: File): Promise<{ url: string; fileType: string; meta: string } | null> => {
    setUploadProgress(0);
    try {
      const ext = file.name.split(".").pop() || "bin";
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${userId}/${Date.now()}_${safeName}`;
      // Upload to dedicated chat-files bucket
      const { error } = await supabase.storage.from("chat-files").upload(path, file);
      if (error) {
        toast({ title: "Upload failed", description: error.message, variant: "destructive" });
        setUploadProgress(null);
        return null;
      }
      const { data } = supabase.storage.from("chat-files").getPublicUrl(path);
      setUploadProgress(null);
      const fileType = detectFileType(file);
      const meta = `${file.name}|${file.size}`;
      return { url: data.publicUrl, fileType, meta };
    } catch (err) {
      toast({ title: "Upload failed", description: err instanceof Error ? err.message : "Unknown error", variant: "destructive" });
      setUploadProgress(null);
      return null;
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/mpeg" });
        if (isMountedRef.current) { setVoiceBlob(blob); setVoicePreviewUrl(createTrackedObjectUrl(blob)); }
      };
      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setIsRecording(true); setRecordingTime(0);
      recordingIntervalRef.current = setInterval(() => setRecordingTime((t) => t + 1), 1000);
    } catch { toast({ title: "Microphone access denied", variant: "destructive" }); }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
    if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
  };

  const cancelVoice = useCallback(() => {
    setVoiceBlob(null);
    if (voicePreviewUrl) revokeTrackedObjectUrl(voicePreviewUrl);
    setVoicePreviewUrl(null); setRecordingTime(0);
  }, [voicePreviewUrl, revokeTrackedObjectUrl]);

  const handleSelectConversation = useCallback((convId: string) => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    broadcastTyping(false);
    setActiveConversationId(convId);
    setMobileView("chat");
    setShowPresencePopup(false);
    setShowAiPopup(false);
    setShowVideoCallPopup(false);
    setReplyTo(null);
    setEditingMessage(null);
    setEditText("");
    setEditBubbleWidth(null);
    setActionMenuState(null);
    setEmojiPickerState(null);
    setSeenByModalMsg(null);
    setReactionsModalMsgId(null);
    setShowSlashMenu(false);
    setMentionMatch(null);
    setMentionActiveIndex(0);
    setFirstUnreadId(null);
    initialScrollDoneRef.current = false;
    let latest: Message | null = null;
    for (let i = allMessages.length - 1; i >= 0; i--) {
      if (getConversationKey(allMessages[i].conversation_id) === convId) {
        latest = allMessages[i];
        break;
      }
    }
    markConversationSeen(convId, latest);
  }, [allMessages, markConversationSeen, broadcastTyping]);

  const handleStartDirectChat = useCallback(
    async (target: UserProfile) => {
      if (target.id === userId) return;
      const dmKey = buildDmKey(userId, target.id);
      if (!dmKey) return;

      const existing = rawConversations.find(
        (c) => c.type === "dm" && c.dm_key === dmKey
      );
      if (existing) {
        handleSelectConversation(existing.id);
        return;
      }

      if (!isSupabaseConfigured) {
        const created = demoCreateOrGetDm(userId, target.id);
        if (created) handleSelectConversation(created.id);
        return;
      }

      const { data: foundRow } = await (supabase.from("conversations" as any) as any)
        .select("*")
        .eq("dm_key", dmKey)
        .maybeSingle();

      if (foundRow) {
        setRawConversations((prev) =>
          prev.some((c) => c.id === foundRow.id) ? prev : [foundRow as ConversationRow, ...prev]
        );
        handleSelectConversation((foundRow as ConversationRow).id);
        return;
      }

      const { data: inserted, error: insertErr } = await (supabase.from("conversations" as any) as any)
        .insert({
          type: "dm",
          dm_key: dmKey,
          created_by: userId,
        })
        .select("*")
        .single();

      if (insertErr || !inserted) {
        throw new Error(insertErr?.message || "Could not create direct chat.");
      }

      const conv = inserted as ConversationRow;
      await (supabase.from("conversation_members" as any) as any).insert([
        { conversation_id: conv.id, user_id: userId, role: "owner" },
        { conversation_id: conv.id, user_id: target.id, role: "member" },
      ]);

      setRawConversations((prev) => [conv, ...prev]);
      setRawConversationMembers((prev) => [
        ...prev,
        { conversation_id: conv.id, user_id: userId, role: "owner", joined_at: new Date().toISOString() },
        { conversation_id: conv.id, user_id: target.id, role: "member", joined_at: new Date().toISOString() },
      ]);
      handleSelectConversation(conv.id);
    },
    [userId, rawConversations, handleSelectConversation]
  );

  // Allow deep-linking to a direct chat from Instagram-style profile "Message" buttons
  useEffect(() => {
    const dmUserId = new URLSearchParams(location.search).get("dm");
    if (!dmUserId || dmUserId === userId) return;
    const target = profilesMap[dmUserId];
    if (!target) return;
    void handleStartDirectChat(target);
    const next = new URLSearchParams(location.search);
    next.delete("dm");
    const nextSearch = next.toString();
    window.history.replaceState({}, "", `${location.pathname}${nextSearch ? `?${nextSearch}` : ""}`);
  }, [location.pathname, location.search, profilesMap, userId, handleStartDirectChat]);

  const handleCreateGroup = useCallback(
    async (name: string, description: string, memberIds: string[]) => {
      if (!isSupabaseConfigured) {
        const created = demoCreateGroup(userId, name, description || null, memberIds);
        handleSelectConversation(created.id);
        toast({ title: `Group "${created.name}" created` });
        return;
      }

      const { data: inserted, error } = await (supabase.from("conversations" as any) as any)
        .insert({
          type: "group",
          name,
          description: description || null,
          created_by: userId,
        })
        .select("*")
        .single();

      if (error || !inserted) {
        throw new Error(error?.message || "Could not create group.");
      }

      const conv = inserted as ConversationRow;
      const memberPayload = [
        { conversation_id: conv.id, user_id: userId, role: "owner" },
        ...memberIds.map((uid) => ({
          conversation_id: conv.id,
          user_id: uid,
          role: "member",
        })),
      ];
      await (supabase.from("conversation_members" as any) as any).insert(memberPayload);

      const now = new Date().toISOString();
      setRawConversations((prev) => [conv, ...prev]);
      setRawConversationMembers((prev) => [
        ...prev,
        { conversation_id: conv.id, user_id: userId, role: "owner", joined_at: now },
        ...memberIds.map((uid) => ({
          conversation_id: conv.id,
          user_id: uid,
          role: "member" as const,
          joined_at: now,
        })),
      ]);
      handleSelectConversation(conv.id);
      toast({ title: `Group "${name}" created` });
    },
    [userId, handleSelectConversation]
  );

  const handleAddGroupMember = useCallback(async (conversationId: string, targetUserId: string) => {
    if (!isSupabaseConfigured) {
      demoAddGroupMember(conversationId, targetUserId);
      toast({ title: "Member added to group" });
      return;
    }
    const { error } = await (supabase.from("conversation_members" as any) as any).insert({
      conversation_id: conversationId,
      user_id: targetUserId,
      role: "member",
    });
    if (error) {
      toast({ title: "Could not add member", description: error.message, variant: "destructive" });
      return;
    }
    setRawConversationMembers((prev) => [
      ...prev,
      {
        conversation_id: conversationId,
        user_id: targetUserId,
        role: "member",
        joined_at: new Date().toISOString(),
      },
    ]);
    toast({ title: "Member added to group" });
  }, []);

  const handleRemoveGroupMember = useCallback(async (conversationId: string, targetUserId: string) => {
    if (!isSupabaseConfigured) {
      demoRemoveGroupMember(conversationId, targetUserId);
      toast({ title: "Member removed" });
      return;
    }
    const { error } = await (supabase.from("conversation_members" as any) as any)
      .delete()
      .eq("conversation_id", conversationId)
      .eq("user_id", targetUserId);
    if (error) {
      toast({ title: "Could not remove member", description: error.message, variant: "destructive" });
      return;
    }
    setRawConversationMembers((prev) =>
      prev.filter((m) => !(m.conversation_id === conversationId && m.user_id === targetUserId))
    );
    toast({ title: "Member removed" });
  }, []);

  const handleLeaveGroup = useCallback(
    async (conversationId: string) => {
      await handleRemoveGroupMember(conversationId, userId);
      setActiveConversationId(GLOBAL_CONVERSATION_ID);
      setMobileView("list");
    },
    [handleRemoveGroupMember, userId]
  );

  const sendVoice = async () => {
    if (!voiceBlob || isMuted) return;
    setSending(true);
    try {
      const file = new File([voiceBlob], `voice-${Date.now()}.mp3`, { type: "audio/mpeg" });
      const url = await uploadFile(file);
      if (url) {
        const optimisticId = `optimistic-${Date.now()}`;
        const optimisticMsg = { id: optimisticId, sender_id: userId, content: null, image_url: url, reply_to_id: replyTo?.id || null, file_type: "audio", conversation_id: activeConversationDbId, created_at: new Date().toISOString(), seen_at: null, edited_at: null } as unknown as Message;
        setMessages((prev) => [...prev, optimisticMsg]);
        const { data: inserted } = await supabase.from("messages").insert({ sender_id: userId, content: null, image_url: url, reply_to_id: replyTo?.id || null, file_type: "audio", conversation_id: activeConversationDbId } as MessageInsert).select().single();
        if (inserted) {
          setMessages((prev) => prev.map((m) => m.id === optimisticId ? (inserted as unknown as Message) : m));
          backupToDiscord({ content: null, image_url: url, file_type: "audio", reply_to_content: replyTo?.content || null, reply_to_sender: replyTo ? getProfileName(replyTo.sender_id) : null, timestamp: (inserted as any).created_at || new Date().toISOString() });
        } else setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        setReplyTo(null);
      }
    } catch { toast({ title: "Failed to send voice message", variant: "destructive" }); }
    finally { cancelVoice(); setSending(false); }
  };

  const recordGameResult = async (player: string, gameType: string, result: "win" | "loss" | "draw") => {
    try { await supabase.rpc("record_game_result", { p_player: player, p_game_type: gameType, p_result: result }); } catch { /* ignore */ }
  };

  const resolveTargetProfile = (identifier: string): UserProfile | null => {
    const clean = identifier.trim().replace(/^@+/, "").toLowerCase();
    if (!clean) return null;
    return (
      membersList.find(
        (m) =>
          m.id !== userId &&
          (m.username.toLowerCase() === clean || m.full_name.toLowerCase() === clean)
      ) || null
    );
  };

  const broadcastModeration = (payload: {
    action: "mute" | "unmute" | "ban" | "unban";
    targetUsername: string;
    targetUserId: string;
    reason?: string;
  }) => {
    moderationChannelRef.current?.send({
      type: "broadcast",
      event: "moderation",
      payload: { ...payload, actor: userDisplayName },
    });
  };

  const upsertMuteRecord = async (targetKey: string, isMutedFlag: boolean) => {
    const nowIso = new Date().toISOString();
    const record: DB["public"]["Tables"]["mute_status"]["Insert"] = isMutedFlag
      ? { muted_user: targetKey, muted_by: userDisplayName, is_muted: true, muted_at: nowIso, unmuted_at: null }
      : { muted_user: targetKey, muted_by: userDisplayName, is_muted: false, unmuted_at: nowIso };

    const { error } = await supabase
      .from("mute_status")
      .upsert(record, { onConflict: "muted_user" });

    if (!error) return;

    // Fallback when unique constraint is absent or case differs in existing row
    const { data: existing } = await supabase
      .from("mute_status")
      .select("id")
      .ilike("muted_user", targetKey)
      .maybeSingle();

    if (existing?.id) {
      const { error: updErr } = await supabase
        .from("mute_status")
        .update(record)
        .eq("id", existing.id);
      if (updErr) throw updErr;
    } else {
      const { error: insErr } = await supabase.from("mute_status").insert(record);
      if (insErr) throw insErr;
    }
  };

  const upsertBanRecord = async (targetKey: string, isBannedFlag: boolean, reason?: string) => {
    const nowIso = new Date().toISOString();
    const record = isBannedFlag
      ? { banned_user: targetKey, banned_by: userDisplayName, is_banned: true, banned_at: nowIso, unbanned_at: null, reason: reason || "Banned by admin" }
      : { banned_user: targetKey, banned_by: userDisplayName, is_banned: false, unbanned_at: nowIso };

    const { error } = await (supabase as any)
      .from("banned_users")
      .upsert(record, { onConflict: "banned_user" });

    if (!error) return;

    // Fallback when unique constraint is absent or case differs in existing row
    const { data: existing } = await (supabase as any)
      .from("banned_users")
      .select("id")
      .ilike("banned_user", targetKey)
      .maybeSingle();

    if (existing?.id) {
      const { error: updErr } = await (supabase as any)
        .from("banned_users")
        .update(record)
        .eq("id", existing.id);
      if (updErr) throw updErr;
    } else {
      const { error: insErr } = await (supabase as any).from("banned_users").insert(record);
      if (insErr) throw insErr;
    }
  };

  const handleMuteUser = async (target: UserProfile) => {
    if (!isAdmin || target.id === userId || target.is_admin) return;
    const key = target.username.toLowerCase();
    try {
      await upsertMuteRecord(key, true);
      setMutedUsersSet((prev) => new Set([...prev, key]));
      broadcastModeration({ action: "mute", targetUsername: key, targetUserId: target.id });
      toast({ title: `${target.full_name} (@${target.username}) has been muted` });
    } catch (err: unknown) {
      toast({
        title: "Failed to mute member",
        description: err instanceof Error ? err.message : "Database permission error",
        variant: "destructive",
      });
    }
  };

  const handleUnmuteUser = async (target: UserProfile) => {
    if (!isAdmin) return;
    const key = target.username.toLowerCase();
    try {
      await upsertMuteRecord(key, false);
      setMutedUsersSet((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
      broadcastModeration({ action: "unmute", targetUsername: key, targetUserId: target.id });
      toast({ title: `${target.full_name} (@${target.username}) has been unmuted` });
    } catch (err: unknown) {
      toast({
        title: "Failed to unmute member",
        description: err instanceof Error ? err.message : "Database permission error",
        variant: "destructive",
      });
    }
  };

  const handleBanUser = async (target: UserProfile, reason = "Banned by admin") => {
    if (!isAdmin || target.id === userId || target.is_admin) return;
    const key = target.username.toLowerCase();
    try {
      await upsertBanRecord(key, true, reason);
      setBannedUsersSet((prev) => new Set([...prev, key]));
      broadcastModeration({ action: "ban", targetUsername: key, targetUserId: target.id, reason });
      toast({ title: `${target.full_name} (@${target.username}) has been banned` });
    } catch (err: unknown) {
      toast({
        title: "Failed to ban member",
        description: err instanceof Error ? err.message : "Database permission error",
        variant: "destructive",
      });
    }
  };

  const handleUnbanUser = async (target: UserProfile) => {
    if (!isAdmin) return;
    const key = target.username.toLowerCase();
    try {
      await upsertBanRecord(key, false);
      setBannedUsersSet((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
      broadcastModeration({ action: "unban", targetUsername: key, targetUserId: target.id });
      toast({ title: `${target.full_name} (@${target.username}) has been unbanned` });
    } catch (err: unknown) {
      toast({
        title: "Failed to unban member",
        description: err instanceof Error ? err.message : "Database permission error",
        variant: "destructive",
      });
    }
  };

  const deleteStorageFile = async (imageUrl: string) => {
    // Extract storage path from public URL for both buckets
    try {
      const filesMatch = imageUrl.match(/chat-files\/(.+?)(\?|$)/);
      if (filesMatch) {
        await supabase.storage.from("chat-files").remove([decodeURIComponent(filesMatch[1])]);
        return;
      }
      const imagesMatch = imageUrl.match(/chat-images\/(.+?)(\?|$)/);
      if (imagesMatch) {
        await supabase.storage.from("chat-images").remove([decodeURIComponent(imagesMatch[1])]);
      }
    } catch { /* ignore storage errors — message deletion still proceeds */ }
  };

  const handleClear = async (count?: number) => {
    if (count && count > 0) {
      // Strictly scope /clear N to the active conversation only
      let query = supabase
        .from("messages")
        .select("id, image_url")
        .order("created_at", { ascending: true })
        .limit(count);
      query = activeConversationDbId
        ? query.eq("conversation_id", activeConversationDbId)
        : query.is("conversation_id", null);
      const { data: oldest, error: fetchErr } = await query;
      if (fetchErr || !oldest || oldest.length === 0) {
        toast({ title: "No messages to clear" });
        return;
      }
      const toDeleteIds = oldest.map((m: { id: string }) => m.id);
      await Promise.all(
        oldest
          .filter((m: { image_url: string | null }) => m.image_url)
          .map((m: { image_url: string | null }) => deleteStorageFile(m.image_url!))
      );
      const { error } = await supabase.from("messages").delete().in("id", toDeleteIds);
      if (!error) {
        setMessages((prev) => prev.filter((m) => !toDeleteIds.includes(m.id)));
        toast({ title: `Cleared ${oldest.length} oldest messages` });
      }
    } else {
      // Strictly scope /clear to the active conversation only (never wipe other chats!)
      const withFiles = messages.filter(m => m.image_url);
      await Promise.all(withFiles.map(m => deleteStorageFile(m.image_url!)));
      let delQuery = supabase.from("messages").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      delQuery = activeConversationDbId
        ? delQuery.eq("conversation_id", activeConversationDbId)
        : delQuery.is("conversation_id", null);
      const { error } = await delQuery;
      if (!error) {
        setMessages((prev) => prev.filter((m) => (m.conversation_id ?? null) !== activeConversationDbId));
        toast({ title: "Chat cleared" });
      }
    }
  };
  const handleClearRecent = async (count: number) => {
    if (count <= 0) { toast({ title: "Please specify a positive number" }); return; }
    // Admin can target any message; non-admin only their own
    const sorted = [...messages]
      .filter((m) => isAdmin || m.sender_id === userId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const toDelete = sorted.slice(0, count);
    const toDeleteIds = toDelete.map((m) => m.id);
    if (toDeleteIds.length > 0) {
      await Promise.all(toDelete.filter(m => m.image_url).map(m => deleteStorageFile(m.image_url!)));
      const { error } = isAdmin
        ? await supabase.from("messages").delete().in("id", toDeleteIds)
        : await supabase.from("messages").delete().in("id", toDeleteIds).eq("sender_id", userId);
      if (!error) {
        setMessages((prev) => prev.filter((m) => !toDeleteIds.includes(m.id)));
        toast({ title: `Cleared ${toDeleteIds.length} most recent messages` });
      }
    } else {
      toast({ title: "No messages to clear" });
    }
  };
  const handleClearImages = async () => {
    const imgMsgs = messages.filter((m) =>
      m.image_url &&
      (m.file_type === "image" || (!m.file_type && detectFileTypeFromUrl(m.image_url) === "image")) &&
      (isAdmin || m.sender_id === userId)
    );
    await Promise.all(imgMsgs.map(m => deleteStorageFile(m.image_url!)));
    const imgIds = imgMsgs.map((m) => m.id);
    if (imgIds.length > 0) {
      const { error } = isAdmin
        ? await supabase.from("messages").delete().in("id", imgIds)
        : await supabase.from("messages").delete().in("id", imgIds).eq("sender_id", userId);
      if (!error) setMessages((prev) => prev.filter((m) => !imgIds.includes(m.id)));
    }
    toast({ title: "Images cleared" });
  };
  const handleClearVideos = async () => {
    const vidMsgs = messages.filter((m) =>
      m.image_url &&
      (m.file_type === "video" || detectFileTypeFromUrl(m.image_url) === "video") &&
      (isAdmin || m.sender_id === userId)
    );
    await Promise.all(vidMsgs.map(m => deleteStorageFile(m.image_url!)));
    const vidIds = vidMsgs.map((m) => m.id);
    if (vidIds.length > 0) {
      const { error } = isAdmin
        ? await supabase.from("messages").delete().in("id", vidIds)
        : await supabase.from("messages").delete().in("id", vidIds).eq("sender_id", userId);
      if (!error) setMessages((prev) => prev.filter((m) => !vidIds.includes(m.id)));
    }
    toast({ title: "Videos cleared" });
  };
  const handleClearMedia = async () => {
    const mediaMsgs = messages.filter((m) => m.image_url && (isAdmin || m.sender_id === userId));
    await Promise.all(mediaMsgs.map(m => deleteStorageFile(m.image_url!)));
    const mediaIds = mediaMsgs.map((m) => m.id);
    if (mediaIds.length > 0) {
      const { error } = isAdmin
        ? await supabase.from("messages").delete().in("id", mediaIds)
        : await supabase.from("messages").delete().in("id", mediaIds).eq("sender_id", userId);
      if (!error) setMessages((prev) => prev.filter((m) => !mediaIds.includes(m.id)));
    }
    toast({ title: "Media cleared" });
  };
  const handleClearGames = async () => {
    const gameMsgs = messages.filter((m) => isGameMessage(m.content) && (isAdmin || m.sender_id === userId));
    const gameIds = gameMsgs.map((m) => m.id);
    if (gameIds.length > 0) {
      const { error } = isAdmin
        ? await supabase.from("messages").delete().in("id", gameIds)
        : await supabase.from("messages").delete().in("id", gameIds).eq("sender_id", userId);
      if (!error) setMessages((prev) => prev.filter((m) => !gameIds.includes(m.id)));
    }
    toast({ title: "Games & leaderboard cleared" });
  };
  const handleClearFiles = async () => {
    const fileMsgs = messages.filter((m) =>
      m.image_url &&
      ["pdf", "doc", "xls", "ppt", "zip", "html", "txt", "code", "file"].includes(m.file_type || "") &&
      (isAdmin || m.sender_id === userId)
    );
    await Promise.all(fileMsgs.map(m => deleteStorageFile(m.image_url!)));
    const fileIds = fileMsgs.map((m) => m.id);
    if (fileIds.length > 0) {
      const { error } = isAdmin
        ? await supabase.from("messages").delete().in("id", fileIds)
        : await supabase.from("messages").delete().in("id", fileIds).eq("sender_id", userId);
      if (!error) setMessages((prev) => prev.filter((m) => !fileIds.includes(m.id)));
    }
    toast({ title: `${fileIds.length} file${fileIds.length !== 1 ? "s" : ""} deleted from chat & storage` });
  };

  const handleClearAi = async () => {
    // AI-authored replies
    const aiMsgs = messages.filter((m) => m.file_type === "ai" || m.file_type === "ai-image");
    // User messages that mention @ai / @ai-image
    const mentionMsgs = messages.filter((m) =>
      !!m.content && (AI_MENTION_REGEX.test(m.content) || AI_IMAGE_REGEX.test(m.content)) &&
      m.file_type !== "ai" && m.file_type !== "ai-image"
    );
    // User messages the AI replied to (referenced by an AI message's reply_to_id)
    const repliedToIds = new Set(aiMsgs.map((m) => m.reply_to_id).filter(Boolean) as string[]);
    const repliedToMsgs = messages.filter((m) => repliedToIds.has(m.id));

    const toDeleteMap = new Map<string, Message>();
    [...aiMsgs, ...mentionMsgs, ...repliedToMsgs].forEach((m) => toDeleteMap.set(m.id, m));
    // Non-admins can only clear their own AI interactions (messages stored under their own sender_id).
    const toDelete = Array.from(toDeleteMap.values()).filter((m) => isAdmin || m.sender_id === userId);
    const toDeleteIds = toDelete.map((m) => m.id);

    if (toDeleteIds.length === 0) {
      toast({ title: "No AI messages to clear" });
      return;
    }
    await Promise.all(toDelete.filter((m) => m.image_url).map((m) => deleteStorageFile(m.image_url!)));
    const { error } = isAdmin
      ? await supabase.from("messages").delete().in("id", toDeleteIds)
      : await supabase.from("messages").delete().in("id", toDeleteIds).eq("sender_id", userId);
    if (!error) {
      setMessages((prev) => prev.filter((m) => !toDeleteIds.includes(m.id)));
      toast({ title: `Cleared ${toDeleteIds.length} AI-related message${toDeleteIds.length !== 1 ? "s" : ""}` });
    } else {
      toast({ title: "Couldn't clear AI messages", description: error.message, variant: "destructive" });
    }
  };

  const handleRPSMove = async (session: GameSession, choice: RPSChoice) => {
    const state = session.state as unknown as RPSState;
    const isPlayer1 = state.player1 === userDisplayName;
    const newState = { ...state };
    if (!state.player2 && !isPlayer1) newState.player2 = userDisplayName;
    if (isPlayer1) newState.choice1 = choice;
    else if (newState.player2 === userDisplayName) newState.choice2 = choice;
    else return;
    if (newState.choice1 && newState.choice2) {
      const result = getRPSWinner(newState.choice1, newState.choice2);
      newState.result = result === "draw" ? "draw" : result === "a" ? "player1" : "player2";
      const winnerName = result === "draw" ? null : result === "a" ? state.player1 : (newState.player2 || "Opponent");
      await supabase.from("game_sessions").update({ state: newState as unknown as Json, status: "finished", winner: winnerName || "draw", updated_at: new Date().toISOString() }).eq("id", session.id);
      if (result !== "draw") {
        const winner = result === "a" ? state.player1 : (newState.player2 || "Opponent");
        const loser = winner === state.player1 ? (newState.player2 || "Opponent") : state.player1;
        await recordGameResult(winner, "rps", "win"); await recordGameResult(loser, "rps", "loss");
      } else { await recordGameResult(state.player1, "rps", "draw"); if (newState.player2) await recordGameResult(newState.player2, "rps", "draw"); }
    } else {
      await supabase.from("game_sessions").update({ state: newState as unknown as Json, status: "active", updated_at: new Date().toISOString() }).eq("id", session.id);
    }
  };

  const handleTTTMove = async (session: GameSession, index: number) => {
    const state = session.state as unknown as TTTState;
    const board = [...(state.board || Array(9).fill(null))];
    const newState = { ...state };

    if (!state.player2 && state.player1 !== userDisplayName) {
      newState.player2 = userDisplayName;
      if (!newState.currentTurn || newState.currentTurn === "__waiting__") {
        newState.currentTurn = userDisplayName;
      }
    }

    if (newState.currentTurn !== userDisplayName) return;
    if (board[index]) return;

    const mySymbol = newState.player1 === userDisplayName ? "X" : "O";
    board[index] = mySymbol;
    newState.board = board;
    const opponent = newState.player1 === userDisplayName ? (newState.player2 || "__waiting__") : newState.player1;
    newState.currentTurn = opponent;

    const winner = checkTTTWinner(board);
    const isDraw = !winner && board.every(Boolean);
    if (winner || isDraw) {
      const winnerName = winner ? (winner === "X" ? newState.player1 : (newState.player2 || "Opponent")) : "draw";
      await supabase.from("game_sessions").update({ state: newState as unknown as Json, status: "finished", winner: winnerName, updated_at: new Date().toISOString() }).eq("id", session.id);
      if (!isDraw && winnerName !== "draw") {
        const loser = winnerName === newState.player1 ? (newState.player2 || "Opponent") : newState.player1;
        await recordGameResult(winnerName, "ttt", "win"); await recordGameResult(loser, "ttt", "loss");
      } else { await recordGameResult(newState.player1, "ttt", "draw"); if (newState.player2) await recordGameResult(newState.player2, "ttt", "draw"); }
    } else {
      await supabase.from("game_sessions").update({ state: newState as unknown as Json, status: "active", updated_at: new Date().toISOString() }).eq("id", session.id);
    }
  };

  const handleChessMove = async (session: GameSession, from: string, to: string, promotion?: string) => {
    const state = session.state as unknown as ChessState;

    if (from === "join" && to === "join") {
      if (state.player1 === userDisplayName || state.player2) return;
      const newState = { ...state, player2: userDisplayName };
      await supabase.from("game_sessions").update({ state: newState as unknown as Json, status: "active", updated_at: new Date().toISOString() }).eq("id", session.id);
      return;
    }

    const game = new Chess(state.fen || INITIAL_FEN);
    const isPlayer1 = state.player1 === userDisplayName;
    const isPlayer2 = state.player2 === userDisplayName;
    if (!isPlayer1 && !isPlayer2) return;
    const myColor = isPlayer1 ? "w" : "b";
    if (game.turn() !== myColor) return;

    try {
      const move = game.move({ from, to, promotion: promotion || undefined });
      if (!move) return;

      const newFen = game.fen();
      const newMoves = [...(state.moves || []), move.san];
      const newState: ChessState = { ...state, fen: newFen, moves: newMoves };

      if (game.isCheckmate()) {
        const loser = isPlayer1 ? (state.player2 || "Opponent") : state.player1;
        await supabase.from("game_sessions").update({ state: newState as unknown as Json, status: "finished", winner: userDisplayName, updated_at: new Date().toISOString() }).eq("id", session.id);
        await recordGameResult(userDisplayName, "chess", "win");
        await recordGameResult(loser, "chess", "loss");
      } else if (game.isStalemate() || game.isDraw()) {
        await supabase.from("game_sessions").update({ state: newState as unknown as Json, status: "finished", winner: "draw", updated_at: new Date().toISOString() }).eq("id", session.id);
        await recordGameResult(state.player1, "chess", "draw");
        if (state.player2) await recordGameResult(state.player2, "chess", "draw");
      } else {
        await supabase.from("game_sessions").update({ state: newState as unknown as Json, status: "active", updated_at: new Date().toISOString() }).eq("id", session.id);
      }
    } catch { /* invalid move */ }
  };

  const handleChessResign = async (session: GameSession) => {
    const state = session.state as unknown as ChessState;
    const opponent = state.player1 === userDisplayName ? (state.player2 || "Opponent") : state.player1;
    await supabase.from("game_sessions").update({ status: "finished", winner: `${opponent} (${userDisplayName} resigned)`, updated_at: new Date().toISOString() }).eq("id", session.id);
    await recordGameResult(opponent, "chess", "win");
    await recordGameResult(userDisplayName, "chess", "loss");
  };

  const handleChessNewGame = async (session: GameSession) => {
    const state = session.state as unknown as ChessState;
    const newState: ChessState = {
      fen: INITIAL_FEN,
      player1: state.player2 || userDisplayName,
      player2: state.player1 === (state.player2 || userDisplayName) ? null : state.player1,
      moves: [],
    };
    await supabase.from("game_sessions").update({ state: newState as unknown as Json, status: newState.player2 ? "active" : "waiting", winner: null, updated_at: new Date().toISOString() }).eq("id", session.id);
  };

  const mentionCandidates = useMemo(
    () =>
      mentionMatch
        ? getMentionCandidates({
            query: mentionMatch.query,
            conversationType: activeConversation.type,
            members: activeChatMembers,
            currentUserId: userId,
            onlineUserIds: visibleOnlineUserIds,
          })
        : [],
    [mentionMatch, activeConversation.type, activeChatMembers, userId, visibleOnlineUserIds]
  );

  useEffect(() => {
    setMentionActiveIndex((prev) =>
      mentionCandidates.length === 0 ? 0 : Math.min(prev, mentionCandidates.length - 1)
    );
  }, [mentionCandidates.length]);

  const updateMentionFromInput = useCallback((val: string, cursorPos: number) => {
    const match = extractMentionQuery(val, cursorPos);
    setMentionMatch(match);
    if (!match) setMentionActiveIndex(0);
  }, []);

  const handleMentionSelect = useCallback(
    (candidate: MentionCandidate) => {
      if (!mentionMatch) return;
      const { nextText, nextCursor } = applyMentionSelection(text, mentionMatch, candidate.handle);
      setText(nextText);
      setMentionMatch(null);
      setMentionActiveIndex(0);
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(nextCursor, nextCursor);
        }
      });
    },
    [mentionMatch, text]
  );

  const handleMentionProfileClick = useCallback(
    (handle: string) => {
      const clean = handle.toLowerCase();
      if (clean === "all" || clean === "ai" || clean === "ai-image") return;
      const target = membersList.find((m) => m.username.toLowerCase() === clean);
      if (target) setProfileCardUser(target);
    },
    [membersList]
  );

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);
    setShowSlashMenu(val.startsWith("/") && val.length >= 1);
    updateMentionFromInput(val, e.target.selectionStart ?? val.length);
    if (val.trim().length > 0) {
      broadcastTyping(true);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => broadcastTyping(false), 2000);
    } else {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      broadcastTyping(false);
    }
  };

  const handleSlashSelect = (cmd: string) => { setText(cmd); setShowSlashMenu(false); setMentionMatch(null); textareaRef.current?.focus(); };

  const handleCameraCaptureSend = async ({
    file,
    caption,
    isSpoiler: camSpoiler,
    isViewOnce: camViewOnce,
  }: CameraCaptureResult) => {
    setShowCameraModal(false);
    if (isMuted) {
      toast({ title: "You are muted by an admin", variant: "destructive" });
      return;
    }
    const baseFt = detectFileType(file);
    const ft = camSpoiler && baseFt === "image" ? "spoiler" : baseFt;
    const trimmedCaption = caption.trim() || null;

    setSending(true);
    try {
      if (!isSupabaseConfigured) {
        const previewUrl = await new Promise<string>((resolve) => {
          if (file.type.startsWith("image/") && file.size <= 4 * 1024 * 1024) {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : createTrackedObjectUrl(file));
            reader.onerror = () => resolve(createTrackedObjectUrl(file));
            reader.readAsDataURL(file);
          } else {
            resolve(createTrackedObjectUrl(file));
          }
        });
        const saved = demoInsertMessage({
          id: crypto.randomUUID(),
          sender_id: userId,
          content: trimmedCaption,
          image_url: previewUrl,
          reply_to_id: replyTo?.id || null,
          file_type: ft,
          created_at: new Date().toISOString(),
          seen_at: null,
          edited_at: null,
          group_id: null,
          is_spoiler: camSpoiler,
          is_view_once: camViewOnce,
          viewed_at: null,
          conversation_id: activeConversationDbId,
        });
        setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
        setReplyTo(null);
        return;
      }

      const uploadedUrl = await uploadFile(file);
      if (!uploadedUrl) return;
      const optimisticId = `optimistic-${Date.now()}`;
      const optimisticMsg: Message = {
        id: optimisticId,
        sender_id: userId,
        content: trimmedCaption,
        image_url: uploadedUrl,
        reply_to_id: replyTo?.id || null,
        file_type: ft,
        conversation_id: activeConversationDbId,
        created_at: new Date().toISOString(),
        seen_at: null,
        edited_at: null,
        is_view_once: camViewOnce,
      } as unknown as Message;
      setMessages((prev) => [...prev, optimisticMsg]);

      const encryptedCaption = await encrypt(trimmedCaption);
      const payload: any = {
        sender_id: userId,
        content: encryptedCaption,
        image_url: uploadedUrl,
        reply_to_id: replyTo?.id || null,
        file_type: ft,
        conversation_id: activeConversationDbId,
      };
      if (camViewOnce) payload.is_view_once = true;
      const { data: insertedMsg } = await supabase
        .from("messages")
        .insert(payload as MessageInsert)
        .select()
        .single();
      if (insertedMsg) {
        const decryptedInserted = { ...(insertedMsg as unknown as Message), content: trimmedCaption };
        setMessages((prev) => prev.map((m) => (m.id === optimisticId ? decryptedInserted : m)));
        backupToDiscord({
          content: trimmedCaption,
          image_url: uploadedUrl,
          file_type: ft,
          reply_to_content: replyTo?.content || null,
          reply_to_sender: replyTo ? getProfileName(replyTo.sender_id) : null,
          timestamp: (insertedMsg as any).created_at || new Date().toISOString(),
        });
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      }
      setReplyTo(null);
    } catch {
      toast({ title: "Failed to send camera media", variant: "destructive" });
    } finally {
      setSending(false);
      broadcastTyping(false);
    }
  };

  const scrollToMessage = async (msgId: string) => {
    const el = msgRefs.current[msgId];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMsgId(msgId);
      setTimeout(() => setHighlightedMsgId(null), 2000);
      return;
    }
    if (!isSupabaseConfigured) return;
    // Message not in DOM — fetch it from DB then load backwards within THIS conversation only
    const { data: target } = await supabase.from("messages").select("created_at, conversation_id").eq("id", msgId).single();
    if (!target) return;
    if (((target as { conversation_id?: string | null }).conversation_id ?? null) !== activeConversationDbId) return;
    const targetTs = (target as { created_at: string }).created_at;
    let cursor = oldestCursorRef.current;
    let found = false;
    while (cursor && new Date(targetTs) < new Date(cursor)) {
      let query = supabase
        .from("messages")
        .select("*")
        .order("created_at", { ascending: false })
        .lt("created_at", cursor)
        .gte("created_at", targetTs)
        .limit(40);
      query = activeConversationDbId
        ? query.eq("conversation_id", activeConversationDbId)
        : query.is("conversation_id", null);
      const { data: batch } = await query;
      if (!batch || batch.length === 0) break;
      const sorted = [...batch].reverse();
      const decrypted = await decryptMessages(sorted as unknown as Message[]);
      oldestCursorRef.current = decrypted[0].created_at;
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const fresh = decrypted.filter((m) => !existingIds.has(m.id));
        return [...fresh, ...prev];
      });
      if (decrypted.some((m) => m.id === msgId)) { found = true; break; }
      cursor = decrypted[0].created_at;
      if (batch.length < 40) break;
    }
    if (found || messages.some((m) => m.id === msgId)) {
      // Wait one frame for DOM to update
      requestAnimationFrame(() => {
        const domEl = msgRefs.current[msgId];
        if (domEl) {
          domEl.scrollIntoView({ behavior: "smooth", block: "center" });
          setHighlightedMsgId(msgId);
          setTimeout(() => setHighlightedMsgId(null), 2000);
        }
      });
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    setShowScrollDown(false);
    setUnreadCount(0);
  };

  // Fire-and-forget Discord backup
  // ── View-once handler ─────────────────────────────────────────────────────
  const openViewOnce = async (msg: Message) => {
    // a. Mark as viewed in DB
    await (supabase.from("messages") as any).update({ viewed_at: new Date().toISOString() }).eq("id", msg.id);
    // b. Optimistically update local state
    setMessages((prev) => prev.map((m) => m.id === msg.id ? { ...m, ...(({ viewed_at: new Date().toISOString() }) as any) } : m));
    // c. Open viewer in view-once (locked) mode
    const ft = msg.file_type || (msg.image_url ? detectFileTypeFromUrl(msg.image_url) : null);
    const type = ft === "video" ? "video" : "image";
    setMediaViewer({ url: msg.image_url!, type, msg, viewOnce: true } as any);
    // d. Auto-delete from storage after brief delay so viewer can load it
    const urlToDelete = msg.image_url!;
    setTimeout(() => { void deleteStorageFile(urlToDelete); }, 3000);
  };

  const backupToDiscord = (msg: {
    content: string | null;
    image_url: string | null;
    file_type: string | null;
    reply_to_content?: string | null;
    reply_to_sender?: string | null;
    timestamp: string;
  }) => {
    void backupSingleMessageToDiscord({
      sender: `${userFullName} (@${userDisplayName})`,
      senderUsername: userDisplayName,
      senderAvatar: profile.avatar_url || null,
      content: msg.content,
      image_url: msg.image_url,
      file_type: msg.file_type,
      reply_to_content: msg.reply_to_content || null,
      reply_to_sender: msg.reply_to_sender || null,
      timestamp: msg.timestamp,
    });
  };

  const handleEmojiSelect = (emoji: string) => {
    setText((prev) => prev + emoji);
    textareaRef.current?.focus();
  };

  const handleGifSelect = async (gifUrl: string) => {
    const isSticker = gifUrl.includes("/stickers/") || gifUrl.includes("sticker");
    const fileType = isSticker ? "sticker" : "gif";
    const optimisticId = `optimistic-${Date.now()}`;
    const optimisticMsg = {
      id: optimisticId, sender_id: userId, content: null, image_url: gifUrl,
      reply_to_id: replyTo?.id || null, file_type: fileType,
      conversation_id: activeConversationDbId,
      created_at: new Date().toISOString(), seen_at: null, edited_at: null,
    } as unknown as Message;
    setMessages((prev) => [...prev, optimisticMsg]);
    if (!isSupabaseConfigured) {
      const saved = demoInsertMessage({ ...optimisticMsg, id: crypto.randomUUID() });
      setMessages((prev) => prev.map((m) => (m.id === optimisticId ? saved : m)));
      setReplyTo(null);
      return;
    }
    try {
      const { data: inserted } = await supabase.from("messages").insert({
        sender_id: userId, content: null, image_url: gifUrl,
        reply_to_id: replyTo?.id || null, file_type: fileType,
        conversation_id: activeConversationDbId,
      } as MessageInsert).select().single();
      if (inserted) {
        setMessages((prev) => prev.map((m) => m.id === optimisticId ? (inserted as unknown as Message) : m));
        backupToDiscord({ content: null, image_url: gifUrl, file_type: fileType, reply_to_content: replyTo?.content || null, reply_to_sender: replyTo ? getProfileName(replyTo.sender_id) : null, timestamp: (inserted as any).created_at || new Date().toISOString() });
      } else setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setReplyTo(null);
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      toast({ title: `Failed to send ${fileType}`, variant: "destructive" });
    }
  };

  const AI_MENTION_REGEX = /@ai\b/i;
  const AI_MENTION_REGEX_G = /@ai\b/gi;
  // Matches "@ai-image ..." — triggers image generation
  const AI_IMAGE_REGEX = /@ai-image\s*/i;
  const AI_IMAGE_REGEX_G = /@ai-image\s*/gi;

  const [aiThinking, setAiThinking] = useState(false);

  // Builds recent conversation history from the shared chat so the AI keeps context
  // across messages, not just when directly replying to its last message.
  const buildAiHistory = (excludeMsgId?: string, limitPairs = 8): { role: "user" | "model"; text: string }[] => {
    const aiMsgs = messages
      .filter((m) => (m.file_type === "ai" || m.file_type === "ai-image") && m.id !== excludeMsgId && m.content)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .slice(-limitPairs);
    const history: { role: "user" | "model"; text: string }[] = [];
    for (const aiMsg of aiMsgs) {
      const userMsg = aiMsg.reply_to_id ? messages.find((m) => m.id === aiMsg.reply_to_id) : null;
      if (userMsg?.content) {
        const cleaned = userMsg.content.replace(AI_MENTION_REGEX_G, " ").replace(AI_IMAGE_REGEX_G, " ").trim();
        if (cleaned) history.push({ role: "user", text: cleaned });
      }
      if (aiMsg.content) history.push({ role: "model", text: aiMsg.content });
    }
    return history;
  };

  const triggerAiReply = async (sourceText: string, replyToId: string | null, history?: { role: "user" | "model"; text: string }[]) => {
    const cleanedPrompt = sourceText.replace(AI_MENTION_REGEX_G, " ").trim() || "Say hello and introduce yourself briefly.";
    const prompt = `${cleanedPrompt} (answer in short)`;
    setAiThinking(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) {
        toast({ title: "AI didn't respond", description: "You must be signed in.", variant: "destructive" });
        return;
      }
      const res = await fetch("/api/ai-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ prompt, history }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.reply) {
        if (data?.error === "quota_exceeded") {
          const encErr = await encrypt("⚠️ AI quota exceeded for today. Try again later.");
          await supabase.from("messages").insert({ sender_id: userId, content: encErr, reply_to_id: replyToId, file_type: "ai" } as MessageInsert);
        } else if (data?.error === "rate_limited") {
          const encErr = await encrypt("⏳ AI is rate-limited right now. Wait a bit then try again.");
          await supabase.from("messages").insert({ sender_id: userId, content: encErr, reply_to_id: replyToId, file_type: "ai" } as MessageInsert);
        } else {
          toast({ title: "AI didn't respond", description: data?.error || "Please try again.", variant: "destructive" });
        }
        return;
      }
      const aiContent = String(data.reply);
      const encryptedAiContent = await encrypt(aiContent);
      const { error: aiInsertError } = await supabase.from("messages").insert({
        sender_id: userId,
        content: encryptedAiContent,
        reply_to_id: replyToId,
        file_type: "ai",
      } as MessageInsert);
      if (aiInsertError) {
        toast({ title: "AI reply couldn't be saved", description: aiInsertError.message, variant: "destructive" });
      } else {
        void backupSingleMessageToDiscord({
          sender: "Syroo AI",
          content: aiContent,
          image_url: null,
          file_type: "ai",
          timestamp: new Date().toISOString(),
        });
      }
    } catch {
      toast({ title: "AI didn't respond", description: "Network error — please try again.", variant: "destructive" });
    } finally {
      setAiThinking(false);
    }
  };

  const triggerAiImage = async (sourceText: string, replyToId: string | null) => {
    const prompt = sourceText.replace(AI_IMAGE_REGEX_G, " ").trim();
    if (!prompt) {
      toast({ title: "Describe what to draw", description: 'e.g. @ai-image a sunset over mountains', variant: "destructive" });
      return;
    }
    setAiThinking(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) {
        toast({ title: "AI didn't respond", description: "You must be signed in.", variant: "destructive" });
        return;
      }
      const res = await fetch("/api/ai-image", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.imageBase64) {
        if (data?.error === "quota_exceeded") {
          const encErr = await encrypt("⚠️ Gemini monthly quota exceeded. Get a new key at aistudio.google.com/apikey");
          await supabase.from("messages").insert({ sender_id: userId, content: encErr, reply_to_id: replyToId, file_type: "ai" } as MessageInsert);
        } else if (data?.error === "rate_limited") {
          const encErr = await encrypt("⏳ Gemini rate limit hit. Wait a minute then try again.");
          await supabase.from("messages").insert({ sender_id: userId, content: encErr, reply_to_id: replyToId, file_type: "ai" } as MessageInsert);
        } else {
          toast({ title: "AI image failed", description: data?.error || "Please try again.", variant: "destructive" });
        }
        return;
      }
      // Convert base64 PNG → File → upload to chat-images bucket
      const byteStr = atob(data.imageBase64);
      const arr = new Uint8Array(byteStr.length);
      for (let i = 0; i < byteStr.length; i++) arr[i] = byteStr.charCodeAt(i);
      const blob = new Blob([arr], { type: "image/png" });
      const file = new File([blob], `ai-${Date.now()}.png`, { type: "image/png" });
      const imageUrl = await uploadFile(file);
      if (!imageUrl) {
        toast({ title: "AI image couldn't be uploaded", variant: "destructive" });
        return;
      }
      const { error: aiInsertError } = await supabase.from("messages").insert({
        sender_id: userId,
        content: null,
        image_url: imageUrl,
        reply_to_id: replyToId,
        file_type: "ai-image",
      } as MessageInsert);
      if (aiInsertError) {
        toast({ title: "AI image couldn't be saved", description: aiInsertError.message, variant: "destructive" });
      } else {
        void backupSingleMessageToDiscord({
          sender: "Syroo AI",
          content: prompt,
          image_url: imageUrl,
          file_type: "ai-image",
          timestamp: new Date().toISOString(),
        });
      }
    } catch {
      toast({ title: "AI image failed", description: "Network error — please try again.", variant: "destructive" });
    } finally {
      setAiThinking(false);
    }
  };

  const sendMessage = async () => {
    if (isMuted) {
      toast({ title: "You are muted by an admin", variant: "destructive" });
      return;
    }
    const trimmed = text.trim();

    // Syroo AI is Coming soon — intercept @ai / @ai-image triggers cleanly
    if (trimmed && isAiComingSoonTrigger(trimmed)) {
      toast({
        title: "Syroo AI is coming soon",
        description: "AI chat and image generation will launch in an upcoming update.",
      });
      setText("");
      setShowSlashMenu(false);
      broadcastTyping(false);
      return;
    }

    if (isAdmin) {
      const adminCmdMatch = trimmed.match(/^\/(mute|unmute|kick|ban|unban)\s+@?(\S+)/i);
      if (adminCmdMatch) {
        const [, rawAction, targetHandle] = adminCmdMatch;
        const action = rawAction.toLowerCase();
        const target = resolveTargetProfile(targetHandle);
        if (!target) {
          toast({ title: `Member "@${targetHandle}" not found`, variant: "destructive" });
        } else {
          if (action === "mute") await handleMuteUser(target);
          else if (action === "unmute") await handleUnmuteUser(target);
          else if (action === "kick") await handleBanUser(target, "Kicked by admin");
          else if (action === "ban") await handleBanUser(target, "Banned by admin");
          else if (action === "unban") await handleUnbanUser(target);
        }
        setText(""); setShowSlashMenu(false); broadcastTyping(false); return;
      }
    }
    // /recent N - clear newest N messages
    const recentMatch = trimmed.match(/^\/recent\s+(\d+)$/);
    if (recentMatch) { await handleClearRecent(parseInt(recentMatch[1], 10)); setText(""); setShowSlashMenu(false); broadcastTyping(false); return; }
    // /clear N - clear oldest N messages
    const clearMatch = trimmed.match(/^\/clear\s+(\d+)$/);
    if (clearMatch) { await handleClear(parseInt(clearMatch[1], 10)); setText(""); setShowSlashMenu(false); broadcastTyping(false); return; }
    if (trimmed === "/clear") { await handleClear(); setText(""); setShowSlashMenu(false); broadcastTyping(false); return; }
    if (trimmed === "/clear-images") { await handleClearImages(); setText(""); setShowSlashMenu(false); broadcastTyping(false); return; }
    if (trimmed === "/clear-videos") { await handleClearVideos(); setText(""); setShowSlashMenu(false); broadcastTyping(false); return; }
    if (trimmed === "/clear-media") { await handleClearMedia(); setText(""); setShowSlashMenu(false); broadcastTyping(false); return; }
    if (trimmed === "/media") { await handleClearGames(); setText(""); setShowSlashMenu(false); broadcastTyping(false); return; }
    if (trimmed === "/clear-files") { await handleClearFiles(); setText(""); setShowSlashMenu(false); broadcastTyping(false); return; }
    if (trimmed === "/clear-ai") { await handleClearAi(); setText(""); setShowSlashMenu(false); broadcastTyping(false); return; }
    if (trimmed === "/leaderboard") {
      setSending(true);
      try { await supabase.from("messages").insert({ sender_id: userId, content: "__LEADERBOARD__", reply_to_id: replyTo?.id || null, conversation_id: activeConversationDbId } as MessageInsert); setReplyTo(null); }
      catch { toast({ title: "Failed to show leaderboard", variant: "destructive" }); }
      finally { setText(""); setShowSlashMenu(false); broadcastTyping(false); setSending(false); textareaRef.current?.focus(); }
      return;
    }
    if (trimmed === "/rps" || trimmed === "/ttt" || trimmed === "/chess") {
      const gameType = trimmed.slice(1) as "rps" | "ttt" | "chess";
      setSending(true);
      try {
        let initialState: Record<string, unknown>;
        if (gameType === "rps") {
          initialState = { player1: userDisplayName, player2: null, choice1: null, choice2: null, result: null };
        } else if (gameType === "ttt") {
          initialState = {
            board: Array(9).fill(null),
            player1: userDisplayName,
            player2: null,
            currentTurn: userDisplayName,
            startingPlayer: userDisplayName,
            startMessage: `${userDisplayName} goes first as X — anyone can join as O`,
          };
        } else if (gameType === "chess") {
          initialState = {
            fen: INITIAL_FEN,
            player1: userDisplayName,
            player2: null,
            moves: [],
          };
        } else {
          initialState = {
            player1: userDisplayName,
            player2: null,
            currentTurn: userDisplayName,
            dice: null,
            diceRolled: false,
            pieces: { player1: [0, 0, 0, 0], player2: [0, 0, 0, 0] },
          };
        }
        const { data: msgData } = await supabase.from("messages").insert({ sender_id: userId, content: `__GAME__:${gameType}`, reply_to_id: replyTo?.id || null, conversation_id: activeConversationDbId } as MessageInsert).select().single();
        if (msgData) {
          const { data: sessionData } = await supabase.from("game_sessions").insert({ message_id: (msgData as Message).id, game_type: gameType, created_by: userDisplayName, state: initialState as unknown as Json, status: "waiting" }).select().single();
          if (sessionData) setGameSessions(prev => [...prev, sessionData as unknown as GameSession]);
        }
        setReplyTo(null);
      } catch { toast({ title: "Failed to start game", variant: "destructive" }); }
      finally { setText(""); setShowSlashMenu(false); broadcastTyping(false); setSending(false); textareaRef.current?.focus(); }
      return;
    }
    // ── Multi-file group send ──────────────────────────────────────────────────
    if (imageFiles.length > 0) {
      setSending(true);
      const toLocalPreviewUrl = (file: File) =>
        new Promise<string>((resolve) => {
          if (file.type.startsWith("image/") && file.size <= 4 * 1024 * 1024) {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : createTrackedObjectUrl(file));
            reader.onerror = () => resolve(createTrackedObjectUrl(file));
            reader.readAsDataURL(file);
          } else {
            resolve(createTrackedObjectUrl(file));
          }
        });

      if (!isSupabaseConfigured) {
        try {
          const groupId = imageFiles.length > 1 ? crypto.randomUUID() : null;
          for (let i = 0; i < imageFiles.length; i++) {
            const file = imageFiles[i];
            const ft = spoilerStates[i] ? "spoiler" : detectFileType(file);
            const url = await toLocalPreviewUrl(file);
            const saved = demoInsertMessage({
              id: crypto.randomUUID(),
              sender_id: userId,
              content: groupId ? `__GROUP__:${groupId}` : (text.trim() || null),
              image_url: url,
              reply_to_id: i === 0 ? (replyTo?.id ?? null) : null,
              file_type: ft,
              created_at: new Date().toISOString(),
              seen_at: null,
              edited_at: null,
              group_id: null,
              is_spoiler: !!spoilerStates[i],
              is_view_once: nextViewOnce && (ft === "image" || ft === "video" || ft === "spoiler"),
              viewed_at: null,
              conversation_id: activeConversationDbId,
            });
            setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
          }
          setReplyTo(null);
          setText("");
        } catch {
          toast({ title: "Failed to send attachment", variant: "destructive" });
        } finally {
          setImageFiles([]); setImagePreviews([]); setSpoilerStates([]);
          setNextViewOnce(false);
          setSending(false); broadcastTyping(false); textareaRef.current?.focus();
        }
        return;
      }

      if (imageFiles.length === 1) {
        const file = imageFiles[0];
        const ft = spoilerStates[0] ? "spoiler" : detectFileType(file);
        try {
          const imageUrl = await uploadFile(file);
          if (!imageUrl) { setSending(false); return; }
          const caption = text.trim() || null;
          const isViewOnce1 = nextViewOnce && (ft === "image" || ft === "video" || ft === "spoiler");
          const insertPayload1: any = {
            sender_id: userId,
            content: caption,
            image_url: imageUrl,
            reply_to_id: replyTo?.id ?? null,
            file_type: ft,
            conversation_id: activeConversationDbId,
          };
          if (isViewOnce1) insertPayload1.is_view_once = true;
          const { data: sIns } = await supabase.from("messages").insert(insertPayload1 as MessageInsert).select().single();
          backupToDiscord({
            content: caption,
            image_url: imageUrl,
            file_type: ft,
            reply_to_content: replyTo?.content || null,
            reply_to_sender: replyTo ? getProfileName(replyTo.sender_id) : null,
            timestamp: (sIns as any)?.created_at || new Date().toISOString(),
          });
          setReplyTo(null); setText("");
        } catch {
          toast({ title: "Failed to send photo", variant: "destructive" });
        } finally {
          setImageFiles([]); setImagePreviews([]); setSpoilerStates([]);
          setNextViewOnce(false);
          setSending(false); broadcastTyping(false); textareaRef.current?.focus();
        }
        return;
      }
      const groupId = crypto.randomUUID();
      try {
        for (let i = 0; i < imageFiles.length; i++) {
          const file = imageFiles[i];
          const imageUrl = await uploadFile(file);
          if (!imageUrl) continue;
          const ft = spoilerStates[i] ? "spoiler" : detectFileType(file);
          const isViewOnceG = nextViewOnce && (ft === "image" || ft === "video" || ft === "spoiler");
          const groupContent = `__GROUP__:${groupId}`;
          const insertPayloadG: any = {
            sender_id: userId,
            content: groupContent,
            image_url: imageUrl,
            reply_to_id: i === 0 ? (replyTo?.id ?? null) : null,
            file_type: ft,
            conversation_id: activeConversationDbId,
          };
          if (isViewOnceG) insertPayloadG.is_view_once = true;
          const { data: gIns } = await supabase.from("messages").insert(insertPayloadG as MessageInsert).select().single();
          backupToDiscord({
            content: null,
            image_url: imageUrl,
            file_type: ft,
            reply_to_content: i === 0 ? (replyTo?.content || null) : null,
            reply_to_sender: i === 0 && replyTo ? getProfileName(replyTo.sender_id) : null,
            timestamp: (gIns as any)?.created_at || new Date().toISOString(),
          });
        }
        setReplyTo(null);
        toast({ title: `${imageFiles.length} photos sent` });
      } catch {
        toast({ title: "Failed to send photos", variant: "destructive" });
      } finally {
        setImageFiles([]); setImagePreviews([]); setSpoilerStates([]);
        setNextViewOnce(false);
        setSending(false); broadcastTyping(false); textareaRef.current?.focus();
      }
      return;
    }
    if (!trimmed && !imageFile) return;
    setSending(true);
    try {
      if (!isSupabaseConfigured) {
        let localUrl: string | null = null;
        let localFt: string | null = null;
        let localMeta: string | null = null;
        if (imageFile) {
          const ft = detectFileType(imageFile);
          localFt = isSpoiler && ft === "image" ? "spoiler" : ft;
          if (["pdf", "doc", "xls", "ppt", "zip", "html", "txt", "code", "file"].includes(ft)) {
            localMeta = `${imageFile.name}|${imageFile.size}`;
          }
          localUrl = await new Promise<string>((resolve) => {
            if (imageFile.type.startsWith("image/") && imageFile.size <= 4 * 1024 * 1024) {
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : createTrackedObjectUrl(imageFile));
              reader.onerror = () => resolve(createTrackedObjectUrl(imageFile));
              reader.readAsDataURL(imageFile);
            } else {
              resolve(createTrackedObjectUrl(imageFile));
            }
          });
        }
        const saved = demoInsertMessage({
          id: crypto.randomUUID(),
          sender_id: userId,
          content: localMeta ?? (trimmed || null),
          image_url: localUrl,
          reply_to_id: replyTo?.id || null,
          file_type: localFt,
          created_at: new Date().toISOString(),
          seen_at: null,
          edited_at: null,
          group_id: null,
          is_spoiler: isSpoiler,
          is_view_once: nextViewOnce && localUrl != null && (localFt === "image" || localFt === "video" || localFt === "spoiler"),
          viewed_at: null,
          conversation_id: activeConversationDbId,
        });
        setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
        return;
      }

      let imageUrl: string | null = null;
      let fileType: string | null = null;
      let fileMeta: string | null = null;
      if (imageFile) {
        const ft = detectFileType(imageFile);
        fileType = ft;
        if (isSpoiler && ft === "image") fileType = "spoiler";
        if (["pdf", "doc", "xls", "ppt", "zip", "html", "txt", "code", "file"].includes(ft)) {
          const result = await uploadFileToSupabase(imageFile);
          if (!result) { setSending(false); return; }
          imageUrl = result.url;
          fileType = result.fileType;
          fileMeta = result.meta;
        } else {
          imageUrl = await uploadFile(imageFile);
          if (!imageUrl) { setSending(false); return; }
        }
      }
      const messageContent = fileMeta ?? (trimmed || null);
      const optimisticId = `optimistic-${Date.now()}`;
      const optimisticMsg: Message = {
        id: optimisticId,
        sender_id: userId,
        content: messageContent,
        image_url: imageUrl,
        reply_to_id: replyTo?.id || null,
        file_type: fileType,
        conversation_id: activeConversationDbId,
        created_at: new Date().toISOString(),
        seen_at: null,
        edited_at: null,
      } as unknown as Message;
      setMessages((prev) => [...prev, optimisticMsg]);

      const encryptedContent = await encrypt(messageContent);
      const isViewOnceMain = nextViewOnce && imageUrl != null && (fileType === "image" || fileType === "video" || fileType === "spoiler");
      const mainPayload: any = {
        sender_id: userId,
        content: encryptedContent,
        image_url: imageUrl,
        reply_to_id: replyTo?.id || null,
        file_type: fileType,
        conversation_id: activeConversationDbId,
      };
      if (isViewOnceMain) mainPayload.is_view_once = true;
      const { data: insertedMsg } = await supabase.from("messages").insert(mainPayload as MessageInsert).select().single();
      if (insertedMsg) {
        const decryptedInserted = { ...(insertedMsg as unknown as Message), content: messageContent };
        setMessages((prev) => prev.map((m) => m.id === optimisticId ? decryptedInserted : m));
        backupToDiscord({
          content: messageContent,
          image_url: imageUrl,
          file_type: fileType,
          reply_to_content: replyTo?.content || null,
          reply_to_sender: replyTo ? getProfileName(replyTo.sender_id) : null,
          timestamp: (insertedMsg as any).created_at || new Date().toISOString(),
        });
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      }
    } catch {
      toast({ title: "Failed to send message", variant: "destructive" });
      setMessages((prev) => prev.filter((m) => !m.id.startsWith("optimistic-")));
    }
    finally { setText(""); clearImage(); setReplyTo(null); setSending(false); setShowSlashMenu(false); setMentionMatch(null); setMentionActiveIndex(0); broadcastTyping(false); setFirstUnreadId(null); setNextViewOnce(false); textareaRef.current?.focus(); }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (mentionMatch && mentionCandidates.length > 0 && !showSlashMenu) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionActiveIndex((prev) => (prev + 1) % mentionCandidates.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionActiveIndex((prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length);
        return;
      }
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
        e.preventDefault();
        handleMentionSelect(mentionCandidates[mentionActiveIndex] || mentionCandidates[0]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMentionMatch(null);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const startEdit = (msg: Message) => {
    const pill = innerBubbleRefs.current[msg.id];
    if (pill) setEditBubbleWidth(pill.offsetWidth);
    setEditingMessage(msg);
    setEditText(msg.content || "");
    setTimeout(() => {
      const el = editInputRef.current;
      if (el) {
        el.focus();
        el.style.height = "auto";
        el.style.height = el.scrollHeight + "px";
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    }, 50);
  };
  const saveEdit = async () => {
    if (!editingMessage || !editText.trim()) return;
    const plainEdit = editText.trim();
    const encryptedEdit = await encrypt(plainEdit);
    await supabase.from("message_edit_history").insert({ message_id: editingMessage.id, old_content: editingMessage.content, edited_by: userDisplayName });
    await supabase.from("messages").update({ content: encryptedEdit, edited_at: new Date().toISOString() } as MessageUpdate).eq("id", editingMessage.id);
    // Update local state immediately with plaintext so UI shows correct content
    setMessages((prev) => prev.map((m) => m.id === editingMessage.id ? { ...m, content: plainEdit, edited_at: new Date().toISOString() } : m));
    setEditingMessage(null); setEditText(""); setEditBubbleWidth(null);
  };
  const cancelEdit = () => { setEditingMessage(null); setEditText(""); setEditBubbleWidth(null); };

  const copyMessage = (msg: Message) => {
    // Image-only message — copy the actual image pixels, not the URL
    if (msg.image_url && !msg.content) {
      copyImageToClipboard(msg.image_url);
      return;
    }
    const text = msg.content || "";
    if (!text) { toast({ title: "Nothing to copy" }); return; }
    const done = () => toast({ title: "Copied to clipboard" });
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        const ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); } catch { /* ignore */ }
        document.body.removeChild(ta);
        done();
      });
    } else { done(); }
  };
  const getMsgAnchorRect = useCallback((msgId: string): DOMRect | null => {
    const el = msgRefs.current[msgId];
    return el ? el.getBoundingClientRect() : null;
  }, []);

  const getReplyPreview = (replyId: string) => {
    const msg = messages.find((m) => m.id === replyId);
    if (msg) {
      const isInvis = isFullInvisibleMessage(msg.content);
      const ft = msg.file_type || (msg.image_url ? detectFileTypeFromUrl(msg.image_url) : null);
      const content = isInvis ? "Hidden message" : (msg.content?.startsWith("__GROUP__:") ? null : msg.content);
      const isAi = ft === "ai" || ft === "ai-image";
      return { name: isAi ? "AI" : msg.sender_id === userId ? "You" : getProfileName(msg.sender_id), content, hasImage: !!msg.image_url, isInvisible: isInvis, imageUrl: msg.image_url, fileType: ft };
    }
    if (replyPreviewCacheRef.current.has(replyId)) {
      return replyPreviewCacheRef.current.get(replyId) ?? null;
    }
    if (!fetchingReplyIdsRef.current.has(replyId)) {
      fetchingReplyIdsRef.current.add(replyId);
      supabase.from("messages").select("*").eq("id", replyId).single().then(async ({ data }) => {
        if (data) {
          const decrypted = await decryptMessages([data as unknown as Message]);
          const m = decrypted[0];
          const isInvis = isFullInvisibleMessage(m.content);
          const ft = m.file_type || (m.image_url ? detectFileTypeFromUrl(m.image_url) : null);
          const cachedContent = isInvis ? "Hidden message" : (m.content?.startsWith("__GROUP__:") ? null : m.content);
          const isAiCached = ft === "ai" || ft === "ai-image";
          replyPreviewCacheRef.current.set(replyId, { name: isAiCached ? "AI" : m.sender_id === userId ? "You" : getProfileName(m.sender_id), content: cachedContent, hasImage: !!m.image_url, isInvisible: isInvis, imageUrl: m.image_url, fileType: ft });
        } else {
          replyPreviewCacheRef.current.set(replyId, null);
        }
        fetchingReplyIdsRef.current.delete(replyId);
        setMessages((prev) => [...prev]);
      });
    }
    return null;
  };

  const handleReaction = async (msgId: string, emoji: string) => {
    if (reactingLockRef.current.has(msgId)) return;
    reactingLockRef.current.add(msgId);
    setEmojiPickerState(null);

    // Find ALL existing reactions by this user on this message
    const myExisting = reactions.filter((r) => r.message_id === msgId && r.user_id === userId);
    const sameEmojiOnly = myExisting.length === 1 && myExisting[0].emoji === emoji;

    try {
      if (sameEmojiOnly) {
        // Toggle off same emoji
        const { error } = await supabase
          .from("message_reactions")
          .delete()
          .eq("message_id", msgId)
          .eq("user_id", userId);
        if (error) throw error;
        setReactions((prev) =>
          prev.filter((r) => !(r.message_id === msgId && r.user_id === userId))
        );
      } else if (myExisting.length === 1) {
        // Atomically replace existing reaction with the new emoji
        const existingRow = myExisting[0];
        const { data, error } = await supabase
          .from("message_reactions")
          .update({ emoji })
          .eq("id", existingRow.id)
          .select()
          .single();

        if (!error && data) {
          const updatedRxn = data as unknown as Reaction;
          setReactions((prev) =>
            prev
              .filter((r) => r.id === updatedRxn.id || !(r.message_id === msgId && r.user_id === userId))
              .map((r) => (r.id === updatedRxn.id ? updatedRxn : r))
          );
        } else {
          // Fallback: clear all reactions by this user on this message and insert the new one
          await supabase
            .from("message_reactions")
            .delete()
            .eq("message_id", msgId)
            .eq("user_id", userId);
          const { data: inserted, error: insertErr } = await supabase
            .from("message_reactions")
            .insert({ message_id: msgId, user_id: userId, emoji })
            .select()
            .single();
          if (insertErr) throw insertErr;
          if (inserted) {
            setReactions((prev) => [
              ...prev.filter((r) => !(r.message_id === msgId && r.user_id === userId)),
              inserted as unknown as Reaction,
            ]);
          }
        }
      } else {
        // Clean up any legacy duplicate rows for this user on this message first
        if (myExisting.length > 0) {
          await supabase
            .from("message_reactions")
            .delete()
            .eq("message_id", msgId)
            .eq("user_id", userId);
        }
        const { data, error } = await supabase
          .from("message_reactions")
          .insert({ message_id: msgId, user_id: userId, emoji })
          .select()
          .single();
        if (error) throw error;
        if (data) {
          setReactions((prev) => [
            ...prev.filter((r) => !(r.message_id === msgId && r.user_id === userId)),
            data as unknown as Reaction,
          ]);
        }
      }
    } catch {
      toast({ title: "Failed to react", variant: "destructive" });
    } finally {
      reactingLockRef.current.delete(msgId);
    }
  };

  const handleMsgTap = (msgId: string) => {
    const now = Date.now();
    if (doubleTapRef.current && doubleTapRef.current.id === msgId && now - doubleTapRef.current.time < 300) {
      handleReaction(msgId, "❤️"); doubleTapRef.current = null;
      setTapVisibleMsgId(null);
    } else {
      doubleTapRef.current = { id: msgId, time: now };
      setTapVisibleMsgId(msgId);
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
      tapTimerRef.current = setTimeout(() => setTapVisibleMsgId(null), 2500);
    }
  };

  const handleLongPressStart = (msgId: string, e: React.TouchEvent) => {
    const isMine = messages.find(m => m.id === msgId)?.sender_id === userId;
    longPressTimerRef.current = setTimeout(() => {
      setEmojiPickerState({ msgId, isMine });
    }, 500);
  };
  const handleLongPressEnd = () => {
    if (longPressTimerRef.current) { clearTimeout(longPressTimerRef.current); longPressTimerRef.current = null; }
  };

  const shouldShowAvatar = (index: number): boolean => {
    const msg = messages[index];
    // AI messages are always saved with the asker's sender_id, but the AI is its own
    // distinct "sender" for display purposes — never group it with the asker's own bubbles.
    const isAiMsg = msg.file_type === "ai" || msg.file_type === "ai-image";
    const effId = isAiMsg ? "__ai__" : msg.sender_id;
    if (effId === userId) return false;
    const next = messages[index + 1];
    if (!next) return true;
    const nextIsAiMsg = next.file_type === "ai" || next.file_type === "ai-image";
    const nextEffId = nextIsAiMsg ? "__ai__" : next.sender_id;
    if (nextEffId !== effId) return true;
    const gapMs = new Date(next.created_at).getTime() - new Date(msg.created_at).getTime();
    return gapMs >= 5 * 60 * 1000;
  };

  // Map each message ID to members of THIS conversation whose latest seen position lands on that message
  const seenAvatarsByMessageId = useMemo(() => {
    const hiddenToVisibleId = new Map<string, string>();
    msgIdToGroup.forEach((group, firstId) => {
      for (const gm of group) {
        hiddenToVisibleId.set(gm.id, firstId);
      }
    });

    return computeSeenAvatarsForConversation({
      conversationId: activeConversationId,
      messages,
      readReceiptsForConv: readReceiptsByConv[activeConversationId],
      currentUserId: userId,
      allowedMemberIds: activeMemberIdSet,
      profilesMap,
      hiddenToVisibleId,
    });
  }, [
    activeConversationId,
    messages,
    readReceiptsByConv,
    userId,
    activeMemberIdSet,
    profilesMap,
    msgIdToGroup,
  ]);

  // All members of THIS conversation who have seen a given message (for the tap-to-view "Seen by" popup)
  const getSeenUsersForMessage = useCallback(
    (msg: Message) =>
      getSeenUsersForConversationMessage({
        conversationId: activeConversationId,
        msg,
        readReceiptsForConv: readReceiptsByConv[activeConversationId],
        allowedMemberIds: activeMemberIdSet,
        profilesMap,
      }),
    [activeConversationId, readReceiptsByConv, activeMemberIdSet, profilesMap]
  );

  const shouldShowSenderHeader = (index: number): boolean => {
    const msg = messages[index];
    const isAiMsg = msg.file_type === "ai" || msg.file_type === "ai-image";
    const effId = isAiMsg ? "__ai__" : msg.sender_id;
    if (effId === userId) return false;
    const prev = messages[index - 1];
    if (!prev) return true;
    const prevIsAi = prev.file_type === "ai" || prev.file_type === "ai-image";
    const prevEffId = prevIsAi ? "__ai__" : prev.sender_id;
    if (prevEffId !== effId) return true;
    const gapMs = new Date(msg.created_at).getTime() - new Date(prev.created_at).getTime();
    return gapMs >= 5 * 60 * 1000;
  };

  const formatLastActive = useCallback((iso?: string | null): string | null => {
    if (!iso) return null;
    const ts = new Date(iso).getTime();
    if (Number.isNaN(ts)) return null;
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return "just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return format(new Date(ts), "MMM d, h:mm a");
  }, []);

  const getLastActiveForProfile = useCallback(
    (p?: UserProfile | null): string | null => {
      if (!p) return null;
      const fromPresence = lastActiveMap[p.username.toLowerCase()];
      if (fromPresence) return fromPresence;
      for (let i = allMessages.length - 1; i >= 0; i--) {
        const m = allMessages[i];
        if (m.sender_id === p.id && m.file_type !== "ai" && m.file_type !== "ai-image") {
          return m.created_at;
        }
      }
      return null;
    },
    [lastActiveMap, allMessages]
  );

  const openProfileCardById = useCallback(
    (senderId: string) => {
      const p = profilesMap[senderId];
      if (p) setProfileCardUser(p);
    },
    [profilesMap]
  );

  const formatRecordingTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const getReactionsForMsg = (msgId: string) => {
    // Guarantee at most 1 reaction per user per message (keep the latest if historical duplicates exist)
    const byUser = new Map<string, Reaction>();
    for (const r of reactions) {
      if (r.message_id === msgId) {
        byUser.set(r.user_id, r);
      }
    }
    return Array.from(byUser.values());
  };
  const getGroupedReactions = (msgReactions: Reaction[]) => {
    const grouped: Record<string, { count: number; hasMyReaction: boolean; reactorNames: string[] }> = {};
    for (const r of msgReactions) {
      if (!grouped[r.emoji]) grouped[r.emoji] = { count: 0, hasMyReaction: false, reactorNames: [] };
      grouped[r.emoji].count++;
      if (r.user_id === userId) grouped[r.emoji].hasMyReaction = true;
      grouped[r.emoji].reactorNames.push(r.user_id === userId ? userFullName : getProfileName(r.user_id));
    }
    return grouped;
  };

  const toggleRevealMessage = (msgId: string) => {
    setRevealedMessages((prev) => { const next = new Set(prev); if (next.has(msgId)) next.delete(msgId); else next.add(msgId); return next; });
  };
  const toggleRevealInlinePart = (key: string) => {
    setRevealedInlineParts((prev) => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  };
  const getSessionForMessage = (msgId: string) => gameSessions.find((s) => s.message_id === msgId) || null;

  const inFlightFetchesRef = useRef<Set<string>>(new Set());
  const fetchMissingSession = useCallback((msgId: string) => {
    if (inFlightFetchesRef.current.has(msgId)) return;
    inFlightFetchesRef.current.add(msgId);
    const attempt = (retries: number) => {
      supabase.from("game_sessions").select("*").eq("message_id", msgId).single().then(({ data }) => {
        if (data) {
          setGameSessions(prev => prev.some(g => g.id === (data as GameSession).id) ? prev : [...prev, data as GameSession]);
          inFlightFetchesRef.current.delete(msgId);
        } else if (retries > 0) {
          setTimeout(() => attempt(retries - 1), 800);
        } else {
          inFlightFetchesRef.current.delete(msgId);
        }
      });
    };
    attempt(5);
  }, []);

  // Chat content
  const chatContent = (
    <div className="flex flex-col h-full w-full min-w-0 overflow-x-hidden">
      <div ref={messagesContainerRef} className="flex-1 overflow-y-auto overflow-x-hidden px-3 sm:px-4 py-4 space-y-1 relative" style={{ overflowAnchor: "none" }}>
        {/* ── Infinite scroll: loading spinner + beginning-of-chat marker ── */}
        {loadingOlder && (
          <div className="flex justify-center py-3">
            <div className="w-5 h-5 rounded-full border-2 border-muted-foreground/20 border-t-muted-foreground/60 animate-spin" />
          </div>
        )}

        {messages.map((msg, i) => {
          if (groupSkipIds.has(msg.id)) return null;
          const isFromBot = msg.file_type === "instagram";
          const isAiReply = msg.file_type === "ai" || msg.file_type === "ai-image";
          // AI replies always render on the received side (left), regardless of who asked —
          // the AI is treated as its own distinct sender, never merged into "my" bubble.
          const isMine = msg.sender_id === userId && !isAiReply;
          const showTime = i === 0 || new Date(msg.created_at).getTime() - new Date(messages[i - 1].created_at).getTime() > 300000;
          const replyPreview = msg.reply_to_id ? getReplyPreview(msg.reply_to_id) : null;
          // Detect if the replied-to message is part of an album (group of media)
          const replyAlbum = msg.reply_to_id ? msgIdToGroupAll.get(msg.reply_to_id) : null;
          const isAlbumReply = !!(replyAlbum && replyAlbum.length > 1 && replyAlbum.every(m => !!m.image_url));
          const replyThumb: React.ReactNode = isAlbumReply ? (
            <div className="relative shrink-0" style={{ width: 42, height: 38 }}>
              {replyAlbum!.slice(0, 3).map((gm, i) =>
                gm.file_type === "video" ? (
                  <video
                    key={gm.id}
                    src={gm.image_url!}
                    className="absolute w-8 h-8 rounded-md object-cover"
                    style={{ left: i * 5, top: i * 3, zIndex: 3 - i, outline: "1.5px solid rgba(0,0,0,0.5)" }}
                    preload="metadata"
                    muted
                    playsInline
                  />
                ) : (
                  <img
                    key={gm.id}
                    src={gm.image_url!}
                    alt=""
                    className="absolute w-8 h-8 rounded-md object-cover"
                    style={{ left: i * 5, top: i * 3, zIndex: 3 - i, outline: "1.5px solid rgba(0,0,0,0.5)" }}
                  />
                )
              )}
            </div>
          ) : replyPreview?.fileType === "audio" ? (
            <span className="text-base shrink-0 leading-none">🎵</span>
          ) : replyPreview?.fileType === "video" && replyPreview?.imageUrl ? (
            <video src={replyPreview.imageUrl} className="w-9 h-9 rounded-md object-cover shrink-0" preload="metadata" muted playsInline style={{ pointerEvents: "none" }} />
          ) : ["pdf","doc","xls","ppt","zip","html","txt","code","file"].includes(replyPreview?.fileType || "") ? (
            <div className="w-9 h-9 rounded-md shrink-0 flex items-center justify-center" style={{ background: ({"pdf":"#ef4444","doc":"#3b82f6","xls":"#22c55e","ppt":"#f97316","zip":"#eab308","html":"#a855f7","code":"#a855f7","txt":"#6b7280"} as Record<string,string>)[replyPreview?.fileType||""]||"#6b7280" }}>
              <span className="text-[8px] font-bold text-white uppercase leading-none">{(replyPreview?.fileType||"file").slice(0,4).toUpperCase()}</span>
            </div>
          ) : replyPreview?.imageUrl && !["pdf","doc","xls","ppt","zip","html","txt","code","file"].includes(replyPreview?.fileType || "") ? (
            (() => {
              const rMsg = msg.reply_to_id ? messages.find(m => m.id === msg.reply_to_id) : null;
              if ((rMsg as any)?.is_view_once) return <div className="w-9 h-9 rounded-md bg-muted flex items-center justify-center shrink-0"><EyeOff className="w-4 h-4 text-muted-foreground" /></div>;
              return <img src={replyPreview.imageUrl!} alt="" className="w-9 h-9 rounded-md object-cover shrink-0" />;
            })()
          ) : replyPreview?.content ? (() => {
              const trimmed = replyPreview.content.trim();
              const ytId = extractYouTubeId(trimmed);
              if (ytId) return <img src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`} alt="yt" className="w-12 h-9 rounded-md object-cover shrink-0" />;
              if (isInstagramUrl(trimmed)) return <IgReplyThumb url={trimmed} />;
              if (isPinterestUrl(trimmed)) return <PinReplyThumb url={trimmed} />;
              return null;
            })()
          : null;
          const replyRefMsg = msg.reply_to_id ? messages.find(m => m.id === msg.reply_to_id) : null;
          const replyIsViewOnce = !!(replyRefMsg as any)?.is_view_once;
          const replyLabel: React.ReactNode = replyIsViewOnce ? (
            ((replyRefMsg as any)?.file_type === "video" || detectFileTypeFromUrl((replyRefMsg as any)?.image_url || "") === "video") ? "View once video" : "View once photo"
          ) : replyPreview?.isInvisible ? <span className="italic opacity-60">Hidden message</span> :
            isAlbumReply ? `Album · ${replyAlbum!.length} ${replyAlbum!.every(m => m.file_type === "video") ? "videos" : "photos"}` :
            replyPreview?.fileType === "audio" ? "Voice message" :
            replyPreview?.fileType === "video" ? "Video" :
            replyPreview?.fileType === "gif" ? "GIF" :
            replyPreview?.fileType === "sticker" ? "Sticker" :
            ["pdf","doc","xls","ppt","zip","html","txt","code","file"].includes(replyPreview?.fileType || "") ? (replyPreview?.content ? replyPreview.content.split("|")[0] : getFileTypeLabel(replyPreview?.fileType || "file")) :
            (replyPreview?.hasImage && !replyPreview?.content) ? "Photo" :
            replyPreview?.content ? (() => {
              const words = replyPreview.content.split(/\s+/).filter(w => !/^https?:\/\//i.test(w) && w.length < 35);
              if (words.length === 0) {
                const trimmed = replyPreview.content.trim();
                if (extractYouTubeId(trimmed)) return "YouTube video";
                if (isInstagramUrl(trimmed)) return "Instagram post";
                if (isPinterestUrl(trimmed)) return "Pinterest post";
                try { const u = new URL(trimmed); return u.hostname.replace("www.", ""); } catch { return "Link"; }
              }
              const truncated = words.slice(0, 6).join(" ");
              const hadMore = words.length > 6 || replyPreview.content.split(/\s+/).length > words.length;
              return truncated + (hadMore ? "…" : "");
            })() :
            null;
          const isEditing = editingMessage?.id === msg.id;
          const emojiOnly = isEmojiOnly(msg.content) && !msg.image_url;
          const showAvatar = shouldShowAvatar(i);
          const fileType = msg.file_type || (msg.image_url ? detectFileTypeFromUrl(msg.image_url) : null);
          const hasImageCaption = !!(msg.image_url && msg.content && (fileType === "image" || !fileType));
          const msgReactions = getReactionsForMsg(msg.id);
          const groupedReactions = getGroupedReactions(msgReactions);
          const isHighlighted = highlightedMsgId === msg.id;
          const seenAtThisMsg = seenAvatarsByMessageId[msg.id] || [];
          const gameInviteMeta = parseGameInviteMessage(msg.content);
          const isGame = isGameMessage(msg.content);
          const isLeaderboard = msg.content === "__LEADERBOARD__";
          const isCall = isCallMessage(msg.content);
          const isGroupMsg = groupFirstIds.has(msg.id);
          const groupMsgs = isGroupMsg ? (msgIdToGroup.get(msg.id) ?? [msg]) : null;
          const isFullInvisible = isFullInvisibleMessage(msg.content);
          const hasInline = !isFullInvisible && hasInlineInvisible(msg.content);
          const isYtOnly = !!(msg.content && !msg.image_url && (() => { const parts = msg.content.trim().split(/\s+/); return parts.length === 1 && extractYouTubeId(parts[0]); })());
          const isIgOnly = !!(msg.content && !msg.image_url && (() => { const parts = msg.content.trim().split(/\s+/); return parts.length >= 1 && parts.some(p => isInstagramUrl(p)) && parts.every(p => isInstagramUrl(p)); })());
          const isSpotifyOnly = !!(msg.content && !msg.image_url && (() => { const parts = msg.content.trim().split(/\s+/); return parts.length === 1 && isSpotifyUrl(parts[0]); })());
          const isAppleMusicOnly = !!(msg.content && !msg.image_url && (() => { const parts = msg.content.trim().split(/\s+/); return parts.length === 1 && isAppleMusicUrl(parts[0]); })());
          const isPinterestOnly = !!(msg.content && !msg.image_url && (() => { const parts = msg.content.trim().split(/\s+/); return parts.length === 1 && isPinterestUrl(parts[0]); })());
          const isLinkOnly = !!(msg.content && !msg.image_url && !isYtOnly && !isIgOnly && !isSpotifyOnly && !isAppleMusicOnly && !isPinterestOnly && (() => { const parts = msg.content.trim().split(/\s+/); return parts.length === 1 && /^https?:\/\/\S+/.test(parts[0]); })());
          const hasYtMixed = !!(msg.content && !msg.image_url && !isYtOnly && (() => { const parts = msg.content.trim().split(/\s+/); return parts.length > 1 && parts.some(p => !!extractYouTubeId(p)); })());
          const hasIgMixed = !!(msg.content && !msg.image_url && !isIgOnly && (() => { const parts = msg.content.trim().split(/\s+/); return parts.length > 1 && parts.some(p => isInstagramUrl(p)) && !parts.every(p => isInstagramUrl(p)); })());
          const isRevealed = revealedMessages.has(msg.id);
          const gameSession = isGame && !isLeaderboard ? getSessionForMessage(msg.id) : null;

          return (
            <div key={msg.id} ref={(el) => { msgRefs.current[msg.id] = el; }}>
              {msg.id === firstUnreadId && <UnreadDivider count={initialUnreadCount} />}
              {showTime && (
                <div className="text-center my-3">
                  <span className="text-[10px] text-muted-foreground bg-muted/50 px-2 py-0.5 rounded-full">
                    {format(new Date(msg.created_at), "MMM d, h:mm a")}
                  </span>
                </div>
              )}
              <div
                className={`flex min-w-0 max-w-full ${isMine ? "justify-end" : "justify-start"} animate-message-in group ${isHighlighted ? "bg-white/10 rounded-xl transition-colors duration-500" : ""}`}
                onClick={() => !isFullInvisible && !isGame && !gameInviteMeta && !isCall && handleMsgTap(msg.id)}
              >
                {!isMine && (
                  <div className="w-7 mr-2 flex items-end pb-0.5 shrink-0">
                    {showAvatar && (
                      isAiReply ? (
                        <div className="w-6 h-6 rounded-full bg-[#0d0d0d] border border-white/15 flex items-center justify-center">
                          <Sparkles size={12} className="text-white" />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openProfileCardById(msg.sender_id);
                          }}
                          className="rounded-full hover:opacity-90 active:scale-95 transition-transform cursor-pointer focus:outline-none"
                          aria-label={`View ${getProfileName(msg.sender_id)} profile`}
                          title="Tap to view profile & last active"
                        >
                          <UserAvatar
                            name={getSenderProfile(msg.sender_id)?.full_name || getProfileName(msg.sender_id)}
                            avatarUrl={getSenderProfile(msg.sender_id)?.avatar_url}
                            size="xs"
                            className="w-6 h-6"
                          />
                        </button>
                      )
                    )}
                  </div>
                )}
                <div className="flex gap-1 max-w-[84%] sm:max-w-[65%] min-w-0 relative">
                  <div className={`relative flex flex-col min-w-0 max-w-full ${isMine ? "items-end" : "items-start"}`} ref={(el) => { bubbleRefs.current[msg.id] = el; }}>
                    {!isMine && shouldShowSenderHeader(i) && (
                      <div className="flex items-center gap-1.5 mb-1 ml-1">
                        {isAiReply ? (
                          <span className="text-[11px] font-semibold text-neutral-300">
                            Syroo AI
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openProfileCardById(msg.sender_id);
                            }}
                            className="text-[11px] font-semibold text-neutral-300 hover:text-white transition-colors cursor-pointer"
                          >
                            {getProfileName(msg.sender_id)}
                          </button>
                        )}
                      </div>
                    )}
                    {/* Smart Edit History Popup — opens above or below based on available space */}
                    {editHistoryMsgId === msg.id && (
                      <EditHistoryInlinePopup
                        messageId={msg.id}
                        currentContent={editHistoryContent}
                        isMine={editHistoryIsMine}
                        anchorRect={editHistoryAnchorRect}
                        onClose={() => { setEditHistoryMsgId(null); setEditHistoryAnchorRect(null); }}
                      />
                    )}
                    {emojiPickerState?.msgId === msg.id && (
                      <EmojiReactionPicker msgId={msg.id} isMine={isMine} anchorRect={emojiPickerState.rect} getAnchorRect={() => getMsgAnchorRect(msg.id)} onReact={handleReaction} onClose={() => setEmojiPickerState(null)} messageContent={msg.content} />
                    )}
                    {actionMenuState?.msgId === msg.id && (
                      <MessageActionMenu
                        getAnchorRect={() => actionMenuState!.rect ?? getBubbleAnchorRect(msg.id)}
                        isMine={isMine}
                        onClose={() => setActionMenuState(null)}
                        onViewReactions={
                          msgReactions.length > 0
                            ? () => {
                                setReactionsModalTab("all");
                                setReactionsModalMsgId(msg.id);
                              }
                            : undefined
                        }
                        reactionCount={msgReactions.length}
                        onCopy={msg.content || msg.image_url ? () => copyMessage(msg) : undefined}
                        onEdit={isMine && msg.content && !isFullInvisible ? () => startEdit(msg) : undefined}
                        onEditHistory={msg.edited_at ? () => { setEditHistoryMsgId(msg.id); setEditHistoryContent(msg.content); setEditHistoryIsMine(isMine); setEditHistoryAnchorRect(getBubbleAnchorRect(msg.id)); } : undefined}
                        createdAt={msg.created_at}
                      />
                    )}
                    <div className="flex items-center gap-1 min-w-0 max-w-full">
                      {isMine && !isGame && !isCall && !isLeaderboard && (
                        <div className={`flex items-center gap-0.5 shrink-0 transition-all duration-150 origin-right ${tapVisibleMsgId === msg.id ? "opacity-100 scale-100" : "opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100"}`}>
                          {(msg.content || msg.image_url || msg.edited_at || msgReactions.length > 0) && (
                            <button onClick={(e) => { e.stopPropagation(); const rect = (e.currentTarget as HTMLElement).getBoundingClientRect(); setActionMenuState(actionMenuState?.msgId === msg.id ? null : { msgId: msg.id, isMine: true, rect }); }} className="p-1.5 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted/60 transition-colors" aria-label="More options"><IgDotsIcon className="w-4 h-4" /></button>
                          )}
                          <button onClick={(e) => { e.stopPropagation(); setReplyTo(msg); textareaRef.current?.focus(); setTapVisibleMsgId(null); }} className="p-1.5 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted/60 transition-colors" aria-label="Reply"><Reply className="w-4 h-4" /></button>
                          <button onClick={(e) => { e.stopPropagation(); const rect = (e.currentTarget as HTMLElement).getBoundingClientRect(); setEmojiPickerState({ msgId: msg.id, isMine: true, rect }); }} className="p-1.5 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted/60 transition-colors" aria-label="React"><IgSmileIcon className="w-4 h-4" /></button>
                        </div>
                      )}
                      <div className="min-w-0 max-w-full">
                    {isGroupMsg && groupMsgs ? (
                      (() => {
                        const anyViewOnce = groupMsgs.some(gm => (gm as any).is_view_once);
                        if (anyViewOnce) {
                          const allOpened = groupMsgs.every(gm => !!(gm as any).viewed_at);
                          if (allOpened) {
                            return <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-muted text-muted-foreground text-sm cursor-default select-none"><EyeOff className="w-4 h-4 shrink-0" /><span>Opened</span></div>;
                          }
                          if (isMine) {
                            return (
                              <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-secondary text-foreground text-sm cursor-default select-none opacity-90">
                                <EyeOff className="w-4 h-4 shrink-0" />
                                <div className="flex flex-col items-start">
                                  <span className="font-medium leading-none mb-0.5">View once album</span>
                                  <span className="text-xs text-muted-foreground leading-none">Sent · locked</span>
                                </div>
                              </div>
                            );
                          }
                          return (
                            <button
                              className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-secondary text-foreground text-sm hover:bg-secondary/80 transition-colors"
                              onClick={(e) => { e.stopPropagation(); openViewOnce(groupMsgs[0]); }}
                            >
                              <EyeOff className="w-4 h-4 shrink-0" />
                              <div className="flex flex-col items-start">
                                <span className="font-medium leading-none mb-0.5">View once album</span>
                                <span className="text-xs text-muted-foreground leading-none">Tap to open</span>
                              </div>
                            </button>
                          );
                        }
                        return (
                          <div className="relative">
                            <MediaGroup items={groupMsgs} onOpen={(m) => {
                              const clickedIdx = groupMsgs.findIndex(gm => gm.id === m.id);
                              setMediaViewer({
                                url: m.image_url!,
                                type: m.file_type === "video" ? "video" : "image",
                                msg: m,
                                items: groupMsgs.map(gm => ({ url: gm.image_url!, type: gm.file_type === "video" ? "video" : "image", msg: gm })),
                                initialIndex: clickedIdx >= 0 ? clickedIdx : 0,
                              });
                            }} />
                          </div>
                        );
                      })()
                    ) : gameInviteMeta ? (
                      <ChatGameInviteCard meta={gameInviteMeta} isMine={isMine} />
                    ) : isCall ? (
                      <CallMessageBubble content={msg.content!} isMine={isMine} senderName={isMine ? userFullName : getProfileName(msg.sender_id)} createdAt={msg.created_at} otherDisplayName={getProfileName(msg.sender_id)} />
                    ) : isLeaderboard ? (
                      <div className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                        <LeaderboardMessage scores={gameScores} />
                      </div>
                    ) : isGame && gameSession ? (
                      <div className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                        <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="card" />
                        {getGameType(msg.content!) === "rps" && <RPSGame session={gameSession} isMine={isMine} userDisplayName={userDisplayName} otherDisplayName={(gameSession.state as any)?.player2 || "Opponent"} onMove={(choice) => handleRPSMove(gameSession, choice)} />}
                        {getGameType(msg.content!) === "ttt" && <TTTGame session={gameSession} isMine={isMine} userDisplayName={userDisplayName} otherDisplayName={(gameSession.state as any)?.player2 || "Opponent"} onMove={(idx) => handleTTTMove(gameSession, idx)} />}
                        {getGameType(msg.content!) === "chess" && <ChessGame session={gameSession} isMine={isMine} userDisplayName={userDisplayName} otherDisplayName={(gameSession.state as any)?.player2 || "Opponent"} onMove={(from, to, promotion) => handleChessMove(gameSession, from, to, promotion)} onResign={() => handleChessResign(gameSession)} onNewGame={() => handleChessNewGame(gameSession)} />}
                      </div>
                      ) : isGame && !gameSession ? (
                        (() => { missedSessionIdsRef.current.add(msg.id); return (
                          <div className={`rounded-2xl px-3.5 py-2 ${isAiReply ? "bg-[#0d0d0d] text-neutral-100 rounded-bl-md border border-white/15" : isMine ? "bg-chat-sent text-black rounded-br-md" : "bg-chat-received text-white rounded-bl-md"}`}>
                            <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="card" />
                            <p className="text-xs opacity-60">Loading game...</p>
                          </div>
                        ); })()
                    ) : emojiOnly ? (
                      <div className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                        <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="card" />
                        <p className="text-4xl leading-tight">{msg.content}</p>
                      </div>
                    ) : fileType === "gif" && msg.image_url ? (
                      <div className={`flex flex-col max-w-full ${isMine ? "items-end" : "items-start"}`}>
                        <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="card" />
                        <div className="relative inline-block max-w-full cursor-pointer rounded-xl overflow-hidden" onClick={(e) => { e.stopPropagation(); setMediaViewer({ url: msg.image_url!, type: "image", msg }); }}>
                          <img src={msg.image_url} alt="GIF" className="block max-w-[min(200px,56vw)] sm:max-w-[240px] max-h-[180px] sm:max-h-[220px] w-auto h-auto rounded-xl object-contain" />
                          <span className="absolute top-1.5 left-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded" style={{ background: "rgba(0,0,0,0.65)", color: "#fff", letterSpacing: "0.05em" }}>GIF</span>
                          <button
                            onClick={(e) => { e.stopPropagation(); void toggleStar(msg.image_url!, msg.image_url!, "", "gif"); }}
                            className="absolute top-1.5 right-1.5 rounded-full p-0.5"
                            style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)" }}
                          >
                            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" style={{ fill: starredUrls.has(msg.image_url!) ? "hsl(45,100%,60%)" : "none", stroke: starredUrls.has(msg.image_url!) ? "hsl(45,100%,60%)" : "white", strokeWidth: 1.8 }}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
                          </button>
                        </div>
                      </div>
                    ) : fileType === "sticker" && msg.image_url ? (
                      <div className={`flex flex-col max-w-full ${isMine ? "items-end" : "items-start"}`}>
                        <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="card" />
                        <div className="relative inline-block max-w-full cursor-pointer" onClick={(e) => { e.stopPropagation(); setMediaViewer({ url: msg.image_url!, type: "image", msg }); }}>
                          <img src={msg.image_url} alt="Sticker" className="block w-[110px] h-[110px] sm:w-[130px] sm:h-[130px] max-w-full object-contain" style={{ filter: "drop-shadow(0 2px 12px rgba(0,0,0,0.35))" }} />
                          <button
                            onClick={(e) => { e.stopPropagation(); void toggleStar(msg.image_url!, msg.image_url!, "", "sticker"); }}
                            className="absolute top-1 right-1 rounded-full p-0.5"
                            style={{ background: "rgba(0,0,0,0.45)", backdropFilter: "blur(4px)" }}
                          >
                            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" style={{ fill: starredUrls.has(msg.image_url!) ? "hsl(45,100%,60%)" : "none", stroke: starredUrls.has(msg.image_url!) ? "hsl(45,100%,60%)" : "white", strokeWidth: 1.8 }}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
                          </button>
                        </div>
                      </div>
                     ) : msg.image_url && (fileType === "image" || fileType === "video" || fileType === "spoiler" || fileType === "ai-image" || !fileType) ? (
                       (() => {
                         const isVO = !!(msg as any).is_view_once;
                         const voViewed = !!(msg as any).viewed_at;
                         const isVOMedia = isVO && (fileType === "image" || fileType === "video" || fileType === "spoiler" || !fileType);
                          if (isVOMedia) {
                            if (voViewed) {
                              return (
                                <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-muted text-muted-foreground text-sm cursor-default select-none">
                                  <EyeOff className="w-4 h-4 shrink-0" />
                                  <span>Opened</span>
                                </div>
                              );
                            }
                            if (isMine) {
                              return (
                                <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-secondary text-foreground text-sm cursor-default select-none opacity-90">
                                  <EyeOff className="w-4 h-4 shrink-0" />
                                  <div className="flex flex-col items-start">
                                    <span className="font-medium leading-none mb-0.5">{fileType === "video" ? "View once video" : "View once photo"}</span>
                                    <span className="text-xs text-muted-foreground leading-none">Sent · locked</span>
                                  </div>
                                </div>
                              );
                            }
                            return (
                              <button
                                className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-secondary text-foreground text-sm hover:bg-secondary/80 transition-colors"
                                onClick={(e) => { e.stopPropagation(); openViewOnce(msg); }}
                              >
                                <EyeOff className="w-4 h-4 shrink-0" />
                                <div className="flex flex-col items-start">
                                  <span className="font-medium leading-none mb-0.5">{fileType === "video" ? "View once video" : "View once photo"}</span>
                                  <span className="text-xs text-muted-foreground leading-none">Tap to open</span>
                                </div>
                              </button>
                            );
                          }
                         return (
                           <div className="relative inline-flex flex-col max-w-[min(220px,60vw)] sm:max-w-[320px] gap-1">
                             <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="card" />
                             <div className="rounded-xl overflow-hidden max-w-full w-fit">
                               <div className="relative overflow-hidden bg-black/20 max-w-full">
                                 {isVOMedia && isMine && (
                                   <div className="absolute top-1 left-1 z-10 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-semibold leading-none pointer-events-none">
                                     <EyeOff className="w-2.5 h-2.5" />
                                     {voViewed ? "Opened" : "1"}
                                   </div>
                                 )}
                                 {fileType === "video" ? (
                                   <div className="cursor-pointer max-w-full" onClick={(e) => { e.stopPropagation(); setMediaViewer({ url: msg.image_url!, type: "video", msg }); }}>
                                     <video src={msg.image_url} className="block max-w-[min(220px,60vw)] sm:max-w-[320px] max-h-[240px] sm:max-h-[340px] w-auto h-auto object-contain" preload="metadata" />
                                     <div className="absolute inset-0 flex items-center justify-center pointer-events-none"><div className="w-12 h-12 bg-black/50 rounded-full flex items-center justify-center"><Play className="w-6 h-6 text-white ml-0.5" /></div></div>
                                   </div>
                                 ) : fileType === "spoiler" ? (
                                   <SpoilerImage msgId={msg.id} src={msg.image_url} className="block max-w-[min(220px,60vw)] sm:max-w-[320px] max-h-[240px] sm:max-h-[340px] w-auto h-auto object-cover" onReveal={() => setMediaViewer({ url: msg.image_url!, type: "image", msg })} />
                                 ) : (
                                   <img src={msg.image_url} alt="shared" className="block max-w-[min(220px,60vw)] sm:max-w-[320px] max-h-[240px] sm:max-h-[340px] w-auto h-auto object-contain cursor-pointer" onClick={(e) => { e.stopPropagation(); setMediaViewer({ url: msg.image_url!, type: "image", msg }); }} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setImgContextMenu({ x: e.clientX, y: e.clientY, url: msg.image_url! }); }} />
                                 )}
                               </div>
                             </div>
                             {msg.content && (
                               <div className={`px-3 py-2 rounded-xl text-sm w-fit max-w-full break-words ${isAiReply ? "bg-[#0d0d0d] text-white self-start border border-white/15" : isMine ? "bg-white text-black self-end" : "bg-[#111111] text-white border border-white/15 self-start"}`}>
                                 <LinkifyText text={msg.content} isMine={isMine} createdAt={msg.created_at} currentUsername={userDisplayName} onMentionClick={handleMentionProfileClick} />
                               </div>
                             )}
                           </div>
                         );
                       })()
                     ) : msg.image_url && ["pdf", "doc", "xls", "ppt", "zip", "html", "txt", "code", "file"].includes(fileType || "") ? (
                      <div className="relative group/file">
                        <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="card" />
                        <FileMessageBubble
                          url={msg.image_url}
                          fileType={fileType || "file"}
                          fileName={msg.content || undefined}
                          isMine={isMine}
                        />
                        {isMine && (
                          <button
                            className="absolute -top-2 -right-2 w-5 h-5 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center opacity-0 group-hover/file:opacity-100 transition-opacity shadow-md z-10"
                            title="Delete file"
                            onClick={async (e) => {
                              e.stopPropagation();
                              await deleteStorageFile(msg.image_url!);
                              await supabase.from("messages").delete().eq("id", msg.id);
                              setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                              toast({ title: "File deleted" });
                            }}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ) : (isYtOnly || isIgOnly || isSpotifyOnly || isAppleMusicOnly || isPinterestOnly) ? (
                      // Pure rich embed — render naked, no bubble wrapper
                      <div className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                        <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="card" />
                        <LinkifyText text={msg.content!} isMine={isMine} createdAt={msg.created_at} currentUsername={userDisplayName} onMentionClick={handleMentionProfileClick} />
                      </div>
                    ) : isLinkOnly ? (
                      // Plain link — SEO/thumbnail card sits OUTSIDE the bubble (above), URL text stays in bubble
                      (() => {
                        const linkUrl = msg.content!.trim();
                        return (
                          <div className={`flex flex-col gap-1 ${isMine ? "items-end" : "items-start"} max-w-[75vw]`}>
                            <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="card" />
                            <LinkPreviewCard url={linkUrl} hideOnFail />
                            <div className={`rounded-2xl px-3.5 py-2 text-sm w-fit max-w-full ${isAiReply ? "bg-[#0d0d0d] text-white rounded-bl-md border border-white/15" : isMine ? "bg-chat-sent text-black rounded-br-md" : "bg-chat-received text-white rounded-bl-md"}`} style={{ overflowWrap: "break-word", wordBreak: "break-word" }}>
                              <a href={linkUrl} target="_blank" rel="noopener noreferrer" className={`underline transition-colors break-all ${isMine ? "text-black decoration-black/40 hover:decoration-black" : "text-white decoration-white/40 hover:decoration-white"}`}>{linkUrl}</a>
                            </div>
                          </div>
                        );
                      })()
                    ) : (hasYtMixed || hasIgMixed) ? (
                      // Mixed embed + text — embed card naked on top, caption bubble below
                      (() => {
                        const wordParts = msg.content!.trim().split(/\s+/);
                        const embedUrl = wordParts.find(p => extractYouTubeId(p) || isInstagramUrl(p))!;
                        const captionText = wordParts.filter(p => !extractYouTubeId(p) && !isInstagramUrl(p)).join(" ").trim();
                        return (
                          <div className={`flex flex-col gap-1 ${isMine ? "items-end" : "items-start"}`}>
                            <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="card" />
                            <LinkifyText text={embedUrl} isMine={isMine} createdAt={msg.created_at} currentUsername={userDisplayName} onMentionClick={handleMentionProfileClick} />
                            {captionText && (
                              <div className={`rounded-2xl px-3.5 py-2 text-sm w-fit max-w-[75vw] ${isAiReply ? "bg-[#0d0d0d] text-white rounded-bl-md border border-white/15" : isMine ? "bg-chat-sent text-black rounded-br-md" : "bg-chat-received text-white rounded-bl-md"}`} style={{ overflowWrap: "break-word", wordBreak: "break-word" }}>
                                <LinkifyText text={captionText} isMine={isMine} createdAt={msg.created_at} currentUsername={userDisplayName} onMentionClick={handleMentionProfileClick} />
                              </div>
                            )}
                          </div>
                        );
                      })()
                    ) : (
                      <div className={`flex flex-col gap-0 min-w-0 max-w-full ${isMine ? "items-end" : "items-start"}`}>
                        <ReplyPreviewBlock replyPreview={replyPreview} replierIsMine={isMine} msgIsMine={isMine} onJump={() => scrollToMessage(msg.reply_to_id!)} thumb={replyThumb} label={replyLabel} containerStyle="bubble" />
                      <div ref={(el) => { innerBubbleRefs.current[msg.id] = el; }} className={`rounded-2xl overflow-hidden max-w-full ${hasImageCaption ? "p-0 w-[min(220px,60vw)] sm:w-[300px]" : isEditing ? "px-3.5 py-2" : "px-3.5 py-2 w-fit"} ${isAiReply ? "bg-[#0d0d0d] text-white rounded-bl-md border border-white/15" : isMine ? "bg-chat-sent text-black rounded-br-md" : "bg-chat-received text-white rounded-bl-md"}`} style={{ overflowWrap: "break-word", wordBreak: "break-word", ...(isEditing && editBubbleWidth ? { width: Math.min(editBubbleWidth, window.innerWidth - 96) } : {}) }}>
                        {msg.image_url && fileType === "video" && (
                          <div className="relative rounded-lg overflow-hidden mb-1 cursor-pointer bg-black/20 max-w-[min(200px,56vw)] sm:max-w-[280px]" onClick={(e) => { e.stopPropagation(); setMediaViewer({ url: msg.image_url!, type: "video", msg }); }}>
                            <video src={msg.image_url} className="max-w-full max-h-[220px] sm:max-h-[300px] rounded-lg object-contain" preload="metadata" />
                            <div className="absolute inset-0 flex items-center justify-center"><div className="w-10 h-10 bg-black/50 rounded-full flex items-center justify-center"><Play className="w-5 h-5 text-white ml-0.5" /></div></div>
                          </div>
                        )}
                        {msg.image_url && fileType === "audio" && <div className="mb-1 max-w-full overflow-hidden"><VoiceMessagePlayer url={msg.image_url} isMine={isMine} /></div>}
                        {msg.image_url && fileType === "gif" && (
                          <div className="relative mb-1 inline-block max-w-full cursor-pointer" onClick={(e) => { e.stopPropagation(); setMediaViewer({ url: msg.image_url!, type: "image", msg }); }}>
                            <img src={msg.image_url} alt="GIF" className="block rounded-lg max-w-[min(190px,54vw)] sm:max-w-[240px] max-h-[180px] sm:max-h-[220px] object-contain" />
                            <span className="absolute top-1.5 left-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded" style={{ background: "rgba(0,0,0,0.6)", color: "#fff", letterSpacing: "0.05em" }}>GIF</span>
                          </div>
                        )}
                        {msg.image_url && fileType === "sticker" && (
                          <div className="mb-1 max-w-full cursor-pointer" onClick={(e) => { e.stopPropagation(); setMediaViewer({ url: msg.image_url!, type: "image", msg }); }}>
                            <img src={msg.image_url} alt="Sticker" className="block w-[108px] h-[108px] sm:w-[120px] sm:h-[120px] max-w-full object-contain" style={{ filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.3))" }} />
                          </div>
                        )}
                        {msg.image_url && (fileType === "image" || !fileType) && (
                          <img src={msg.image_url} alt="shared" className={`block cursor-pointer max-h-[240px] sm:max-h-[320px] object-cover ${hasImageCaption ? "w-full" : "rounded-lg mb-1 max-w-[min(200px,56vw)] sm:max-w-[280px] w-full"}`} onClick={(e) => { e.stopPropagation(); setMediaViewer({ url: msg.image_url!, type: "image", msg }); }} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setImgContextMenu({ x: e.clientX, y: e.clientY, url: msg.image_url! }); }} />
                        )}
                        <div className={hasImageCaption ? "px-3.5 pt-1.5 pb-2" : ""}>
                        {isFullInvisible ? (
                          <div className={`cursor-pointer select-none transition-all duration-400 ${isRevealed ? "invisible-message-revealed" : "invisible-message-hidden"}`} onClick={(e) => { e.stopPropagation(); toggleRevealMessage(msg.id); }}>
                            <p className="text-sm whitespace-pre-wrap break-words">{isRevealed ? getInvisibleContent(msg.content!) : "Hidden message..."}</p>
                          </div>
                        ) : isEditing ? (
                          <div className="flex flex-col gap-1 w-full">
                            <textarea
                              ref={editInputRef}
                              value={editText}
                              onChange={(e) => {
                                setEditText(e.target.value);
                                const el = e.currentTarget;
                                el.style.height = "auto";
                                el.style.height = el.scrollHeight + "px";
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); saveEdit(); }
                                if (e.key === "Escape") cancelEdit();
                              }}
                              rows={1}
                              className={`text-sm rounded-lg px-2 py-1 outline-none w-full resize-none overflow-hidden leading-relaxed whitespace-pre-wrap break-words ${isMine ? "bg-black/10 text-black border border-black/30" : "bg-white/10 text-white border border-white/30"}`}
                            />
                            <div className="flex justify-end gap-1.5">
                              <button onClick={saveEdit} className={isMine ? "text-black hover:opacity-70" : "text-white hover:opacity-70"}><Check className="w-4 h-4" /></button>
                              <button onClick={cancelEdit} className={isMine ? "text-black/60 hover:text-black" : "text-white/60 hover:text-white"}><X className="w-4 h-4" /></button>
                            </div>
                          </div>
                        ) : (
                          msg.content && (
                            <p className="text-sm whitespace-pre-wrap break-words">
                              {hasInline ? (
                                <InlineInvisibleText text={msg.content} msgId={msg.id} revealedParts={revealedInlineParts} onRevealPart={toggleRevealInlinePart} />
                              ) : (
                                <LinkifyText text={msg.content} isMine={isMine} createdAt={msg.created_at} currentUsername={userDisplayName} onMentionClick={handleMentionProfileClick} />
                              )}
                            </p>
                          )
                        )}
                        <div className="flex items-center gap-0.5 mt-0.5">
                          {msg.edited_at && (
                            <button onClick={(e) => { e.stopPropagation(); if (editHistoryMsgId === msg.id) { setEditHistoryMsgId(null); setEditHistoryAnchorRect(null); } else { setEditHistoryMsgId(msg.id); setEditHistoryContent(msg.content); setEditHistoryIsMine(isMine); setEditHistoryAnchorRect((e.currentTarget as HTMLElement).getBoundingClientRect()); } }} className={`text-[9px] italic transition-colors flex items-center gap-0.5 ${isMine ? "text-black/50 hover:text-black" : "text-white/50 hover:text-white/80"}`}>
                              <History className="w-2.5 h-2.5" /> edited
                            </button>
                          )}
                          {isFullInvisible && !isRevealed && <span className={`text-[9px] italic ${isMine ? "text-black/50" : "text-white/50"}`}>tap to reveal</span>}
                        </div>
                        </div>
                      </div>
                      </div>
                    )}
                       </div>
                       {!isMine && !isGame && !isCall && !isLeaderboard && (
                         <div className={`flex items-center gap-0.5 shrink-0 transition-all duration-150 origin-left ${tapVisibleMsgId === msg.id ? "opacity-100 scale-100" : "opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100"}`}>
                           <button onClick={(e) => { e.stopPropagation(); const rect = (e.currentTarget as HTMLElement).getBoundingClientRect(); setEmojiPickerState({ msgId: msg.id, isMine: false, rect }); }} className="p-1.5 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted/60 transition-colors" aria-label="React"><IgSmileIcon className="w-4 h-4" /></button>
                           <button onClick={(e) => { e.stopPropagation(); setReplyTo(msg); textareaRef.current?.focus(); setTapVisibleMsgId(null); }} className="p-1.5 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted/60 transition-colors" aria-label="Reply"><Reply className="w-4 h-4" /></button>
                           {(msg.content || msg.image_url || msg.edited_at || msgReactions.length > 0) && (
                             <button onClick={(e) => { e.stopPropagation(); const rect = (e.currentTarget as HTMLElement).getBoundingClientRect(); setActionMenuState(actionMenuState?.msgId === msg.id ? null : { msgId: msg.id, isMine: false, rect }); }} className="p-1.5 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted/60 transition-colors" aria-label="More options"><IgDotsIcon className="w-4 h-4" /></button>
                           )}
                         </div>
                       )}
                     </div>
                    {isFromBot && (
                      <span className={`absolute -top-1.5 ${isMine ? "-right-1.5" : "-left-1.5"} bg-blue-500 rounded-full w-5 h-5 flex items-center justify-center z-20 pointer-events-none`}>
                        <TelegramIcon size={13} />
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {Object.keys(groupedReactions).length > 0 && (
                <div className={`flex flex-wrap gap-1 mt-1 ${isMine ? "justify-end" : "justify-start pl-9"}`}>
                  {Object.entries(groupedReactions).map(([emoji, { count, hasMyReaction, reactorNames }]) => (
                    <ReactionBadge
                      key={emoji}
                      emoji={emoji}
                      count={count}
                      isMyReaction={hasMyReaction}
                      reactorNames={reactorNames}
                      onClick={() => handleReaction(msg.id, emoji)}
                    />
                  ))}
                </div>
              )}
              {seenAtThisMsg.length > 0 && (
                <div data-testid="seen-avatars-row" className="flex justify-end mt-1 mr-1 animate-message-in">
                  <button
                    type="button"
                    onClick={() => setSeenByModalMsg(msg)}
                    className="inline-flex items-center gap-1 py-0.5 px-1 rounded-full hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
                    aria-label={`Seen by ${seenAtThisMsg.map((s) => s.profile?.full_name || s.profile?.username || "member").join(", ")}`}
                    title="Tap to see who viewed this message"
                  >
                    <span className="flex items-center -space-x-1.5">
                      {seenAtThisMsg.slice(0, 5).map((s) => (
                        <UserAvatar
                          key={s.userId}
                          name={s.profile?.full_name || s.profile?.username || "User"}
                          avatarUrl={s.profile?.avatar_url}
                          size="xxs"
                          className="ring-2 ring-black"
                        />
                      ))}
                    </span>
                    {seenAtThisMsg.length > 5 && (
                      <span className="text-[10px] font-medium text-neutral-400 pl-0.5 tabular-nums">
                        +{seenAtThisMsg.length - 5}
                      </span>
                    )}
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {activeTypingUsers.length > 0 && !aiThinking && (
          <div data-testid="typing-indicator" className="flex justify-start animate-message-in">
            <div className="flex items-center gap-2 max-w-[80%]">
              <UserAvatar
                name={activeTypingUsers[0].name}
                avatarUrl={getSenderProfile(activeTypingUsers[0].id)?.avatar_url}
                size="xs"
                className="w-6 h-6"
              />
              <div className="bg-[#111111] border border-white/10 rounded-2xl rounded-bl-md px-3.5 py-2 flex items-center gap-2">
                <span className="text-[11px] text-neutral-400">
                  {activeTypingUsers.length === 1
                    ? `${activeTypingUsers[0].name} is typing`
                    : `${activeTypingUsers.map((t) => t.name).slice(0, 2).join(", ")} ${activeTypingUsers.length > 2 ? `+${activeTypingUsers.length - 2}` : ""} typing`}
                </span>
                <div className="flex gap-1 items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-white/70 animate-typing-dot" style={{ animationDelay: "0ms" }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-white/70 animate-typing-dot" style={{ animationDelay: "200ms" }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-white/70 animate-typing-dot" style={{ animationDelay: "400ms" }} />
                </div>
              </div>
            </div>
          </div>
        )}
        {aiThinking && (
          <div className="flex justify-start animate-message-in">
            <div className="flex items-center gap-2 max-w-[80%]">
              <div className="w-7 h-7 rounded-full bg-[#0d0d0d] border border-white/15 flex items-center justify-center shrink-0">
                <Sparkles size={14} className="text-white" />
              </div>
              <div className="bg-[#0d0d0d] border border-white/15 rounded-2xl rounded-bl-md px-4 py-3">
                <div className="flex gap-1 items-center">
                  <span className="w-2 h-2 rounded-full bg-white/80 animate-typing-dot" style={{ animationDelay: "0ms" }} />
                  <span className="w-2 h-2 rounded-full bg-white/80 animate-typing-dot" style={{ animationDelay: "200ms" }} />
                  <span className="w-2 h-2 rounded-full bg-white/80 animate-typing-dot" style={{ animationDelay: "400ms" }} />
                </div>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>


      {replyTo && (
        <div className="px-3 pt-1 relative z-10">
          <div className="flex items-center gap-2 mx-auto max-w-2xl bg-[#0a0a0a] border border-white/15 border-b-0 rounded-t-2xl px-3 py-1.5">
            <div className="w-0.5 h-6 rounded-full bg-white shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-semibold text-white leading-none mb-0.5">{replyTo.sender_id === userId ? "You" : getProfileName(replyTo.sender_id)}</p>
              <p className="text-[11px] text-neutral-400 truncate leading-none">{isFullInvisibleMessage(replyTo.content) ? "Hidden message" : replyTo.image_url && !replyTo.content ? "Photo" : replyTo.content || "Photo"}</p>
            </div>
            <button onClick={() => setReplyTo(null)} className="shrink-0 w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"><X className="w-3 h-3 text-neutral-300" /></button>
          </div>
        </div>
      )}

      {imageFiles.length > 0 && (
        <div className="px-3 pt-1 relative z-10">
          <div className={`mx-auto max-w-2xl bg-muted/40 border border-border border-b-0 px-3 pt-2 pb-2.5 ${replyTo ? "rounded-none" : "rounded-t-2xl"}`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-foreground">{imageFiles.length} file{imageFiles.length !== 1 ? "s" : ""} attached</span>
                {imageFiles.some(f => f.type.startsWith("image/") || f.type.startsWith("video/")) && (
                  <button
                    onClick={() => setNextViewOnce(v => !v)}
                    className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full transition-colors ${nextViewOnce ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted-foreground/20"}`}
                    title="View once"
                  >
                    <EyeOff className="w-2.5 h-2.5" />
                    View once
                  </button>
                )}
              </div>
              <button onClick={clearImage} className="w-5 h-5 rounded-full bg-muted hover:bg-muted-foreground/20 flex items-center justify-center transition-colors" title="Clear all">
                <X className="w-3 h-3 text-muted-foreground" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {imagePreviews.map((url, i) => (
                <div key={i} className="relative shrink-0 w-[72px] h-[72px] rounded-xl overflow-hidden border border-border/50">
                  {imageFiles[i]?.type.startsWith("video/") ? (
                    <video src={url} className={`w-full h-full object-cover ${spoilerStates[i] ? "blur-md" : ""}`} muted />
                  ) : (
                    <img src={url} alt="" className={`w-full h-full object-cover transition-all ${spoilerStates[i] ? "blur-md" : ""}`} />
                  )}
                  <div className="absolute inset-0 bg-black/20 opacity-0 hover:opacity-100 transition-opacity" />
                  <button
                    onClick={() => toggleSpoilerFile(i)}
                    className={`absolute bottom-1 left-1 w-5 h-5 rounded-full flex items-center justify-center transition-colors shadow-sm ${spoilerStates[i] ? "bg-primary text-primary-foreground" : "bg-black/60 text-white hover:bg-black/80"}`}
                    title={spoilerStates[i] ? "Remove spoiler" : "Mark as spoiler"}
                  >
                    <Eye className="w-2.5 h-2.5" />
                  </button>
                  <button
                    onClick={() => removeFile(i)}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white hover:bg-black/80 flex items-center justify-center transition-colors shadow-sm"
                    title="Remove"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {imagePreview && (
        <div className="px-3 pt-1 relative z-10">
          <div className={`flex items-center gap-2 mx-auto max-w-2xl bg-muted/40 border border-border border-b-0 px-3 py-1.5 ${replyTo ? "rounded-none" : "rounded-t-2xl"}`}>
            <div className="w-0.5 h-10 rounded-full bg-primary shrink-0" />
            {/* Thumbnail */}
            {imagePreview === "audio-file" ? (
              <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                <Volume2 className="w-4 h-4 text-primary" />
              </div>
            ) : imagePreview.startsWith("file-") ? (
              <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                {getFileIcon(imagePreview.replace("file-", ""))}
              </div>
            ) : imageFile?.type.startsWith("video/") ? (
              <video src={imagePreview} className="w-9 h-9 rounded-lg object-cover shrink-0" muted />
            ) : (
              <img src={imagePreview} alt="" className={`w-9 h-9 rounded-lg object-cover shrink-0 transition-all ${isSpoiler ? "blur-sm" : ""}`} />
            )}
            {/* Label */}
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-semibold text-foreground leading-none mb-0.5 truncate">
                {imageFile?.name || "Attachment"}
              </p>
              <p className="text-[11px] text-muted-foreground leading-none">
                {imagePreview === "audio-file" ? "Audio file"
                  : imagePreview.startsWith("file-") ? getFileTypeLabel(imagePreview.replace("file-", ""))
                  : imageFile?.type.startsWith("video/") ? "Video"
                  : "Photo"}
                {imageFile ? ` · ${formatFileSize(imageFile.size)}` : ""}
                {uploadProgress !== null && uploadProgress < 100 ? ` · ${uploadProgress}%` : ""}
              </p>
            </div>
            {/* Spoiler toggle (images only) */}
            {(imageFile?.type.startsWith("image/") || imageFile?.type.startsWith("video/")) && (
              <button
                onClick={() => setIsSpoiler(v => !v)}
                className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition-colors ${isSpoiler ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted-foreground/20"}`}
                title={isSpoiler ? "Remove spoiler" : "Mark as spoiler"}
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            )}
            {/* View once toggle (images/videos only) */}
            {(imageFile?.type.startsWith("image/") || imageFile?.type.startsWith("video/")) && (
              <button
                onClick={() => setNextViewOnce(v => !v)}
                className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition-colors ${nextViewOnce ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted-foreground/20"}`}
                title={nextViewOnce ? "Remove view once" : "View once"}
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            )}
            {nextViewOnce && (imageFile?.type.startsWith("image/") || imageFile?.type.startsWith("video/")) && (
              <span className="text-[10px] font-semibold text-primary leading-none shrink-0">View once</span>
            )}
            <button onClick={clearImage} className="shrink-0 w-5 h-5 rounded-full bg-muted hover:bg-muted-foreground/20 flex items-center justify-center transition-colors">
              <X className="w-3 h-3 text-muted-foreground" />
            </button>
          </div>
        </div>
      )}

      {voicePreviewUrl && !isRecording && (
        <div className="px-4 py-2 bg-card border-t border-border flex items-center gap-3 relative z-10">
          <VoiceMessagePlayer url={voicePreviewUrl} isMine={true} />
          <button onClick={cancelVoice} className="p-2 text-muted-foreground hover:text-destructive transition-colors rounded-full hover:bg-destructive/10"><Trash2 className="w-5 h-5" /></button>
        </div>
      )}

      <div className={`px-3 shrink-0 relative ${(replyTo || imagePreview || imageFiles.length > 0 || (voicePreviewUrl && !isRecording)) ? "pb-3 pt-0" : "py-3"}`}>
        {showSlashMenu && <SlashCommandMenu filter={text} onSelect={handleSlashSelect} isAdmin={isAdmin} />}
        {mentionMatch && mentionCandidates.length > 0 && !showSlashMenu && (
          <MentionMenu
            candidates={mentionCandidates}
            activeIndex={mentionActiveIndex}
            conversationTitle={activeConversation.title}
            onSelect={handleMentionSelect}
            onHoverIndex={setMentionActiveIndex}
          />
        )}
        {isMuted ? (
          <div className="flex items-center justify-center gap-2 bg-red-500/10 border border-red-500/30 rounded-full px-4 py-3 mx-auto max-w-2xl">
            <VolumeX className="w-4 h-4 text-red-400 shrink-0" />
            <span className="text-sm text-red-400 font-medium">You have been muted by the administrator</span>
          </div>
        ) : (
          <div className={`flex items-end gap-0.5 sm:gap-1.5 bg-[#0a0a0a] border border-white/15 px-2 sm:px-3.5 py-2 mx-auto max-w-2xl relative transition-all duration-200 focus-within:border-white/40 ${(replyTo || imagePreview || imageFiles.length > 0 || (voicePreviewUrl && !isRecording)) ? "rounded-b-2xl rounded-t-none" : isMultiline ? "rounded-2xl" : "rounded-full"}`}>
            <button
              type="button"
              data-testid="upload-media-btn"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload image, video, or file"
              title="Upload image, video, or file"
              className="p-1.5 text-muted-foreground hover:text-primary transition-colors shrink-0 mb-0.5"
            >
              <Paperclip className="w-5 h-5" />
            </button>
            <input type="file" ref={fileInputRef} onChange={handleFileSelect} multiple accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,.json,*/*" className="hidden" />
            <button
              type="button"
              data-testid="camera-capture-btn"
              onClick={() => {
                setShowEmojiGifPicker(false);
                setShowSlashCommandPopup(false);
                setShowCameraModal(true);
              }}
              aria-label="Open camera"
              title="Camera (Photo & Video)"
              className="p-1.5 text-muted-foreground hover:text-primary transition-colors shrink-0 mb-0.5"
            >
              <Camera className="w-5 h-5" />
            </button>
            {!text.trim() && !imageFile && imageFiles.length === 0 && !isRecording && !voicePreviewUrl && (
              <button
                type="button"
                data-testid="voice-record-btn"
                onClick={startRecording}
                aria-label="Record voice message"
                title="Voice message"
                className="p-1.5 text-muted-foreground hover:text-primary transition-colors shrink-0 mb-0.5"
              >
                <Mic className="w-5 h-5" />
              </button>
            )}
            <textarea
              ref={textareaRef}
              value={text}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
              onClick={(e) => updateMentionFromInput(e.currentTarget.value, e.currentTarget.selectionStart ?? e.currentTarget.value.length)}
              onKeyUp={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
                  updateMentionFromInput(e.currentTarget.value, e.currentTarget.selectionStart ?? e.currentTarget.value.length);
                }
              }}
              placeholder="Message... (@ to mention)"
              rows={1}
              className="flex-1 min-w-0 w-full min-h-[32px] leading-5 bg-transparent text-foreground placeholder:text-white/45 text-sm resize-none outline-none max-h-[200px] py-1.5 px-1"
            />

          {showSlashCommandPopup && (
            <div onClick={(e) => e.stopPropagation()}>
                <SlashCommandPopup onSelect={handleSlashSelect} isAdmin={isAdmin} onClose={() => setShowSlashCommandPopup(false)} />
            </div>
          )}
            {/* Emoji + GIF picker */}
            <div className="relative shrink-0">
              {showEmojiGifPicker && (
                <EmojiGifPicker
                    ref={emojiGifPickerRef}
                    onEmojiSelect={handleEmojiSelect}
                    onGifSelect={handleGifSelect}
                    onClose={() => setShowEmojiGifPicker(false)}
                    anchorRef={emojiPickerBtnRef as React.RefObject<HTMLButtonElement>}
                    starredUrls={starredUrls}
                    starredItems={starredItems}
                    onToggleStar={toggleStar}
                  />
              )}
              <button
                ref={emojiPickerBtnRef}
                onClick={(e) => {
                  e.stopPropagation();
                  if (showEmojiGifPicker) {
                    emojiGifPickerRef.current?.requestClose();
                  } else {
                    setShowEmojiGifPicker(true);
                    setShowSlashCommandPopup(false);
                  }
                }}
                className={`p-1.5 transition-colors mb-0.5 ${showEmojiGifPicker ? "text-primary" : "text-muted-foreground hover:text-primary"}`}
                title="Emoji & GIF"
              >
                <SmilePlus className="w-5 h-5" />
              </button>
            </div>
            <button
              onClick={() => setShowSlashCommandPopup(!showSlashCommandPopup)}
              className={`p-1.5 transition-colors shrink-0 mb-0.5 ${showSlashCommandPopup ? 'text-primary bg-primary/10 rounded-lg' : 'text-muted-foreground hover:text-primary'}`}
              title="Slash Commands"
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<path fillRule="evenodd" clipRule="evenodd" d="M15.2505 4.9999C15.2508 2.92883 16.93 1.25016 19.0011 1.25049C21.0721 1.25081 22.7508 2.93001 22.7505 5.00108C22.7501 7.07215 21.0709 8.75081 18.9999 8.75049L16.75 8.75013V15.2508L18.9999 15.2505C21.0709 15.2502 22.7501 16.9288 22.7505 18.9999C22.7508 21.071 21.0721 22.7502 19.0011 22.7505C16.93 22.7508 15.2508 21.0721 15.2505 19.0011L15.2501 16.75H8.75084L8.75049 19.0011C8.75016 21.0721 7.07097 22.7508 4.9999 22.7505C2.92883 22.7502 1.25016 21.071 1.25049 18.9999C1.25081 16.9288 2.93001 15.2502 5.00108 15.2505L7.25 15.2508V8.75013L5.00108 8.75049C2.93001 8.75081 1.25081 7.07215 1.25049 5.00108C1.25016 2.93001 2.92883 1.25081 4.9999 1.25049C7.07097 1.25016 8.75016 2.92883 8.75049 4.9999L8.75084 7.25H15.2501L15.2505 4.9999ZM7.25084 7.25L7.25049 5.00013C7.25029 3.75749 6.24277 2.75029 5.00013 2.75049C3.75749 2.75068 2.75029 3.7582 2.75049 5.00084C2.75068 6.24348 3.7582 7.25068 5.00084 7.25049L7.25084 7.25ZM19.0008 2.75049C17.7582 2.75029 16.7507 3.75749 16.7505 5.00013L16.7501 7.25013L19.0001 7.25049C20.2428 7.25068 21.2503 6.24348 21.2505 5.00084C21.2507 3.7582 20.2435 2.75068 19.0008 2.75049ZM8.75 8.75V15.25H15.25V8.75H8.75ZM21.2505 19.0001C21.2503 17.7575 20.2428 16.7503 19.0001 16.7505L16.7501 16.7508L16.7505 19.0008C16.7507 20.2435 17.7582 21.2507 19.0008 21.2505C20.2435 21.2503 21.2507 20.2428 21.2505 19.0001ZM2.75049 19.0001C2.75068 17.7575 3.7582 16.7503 5.00084 16.7505L7.25084 16.7508L7.25049 19.0008C7.25029 20.2435 6.24277 21.2507 5.00013 21.2505C3.75749 21.2503 2.75029 20.2428 2.75049 19.0001Z" fill="currentColor"/>
</svg>
            </button>
            {isRecording ? (
              <div className="flex items-center gap-2 shrink-0 mb-0.5">
                <span className="text-xs text-destructive font-mono animate-pulse">{formatRecordingTime(recordingTime)}</span>
                <button onClick={stopRecording} className="p-2 bg-destructive text-destructive-foreground rounded-full"><Square className="w-4 h-4" /></button>
              </div>
            ) : voicePreviewUrl ? (
              <button ref={sendButtonRef} onClick={sendVoice} disabled={sending} className="p-2 bg-primary text-primary-foreground rounded-full hover:brightness-110 disabled:opacity-30 shrink-0 mb-0.5"><Send className="w-4 h-4" /></button>
            ) : text.trim() || imageFile || imageFiles.length > 0 ? (
              <button ref={sendButtonRef} onClick={sendMessage} disabled={sending} className="p-2 bg-primary text-primary-foreground rounded-full hover:brightness-110 disabled:opacity-30 shrink-0 mb-0.5"><Send className="w-4 h-4" /></button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-full w-full overflow-hidden bg-background relative" onDrop={handleDrop} onDragOver={handleDragOver}>
      <div className="seamless-pattern" style={{ zIndex: 0 }} />

      {mediaViewer && (
        <MediaViewer
          url={mediaViewer.url}
          type={mediaViewer.type}
          onClose={() => setMediaViewer(null)}
          onSave={!mediaViewer.items && !mediaViewer.viewOnce ? () => downloadFile(mediaViewer.url) : undefined}
          onReply={!mediaViewer.items && mediaViewer.msg && !mediaViewer.viewOnce ? () => { setReplyTo(mediaViewer.msg!); setMediaViewer(null); } : undefined}
          items={mediaViewer.items}
          initialIndex={mediaViewer.initialIndex}
          onSaveItem={mediaViewer.items && !mediaViewer.viewOnce ? (url) => downloadFile(url) : undefined}
          onReplyItem={mediaViewer.items && !mediaViewer.viewOnce ? (msg) => { setReplyTo(msg); setMediaViewer(null); } : undefined}
          viewOnce={mediaViewer.viewOnce}
        />
      )}

      {imgContextMenu && (
        <>
          <div className="fixed inset-0 z-[99998]" onClick={() => setImgContextMenu(null)} />
          <div
            className="fixed z-[99999] bg-popover border border-border rounded-xl shadow-xl py-1 min-w-[160px] overflow-hidden"
            style={{ top: imgContextMenu.y, left: imgContextMenu.x }}
          >
            <button
              className="w-full text-left px-4 py-2 text-sm hover:bg-muted transition-colors flex items-center gap-2"
              onClick={async () => { setImgContextMenu(null); await copyImageToClipboard(imgContextMenu.url); }}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" /></svg>
              Copy image
            </button>
            <button
              className="w-full text-left px-4 py-2 text-sm hover:bg-muted transition-colors flex items-center gap-2"
              onClick={() => { setImgContextMenu(null); downloadFile(imgContextMenu.url); }}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 3v12" /></svg>
              Save image
            </button>
          </div>
        </>
      )}

      {/* View Reactions Popup — shows who gave which reaction */}
      {reactionsModalMsgId && (() => {
        const msgRxns = getReactionsForMsg(reactionsModalMsgId);
        const grouped = getGroupedReactions(msgRxns);
        const emojiEntries = Object.entries(grouped);
        const activeTab =
          reactionsModalTab === "all" || grouped[reactionsModalTab]
            ? reactionsModalTab
            : "all";
        const filteredRxns =
          activeTab === "all"
            ? msgRxns
            : msgRxns.filter((r) => r.emoji === activeTab);

        return (
          <div
            className="fixed inset-0 z-[99990] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
            onClick={() => setReactionsModalMsgId(null)}
          >
            <div
              className="w-full max-w-xs bg-[#0a0a0a] border border-white/15 rounded-2xl shadow-2xl overflow-hidden animate-message-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <SmilePlus className="w-4 h-4 text-white" />
                  <span className="text-xs font-semibold text-white">
                    Reactions · {msgRxns.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReactionsModalMsgId(null)}
                  className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
                  aria-label="Close reactions list"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {emojiEntries.length > 1 && (
                <div className="flex items-center gap-1 px-3 py-2 border-b border-white/10 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setReactionsModalTab("all")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeTab === "all"
                        ? "bg-white text-black"
                        : "text-neutral-400 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    All {msgRxns.length}
                  </button>
                  {emojiEntries.map(([em, info]) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setReactionsModalTab(em)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                        activeTab === em
                          ? "bg-white text-black"
                          : "text-neutral-300 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      <span>{em}</span>
                      <span className="tabular-nums">{info.count}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="max-h-[280px] overflow-y-auto divide-y divide-white/5">
                {filteredRxns.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-neutral-500">
                    No reactions yet
                  </div>
                ) : (
                  filteredRxns.map((r) => {
                    const reactorProfile = profilesMap[r.user_id] || (r.user_id === userId ? profile : undefined);
                    const name = reactorProfile?.full_name || getProfileName(r.user_id);
                    const handle = reactorProfile?.username;
                    const isSelf = r.user_id === userId;
                    return (
                      <button
                        type="button"
                        key={r.id}
                        onClick={() => {
                          if (reactorProfile) {
                            setReactionsModalMsgId(null);
                            setProfileCardUser(reactorProfile);
                          }
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        <UserAvatar name={name} avatarUrl={reactorProfile?.avatar_url} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-white truncate">
                            {name}
                            {isSelf ? " (You)" : ""}
                          </p>
                          {handle && (
                            <p className="text-[10px] text-neutral-500 truncate">@{handle}</p>
                          )}
                        </div>
                        <span className="text-lg leading-none shrink-0" aria-label={`Reacted with ${r.emoji}`}>
                          {r.emoji}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Seen By Popup (Instagram-style tap-to-view names) */}
      {seenByModalMsg && (() => {
        const viewers = getSeenUsersForMessage(seenByModalMsg);
        return (
          <div
            className="fixed inset-0 z-[99990] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
            onClick={() => setSeenByModalMsg(null)}
          >
            <div
              className="w-full max-w-xs bg-[#0a0a0a] border border-white/15 rounded-2xl shadow-2xl overflow-hidden animate-message-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-white" />
                  <span className="text-xs font-semibold text-white">
                    Seen by · {viewers.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSeenByModalMsg(null)}
                  className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
                  aria-label="Close seen by list"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-[280px] overflow-y-auto divide-y divide-white/5">
                {viewers.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-neutral-500">
                    No one else has seen this yet
                  </div>
                ) : (
                  viewers.map((v) => {
                    const name = v.profile?.full_name || v.profile?.username || "Member";
                    const handle = v.profile?.username;
                    return (
                      <button
                        type="button"
                        key={v.userId}
                        onClick={() => {
                          if (v.profile) {
                            setSeenByModalMsg(null);
                            setProfileCardUser(v.profile);
                          }
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        <UserAvatar name={name} avatarUrl={v.profile?.avatar_url} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-white truncate">{name}</p>
                          {handle && (
                            <p className="text-[10px] text-neutral-500 truncate">@{handle}</p>
                          )}
                        </div>
                        <span className="text-[10px] text-neutral-500 shrink-0 tabular-nums">
                          {format(new Date(v.seenAt), "h:mm a")}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* User Profile Card Popup — shows DP, full name, @username, Last Active, and Direct Message button (INCLUDING 1st admin) */}
      {profileCardUser && (() => {
        const isTargetOnline = visibleOnlineUserIds.has(profileCardUser.id);
        const lastActiveIso = getLastActiveForProfile(profileCardUser);
        const lastActiveText = formatLastActive(lastActiveIso);
        const isSelf = profileCardUser.id === userId;
        return (
          <div
            className="fixed inset-0 z-[99995] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setProfileCardUser(null)}
          >
            <div
              className="w-full max-w-[300px] bg-[#0a0a0a] border border-white/15 rounded-2xl shadow-2xl overflow-hidden animate-message-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-end px-3 pt-3">
                <button
                  type="button"
                  onClick={() => setProfileCardUser(null)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
                  aria-label="Close user profile"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="px-6 pb-6 pt-1 flex flex-col items-center text-center">
                <div className="relative">
                  <UserAvatar
                    name={profileCardUser.full_name}
                    avatarUrl={profileCardUser.avatar_url}
                    size="xl"
                  />
                  <span
                    className={`absolute bottom-1 right-1 w-4 h-4 rounded-full border-2 border-[#0a0a0a] ${
                      isTargetOnline ? "bg-[#22c55e]" : "bg-neutral-700"
                    }`}
                  />
                </div>

                <h3 className="text-base font-semibold text-white mt-4 truncate max-w-full">
                  {profileCardUser.full_name}
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5 truncate max-w-full">
                  @{profileCardUser.username}
                  {profileCardUser.is_admin ? " · Admin" : ""}
                </p>

                <div className="mt-4 pt-3.5 border-t border-white/10 w-full flex items-center justify-center gap-2 text-xs">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isTargetOnline ? "bg-[#22c55e]" : "bg-neutral-600"
                    }`}
                  />
                  <span className={isTargetOnline ? "text-white font-medium" : "text-neutral-400"}>
                    {isTargetOnline
                      ? "Online now"
                      : lastActiveText
                      ? `Last active ${lastActiveText}`
                      : "Offline"}
                  </span>
                </div>

                {!isSelf && (
                  <div className="mt-4 w-full space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        const target = profileCardUser;
                        setProfileCardUser(null);
                        void handleStartDirectChat(target);
                      }}
                      className="w-full h-10 rounded-xl bg-white text-black text-xs font-semibold hover:bg-white/90 transition-colors flex items-center justify-center gap-2"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Message @{profileCardUser.username}</span>
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const target = profileCardUser;
                          setProfileCardUser(null);
                          void startCall(target, "voice");
                        }}
                        className="h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-white text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Voice</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const target = profileCardUser;
                          setProfileCardUser(null);
                          void startCall(target, "video");
                        }}
                        className="h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-white text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>Video</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* DM, Create Group, and Group Info Modals */}
      <NewDirectChatModal
        open={showNewDm}
        onClose={() => setShowNewDm(false)}
        currentUser={profile}
        members={visibleMembers}
        onlineUserIds={visibleOnlineUserIds}
        onSelectUser={handleStartDirectChat}
      />

      <CreateGroupModal
        open={showNewGroup}
        onClose={() => setShowNewGroup(false)}
        currentUser={profile}
        members={visibleMembers}
        onlineUserIds={visibleOnlineUserIds}
        onCreateGroup={handleCreateGroup}
      />

      <GroupInfoModal
        open={showGroupInfo}
        onClose={() => setShowGroupInfo(false)}
        conversation={activeConversation}
        currentUser={profile}
        allMembers={visibleMembers}
        onlineUserIds={visibleOnlineUserIds}
        onAddMember={handleAddGroupMember}
        onRemoveMember={handleRemoveGroupMember}
        onLeaveGroup={handleLeaveGroup}
        onMessageMember={(m) => {
          void handleStartDirectChat(m);
        }}
      />

      <CameraCaptureModal
        open={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        onSend={handleCameraCaptureSend}
      />

      <CallHistoryModal
        open={isCallHistoryOpen}
        onClose={() => setCallHistoryOpen(false)}
        currentUserId={userId}
        profilesMap={profilesMap}
        onlineUserIds={visibleOnlineUserIds}
        onCallUser={(peer, type) => {
          void startCall(peer, type);
        }}
      />

      <GamePickerModal
        open={showGamePicker}
        onClose={() => setShowGamePicker(false)}
        mode={activeConversation.type === "dm" ? "duel" : "party"}
        conversationKey={activeConversationId}
        conversationDbId={activeConversationDbId}
        conversationTitle={activeConversation.title}
        targetUserId={activeConversation.type === "dm" ? activeConversation.partner?.id : undefined}
      />

      {/* Left Pane: WhatsApp-style Conversations Sidebar (PC fixed left; Mobile full-screen list) */}
      <div
        className={`${
          mobileView === "list" ? "flex" : "hidden md:flex"
        } w-full md:w-auto h-full shrink-0 relative z-20`}
      >
        <ChatSidebar
          currentUser={profile}
          conversations={conversationItems}
          activeConversationId={activeConversationId}
          openConversationId={openConversationId}
          onSelectConversation={handleSelectConversation}
          searchQuery={sidebarSearch}
          onSearchQueryChange={setSidebarSearch}
          filter={sidebarFilter}
          onFilterChange={setSidebarFilter}
          onlineUserIds={visibleOnlineUserIds}
          visibleMembers={visibleMembers}
          pendingApprovalsCount={pendingApprovalsCount}
          missedCallCount={missedCallCount}
          mobileTab={mobileTab}
          onMobileTabChange={setMobileTab}
          onOpenNewDm={() => setShowNewDm(true)}
          onOpenNewGroup={() => setShowNewGroup(true)}
          onOpenCallHistory={() => setCallHistoryOpen(true)}
          onStartDirectChat={(member) => {
            void handleStartDirectChat(member);
          }}
          onOpenProfileCard={(member) => setProfileCardUser(member)}
          onLogout={onLogout}
        />
      </div>

      {/* Right Pane: Active Chat Header + Thread + Composer (PC right pane; Mobile full-screen chat) */}
      <div
        className={`${
          mobileView === "chat" ? "flex" : "hidden md:flex"
        } flex-1 flex-col h-full min-w-0 relative z-10 overflow-hidden`}
      >
        {/* Chat Thread Header */}
        <div className="h-14 flex items-center justify-between gap-2 px-3 sm:px-4 bg-black/95 border-b border-white/10 shrink-0 relative z-30">
          <div ref={presencePopupRef} className="relative flex items-center gap-2 min-w-0">
            {/* Mobile Back Button to Chats List */}
            <button
              type="button"
              onClick={() => {
                if (typingTimeoutRef.current) {
                  clearTimeout(typingTimeoutRef.current);
                  typingTimeoutRef.current = null;
                }
                broadcastTyping(false);
                setReplyTo(null);
                setEditingMessage(null);
                setEditText("");
                setEditBubbleWidth(null);
                setActionMenuState(null);
                setEmojiPickerState(null);
                setSeenByModalMsg(null);
                setReactionsModalMsgId(null);
                setShowSlashMenu(false);
                setMentionMatch(null);
                setMentionActiveIndex(0);
                setMobileView("list");
              }}
              aria-label="Back to chats"
              className="md:hidden h-10 w-10 -ml-1.5 rounded-xl flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {/* Active Conversation Identity Trigger — opens the same Online/Members dropdown for Global, Private DM, and Group chats */}
            <button
              type="button"
              onClick={() => {
                setShowVideoCallPopup(false);
                setShowAiPopup(false);
                setShowPresencePopup((p) => !p);
              }}
              aria-expanded={showPresencePopup}
              aria-haspopup="true"
              className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 -mx-1 hover:bg-white/5 transition-colors cursor-pointer select-none min-w-0"
              aria-label="Online members and conversation info"
            >
              {activeConversation.type === "global" ? (
                <div className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                  <Globe className="w-4 h-4" />
                </div>
              ) : activeConversation.type === "group" ? (
                <div className="w-9 h-9 rounded-full bg-white/10 border border-white/15 text-white flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
              ) : (
                <div className="relative shrink-0">
                  <UserAvatar
                    name={activeConversation.partner?.full_name || activeConversation.title}
                    avatarUrl={activeConversation.partner?.avatar_url}
                    size="sm"
                  />
                  {activeConversation.partner &&
                    visibleOnlineUserIds.has(activeConversation.partner.id) && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#22c55e] ring-2 ring-black" />
                    )}
                </div>
              )}

              <div className="text-left min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-white text-sm tracking-tight truncate">
                    {activeConversation.title}
                  </span>
                  {activeConversation.type === "dm" && activeConversation.partner?.is_admin && (
                    <span className="text-[11px] text-white/45 shrink-0">· Admin</span>
                  )}
                </div>
                <div className="flex items-center gap-1 text-xs text-neutral-400 truncate">
                  {activeTypingUsers.length > 0 ? (
                    <span className="text-white truncate">
                      {activeTypingUsers.length === 1
                        ? `${activeTypingUsers[0].name} is typing…`
                        : `${activeTypingUsers.length} people typing…`}
                    </span>
                  ) : activeConversation.type === "dm" && activeConversation.partner ? (
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          visibleOnlineUserIds.has(activeConversation.partner.id)
                            ? "bg-[#22c55e]"
                            : "bg-neutral-600"
                        }`}
                      />
                      <span className="truncate">
                        @{activeConversation.partner.username} ·{" "}
                        {visibleOnlineUserIds.has(activeConversation.partner.id)
                          ? "Online"
                          : formatLastActive(getLastActiveForProfile(activeConversation.partner))
                          ? `Active ${formatLastActive(getLastActiveForProfile(activeConversation.partner))}`
                          : "Offline"}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 truncate tabular-nums">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          activeOnlineMembers.length > 0 ? "bg-[#22c55e]" : "bg-neutral-600"
                        }`}
                      />
                      <span className="truncate">
                        {activeOnlineMembers.length} online · {activeChatMembers.length} members
                      </span>
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-neutral-500 shrink-0 transition-transform duration-150 ${
                      showPresencePopup ? "rotate-180 text-white" : ""
                    }`}
                  />
                </div>
              </div>
            </button>

            {/* Unified Online / Members Dropdown (Global, Private DM, and Group — 1st Admin always visible) */}
            <div
              data-testid="presence-dropdown"
              className={`absolute top-full left-0 mt-3 z-[60] w-[288px] max-w-[calc(100vw-24px)] bg-[#0a0a0a] border border-white/15 rounded-2xl shadow-2xl overflow-hidden transition-all duration-200 origin-top-left ${
                showPresencePopup
                  ? "opacity-100 scale-100 translate-y-0 pointer-events-auto"
                  : "opacity-0 scale-95 -translate-y-1 pointer-events-none"
              }`}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  {activeConversation.type === "global" ? (
                    <Globe className="w-4 h-4 text-white shrink-0" />
                  ) : activeConversation.type === "group" ? (
                    <Users className="w-4 h-4 text-white shrink-0" />
                  ) : (
                    <MessageSquare className="w-4 h-4 text-white shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {activeConversation.type === "global"
                        ? "Syroo Members"
                        : activeConversation.type === "group"
                        ? `${activeConversation.title} Members`
                        : "Direct Chat Status"}
                    </p>
                    <p className="text-[10px] text-neutral-400 inline-flex items-center gap-1.5 tabular-nums">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          activeOnlineMembers.length > 0 ? "bg-[#22c55e]" : "bg-neutral-600"
                        }`}
                      />
                      <span>
                        {activeOnlineMembers.length} online · {activeChatMembers.length}{" "}
                        {activeChatMembers.length === 1 ? "member" : "members"}
                      </span>
                    </p>
                  </div>
                </div>
                <RunCat
                  state={
                    activeTypingUsers.length > 0
                      ? "running"
                      : activeOnlineMembers.length > 0
                      ? "walking"
                      : "sleeping"
                  }
                  size={32}
                  className="shrink-0"
                />
              </div>

              {activeChatMembers.length === 0 ? (
                <div className="px-4 py-5 text-center text-xs text-neutral-500">
                  No members yet
                </div>
              ) : (
                <div className="max-h-[300px] overflow-y-auto">
                  {activeOnlineMembers.length > 0 && (
                    <div>
                      <div className="px-3.5 py-2 bg-white/[0.03] border-b border-white/5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
                          Online
                        </span>
                        <span className="text-[10px] text-neutral-500 tabular-nums">
                          {activeOnlineMembers.length}
                        </span>
                      </div>
                      <div className="divide-y divide-white/5">
                        {activeOnlineMembers.map((m) => (
                          <button
                            type="button"
                            key={m.id}
                            onClick={() => {
                              setShowPresencePopup(false);
                              setProfileCardUser(m);
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-white/5 transition-colors cursor-pointer"
                          >
                            <div className="relative shrink-0">
                              <UserAvatar name={m.full_name} avatarUrl={m.avatar_url} size="sm" />
                              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#0a0a0a] bg-[#22c55e]" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-medium text-white truncate">
                                  {m.full_name}
                                  {m.id === userId ? " (You)" : ""}
                                </span>
                                {m.is_admin && (
                                  <span className="text-[10px] text-white/45 shrink-0">· Admin</span>
                                )}
                              </div>
                              <p className="text-[10px] text-neutral-500 truncate">
                                @{m.username} · Online
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeOfflineMembers.length > 0 && (
                    <div className={activeOnlineMembers.length > 0 ? "border-t border-white/10" : ""}>
                      <div className="px-3.5 py-2 bg-white/[0.03] border-b border-white/5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-600" />
                          Offline
                        </span>
                        <span className="text-[10px] text-neutral-500 tabular-nums">
                          {activeOfflineMembers.length}
                        </span>
                      </div>
                      <div className="divide-y divide-white/5">
                        {activeOfflineMembers.map((m) => {
                          const lastActiveTxt = formatLastActive(getLastActiveForProfile(m));
                          return (
                            <button
                              type="button"
                              key={m.id}
                              onClick={() => {
                                setShowPresencePopup(false);
                                setProfileCardUser(m);
                              }}
                              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-white/5 transition-colors cursor-pointer opacity-80 hover:opacity-100"
                            >
                              <div className="relative shrink-0">
                                <UserAvatar name={m.full_name} avatarUrl={m.avatar_url} size="sm" />
                                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#0a0a0a] bg-neutral-700" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-medium text-neutral-300 truncate">
                                    {m.full_name}
                                    {m.id === userId ? " (You)" : ""}
                                  </span>
                                  {m.is_admin && (
                                    <span className="text-[10px] text-white/45 shrink-0">· Admin</span>
                                  )}
                                </div>
                                <p className="text-[10px] text-neutral-500 truncate">
                                  @{m.username} · {lastActiveTxt ? `Active ${lastActiveTxt}` : "Offline"}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeConversation.type === "group" && (
                <div className="p-2 border-t border-white/10 bg-white/[0.02]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPresencePopup(false);
                      setShowGroupInfo(true);
                    }}
                    className="w-full h-8 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-white flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>Group Info &amp; Manage Members</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Header Actions: Syroo AI (Coming soon), Video Call (Coming soon), Info */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Syroo AI icon — Coming soon popover */}
            <div ref={aiPopupRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowPresencePopup(false);
                  setShowVideoCallPopup(false);
                  setShowAiPopup((v) => !v);
                }}
                aria-expanded={showAiPopup}
                aria-haspopup="true"
                aria-label="Syroo AI"
                title="Syroo AI"
                className={`h-9 w-9 rounded-lg flex items-center justify-center transition-colors ${
                  showAiPopup
                    ? "bg-white/15 text-white"
                    : "text-neutral-300 hover:text-white hover:bg-white/10"
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
              </button>

              <div
                className={`absolute top-full right-0 mt-2.5 z-[60] w-52 bg-[#0a0a0a] border border-white/15 rounded-xl shadow-2xl p-3 transition-all duration-200 origin-top-right ${
                  showAiPopup
                    ? "opacity-100 scale-100 translate-y-0 pointer-events-auto"
                    : "opacity-0 scale-95 -translate-y-1 pointer-events-none"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center shrink-0 text-white">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white leading-tight">Syroo AI</p>
                    <p className="text-[11px] text-neutral-400 leading-tight mt-0.5">Coming soon</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Multiplayer Games Hub Button */}
            <button
              type="button"
              data-testid="chat-games-btn"
              onClick={() => {
                setShowPresencePopup(false);
                setShowAiPopup(false);
                setShowVideoCallPopup(false);
                setShowGamePicker(true);
              }}
              aria-label={activeConversation.type === "dm" ? "Challenge to a 1v1 game" : "Launch group party game"}
              title={activeConversation.type === "dm" ? "Play 1v1 game" : "Play group party game"}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <Gamepad2 className="w-4 h-4 shrink-0" />
            </button>

            {/* Voice & Video Call — real WebRTC calls in DMs, Groups, and Global Chat */}
            {activeConversation.type === "dm" && activeConversation.partner ? (
              <>
                <button
                  type="button"
                  data-testid="dm-voice-call-btn"
                  onClick={() => {
                    setShowPresencePopup(false);
                    setShowAiPopup(false);
                    setShowVideoCallPopup(false);
                    void startCall(activeConversation.partner!, "voice", {
                      conversationId: activeConversationDbId,
                    });
                  }}
                  aria-label={`Voice call ${activeConversation.partner.full_name}`}
                  title={`Voice call ${activeConversation.partner.full_name}`}
                  className="h-9 w-9 rounded-lg flex items-center justify-center text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Phone className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  data-testid="dm-video-call-btn"
                  onClick={() => {
                    setShowPresencePopup(false);
                    setShowAiPopup(false);
                    setShowVideoCallPopup(false);
                    void startCall(activeConversation.partner!, "video", {
                      conversationId: activeConversationDbId,
                    });
                  }}
                  aria-label={`Video call ${activeConversation.partner.full_name}`}
                  title={`Video call ${activeConversation.partner.full_name}`}
                  className="h-9 w-9 rounded-lg flex items-center justify-center text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <Video className="w-4 h-4 shrink-0" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="group-voice-call-btn"
                  onClick={() => {
                    setShowPresencePopup(false);
                    setShowAiPopup(false);
                    setShowVideoCallPopup(false);
                    void startGroupCall({
                      conversationKey: activeConversationId,
                      conversationTitle: activeConversation.title,
                      callType: "voice",
                      members: activeChatMembers.map((m) => ({
                        id: m.id,
                        username: m.username,
                        full_name: m.full_name || m.username,
                        avatar_url: m.avatar_url ?? null,
                        is_admin: Boolean(m.is_admin),
                      })),
                    });
                  }}
                  aria-label={`Start group voice call in ${activeConversation.title}`}
                  title={
                    activeRooms[activeConversationId]
                      ? `Join active call (${activeRooms[activeConversationId].participantIds.length} in call)`
                      : `Group voice call`
                  }
                  className={`relative h-9 w-9 rounded-lg flex items-center justify-center transition-colors ${
                    activeRooms[activeConversationId]
                      ? "text-emerald-400 hover:bg-emerald-500/15"
                      : "text-neutral-300 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <Phone className="w-4 h-4 shrink-0" />
                  {activeRooms[activeConversationId] && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                </button>
                <button
                  type="button"
                  data-testid="group-video-call-btn"
                  onClick={() => {
                    setShowPresencePopup(false);
                    setShowAiPopup(false);
                    setShowVideoCallPopup(false);
                    void startGroupCall({
                      conversationKey: activeConversationId,
                      conversationTitle: activeConversation.title,
                      callType: "video",
                      members: activeChatMembers.map((m) => ({
                        id: m.id,
                        username: m.username,
                        full_name: m.full_name || m.username,
                        avatar_url: m.avatar_url ?? null,
                        is_admin: Boolean(m.is_admin),
                      })),
                    });
                  }}
                  aria-label={`Start group video call in ${activeConversation.title}`}
                  title={
                    activeRooms[activeConversationId]
                      ? `Join active video call (${activeRooms[activeConversationId].participantIds.length} in call)`
                      : `Group video call`
                  }
                  className={`relative h-9 w-9 rounded-lg flex items-center justify-center transition-colors ${
                    activeRooms[activeConversationId]
                      ? "text-emerald-400 hover:bg-emerald-500/15"
                      : "text-neutral-300 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <Video className="w-4 h-4 shrink-0" />
                  {activeRooms[activeConversationId] && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                </button>
              </>
            )}

            {activeConversation.type === "group" && (
              <button
                type="button"
                onClick={() => setShowGroupInfo(true)}
                aria-label="Group info"
                title="Group info & members"
                className="h-9 w-9 rounded-lg flex items-center justify-center text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <Info className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Live Join Banner when a Group / Global call is active */}
        {activeConversation.type !== "dm" && (
          <ActiveGroupCallBanner
            conversationKey={activeConversationId}
            availableMembers={activeChatMembers.map((m) => ({
              id: m.id,
              username: m.username,
              full_name: m.full_name || m.username,
              avatar_url: m.avatar_url ?? null,
              is_admin: Boolean(m.is_admin),
            }))}
          />
        )}

        {/* Active Chat Content */}
        <div className="flex-1 flex flex-col overflow-hidden relative min-w-0">
          {chatContent}
        </div>
      </div>
    </div>
  );
};

export default ChatBox;