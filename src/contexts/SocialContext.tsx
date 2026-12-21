import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  demoCreateOrGetDm,
  demoInsertMessage,
  loadDemoStore,
  saveDemoStore,
  subscribeDemoStore,
} from "@/lib/demoStore";
import { buildDmKey, GLOBAL_CONVERSATION_ID } from "@/lib/chatLogic";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
import {
  addSocialComment,
  createSocialHighlight,
  createSocialPost,
  createSocialStory,
  deleteSocialComment,
  deleteSocialPost,
  deleteSocialStory,
  fetchAllSocialData,
  markAllSocialNotificationsRead,
  markSocialStoryViewed,
  reactSocialStory,
  sendStoryReplyNotification,
  subscribeSocialRealtime,
  toggleSocialFollow,
  toggleSocialLike,
  toggleSocialSavedPost,
  updateSocialProfileExtras,
} from "@/lib/social/service";
import { groupStoriesByAuthor } from "@/lib/social/helpers";
import type {
  CreatePostInput,
  CreateStoryInput,
  SocialComment,
  SocialFollow,
  SocialHighlight,
  SocialLike,
  SocialNotification,
  SocialPost,
  SocialProfileExtras,
  SocialSavedPost,
  SocialStory,
  SocialStoryGroup,
  SocialStoryView,
} from "@/lib/social/types";
import type { ConversationRow, Message, UserProfile } from "@/components/chat/types";
import { toast } from "sonner";

export type ComposerMode = "post" | "reel" | "story";

interface SocialContextValue {
  loading: boolean;
  posts: SocialPost[];
  likes: SocialLike[];
  comments: SocialComment[];
  follows: SocialFollow[];
  savedPosts: SocialSavedPost[];
  savedPostIds: Set<string>;
  stories: SocialStory[];
  storyGroups: SocialStoryGroup[];
  storyViews: SocialStoryView[];
  viewedStoryIds: Set<string>;
  highlights: SocialHighlight[];
  notifications: SocialNotification[];
  unreadNotifCount: number;
  profileExtrasById: Record<string, SocialProfileExtras>;
  profilesById: Record<string, UserProfile>;
  profilesList: UserProfile[];
  conversations: ConversationRow[];
  composerOpen: boolean;
  composerMode: ComposerMode;
  openComposer: (mode?: ComposerMode) => void;
  closeComposer: () => void;
  refreshAll: () => Promise<void>;
  createPost: (input: CreatePostInput) => Promise<SocialPost | null>;
  deletePost: (postId: string) => Promise<void>;
  toggleLike: (postId: string) => Promise<void>;
  addComment: (postId: string, content: string, parentId?: string | null) => Promise<void>;
  deleteComment: (commentId: string) => Promise<void>;
  toggleFollow: (targetUserId: string) => Promise<void>;
  toggleSave: (postId: string) => Promise<void>;
  createStory: (input: CreateStoryInput) => Promise<SocialStory | null>;
  deleteStory: (storyId: string) => Promise<void>;
  markStoryViewed: (storyId: string) => Promise<void>;
  reactStory: (story: SocialStory, reaction: string) => Promise<void>;
  replyToStory: (story: SocialStory, text: string) => Promise<void>;
  createHighlight: (title: string, coverUrl: string, storyIds: string[]) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  updateMyProfile: (patch: { bio: string; website: string; full_name?: string; avatar_url?: string | null }) => Promise<void>;
  sharePostToChat: (post: SocialPost, conversationId: string | "global") => Promise<void>;
  isFollowing: (targetUserId: string) => boolean;
  isLikedByMe: (postId: string) => boolean;
  getPostLikeCount: (postId: string) => number;
  getPostComments: (postId: string) => SocialComment[];
}

const SocialContext = createContext<SocialContextValue | null>(null);

export function SocialProvider({ children }: { children: ReactNode }) {
  const { profile, setProfile } = useAuth();
  const userId = profile?.id ?? null;

  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [likes, setLikes] = useState<SocialLike[]>([]);
  const [comments, setComments] = useState<SocialComment[]>([]);
  const [follows, setFollows] = useState<SocialFollow[]>([]);
  const [savedPosts, setSavedPosts] = useState<SocialSavedPost[]>([]);
  const [stories, setStories] = useState<SocialStory[]>([]);
  const [storyViews, setStoryViews] = useState<SocialStoryView[]>([]);
  const [highlights, setHighlights] = useState<SocialHighlight[]>([]);
  const [notifications, setNotifications] = useState<SocialNotification[]>([]);
  const [profileExtras, setProfileExtras] = useState<SocialProfileExtras[]>([]);
  const [profilesList, setProfilesList] = useState<UserProfile[]>([]);
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<ComposerMode>("post");

  const loadProfilesAndConvs = useCallback(async () => {
    if (!userId) return;
    if (!isSupabaseConfigured) {
      const store = loadDemoStore();
      setProfilesList(store.profiles.filter((p) => p.approval_status === "approved" || p.is_admin));
      const myConvIds = new Set(
        store.conversationMembers.filter((m) => m.user_id === userId).map((m) => m.conversation_id)
      );
      setConversations(store.conversations.filter((c) => myConvIds.has(c.id)));
      return;
    }

    const [profRes, memRes] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: true }),
      db.from("conversation_members").select("conversation_id").eq("user_id", userId),
    ]);
    if (profRes.data) {
      const list = profRes.data as UserProfile[];
      setProfilesList(list.filter((p) => p.approval_status === "approved" || p.is_admin));
    }
    const convIds = ((memRes.data as Array<{ conversation_id: string }>) || []).map(
      (r) => r.conversation_id
    );
    if (convIds.length > 0) {
      const convRes = await db
        .from("conversations")
        .select("*")
        .in("id", convIds)
        .order("updated_at", { ascending: false });
      if (convRes.data) setConversations(convRes.data as ConversationRow[]);
    } else {
      setConversations([]);
    }
  }, [userId]);

  const refreshAll = useCallback(async () => {
    if (!userId) {
      setPosts([]);
      setLikes([]);
      setComments([]);
      setFollows([]);
      setSavedPosts([]);
      setStories([]);
      setStoryViews([]);
      setHighlights([]);
      setNotifications([]);
      setProfileExtras([]);
      setLoading(false);
      return;
    }

    const [data] = await Promise.all([fetchAllSocialData(userId), loadProfilesAndConvs()]);
    setPosts(data.posts);
    setLikes(data.likes);
    setComments(data.comments);
    setFollows(data.follows);
    setSavedPosts(data.savedPosts);
    setStories(data.stories);
    setStoryViews(data.storyViews);
    setHighlights(data.highlights);
    setNotifications(data.notifications);
    setProfileExtras(data.profileExtras);
    setLoading(false);
  }, [userId, loadProfilesAndConvs]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!userId) return;
    const unsubRt = subscribeSocialRealtime(userId, () => {
      void refreshAll();
    });
    const unsubDemo = !isSupabaseConfigured
      ? subscribeDemoStore(() => {
          void loadProfilesAndConvs();
        })
      : () => {};
    return () => {
      unsubRt();
      unsubDemo();
    };
  }, [userId, refreshAll, loadProfilesAndConvs]);

  const profilesById = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    for (const p of profilesList) map[p.id] = p;
    if (profile && !map[profile.id]) map[profile.id] = profile;
    return map;
  }, [profilesList, profile]);

  const usernameToId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of Object.values(profilesById)) {
      map[p.username.toLowerCase()] = p.id;
    }
    return map;
  }, [profilesById]);

  const profileExtrasById = useMemo(() => {
    const map: Record<string, SocialProfileExtras> = {};
    for (const e of profileExtras) map[e.user_id] = e;
    return map;
  }, [profileExtras]);

  const savedPostIds = useMemo(
    () => new Set(savedPosts.filter((s) => s.user_id === userId).map((s) => s.post_id)),
    [savedPosts, userId]
  );

  const viewedStoryIds = useMemo(
    () => new Set(storyViews.filter((v) => v.viewer_id === userId).map((v) => v.story_id)),
    [storyViews, userId]
  );

  const storyGroups = useMemo(
    () => (userId ? groupStoriesByAuthor(stories, userId, viewedStoryIds) : []),
    [stories, userId, viewedStoryIds]
  );

  const myNotifications = useMemo(
    () => notifications.filter((n) => n.recipient_id === userId),
    [notifications, userId]
  );

  const unreadNotifCount = useMemo(
    () => myNotifications.filter((n) => !n.is_read).length,
    [myNotifications]
  );

  const openComposer = useCallback((mode: ComposerMode = "post") => {
    setComposerMode(mode);
    setComposerOpen(true);
  }, []);

  const closeComposer = useCallback(() => setComposerOpen(false), []);

  const createPost = useCallback(
    async (input: CreatePostInput) => {
      if (!userId) {
        toast.error("Please sign in to post.");
        return null;
      }
      try {
        const created = await createSocialPost(userId, input, usernameToId);
        setPosts((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
        toast.success(input.post_type === "reel" ? "Reel published" : "Post shared");
        return created;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not publish post");
        return null;
      }
    },
    [userId, usernameToId]
  );

  const deletePost = useCallback(
    async (postId: string) => {
      if (!userId) return;
      try {
        await deleteSocialPost(postId, userId);
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        setSavedPosts((prev) => prev.filter((s) => s.post_id !== postId));
        toast.success("Post deleted");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not delete post");
      }
    },
    [userId]
  );

  const isLikedByMe = useCallback(
    (postId: string) => Boolean(userId && likes.some((l) => l.post_id === postId && l.user_id === userId)),
    [likes, userId]
  );

  const getPostLikeCount = useCallback(
    (postId: string) => likes.filter((l) => l.post_id === postId).length,
    [likes]
  );

  const getPostComments = useCallback(
    (postId: string) => comments.filter((c) => c.post_id === postId),
    [comments]
  );

  const isFollowing = useCallback(
    (targetUserId: string) =>
      Boolean(
        userId &&
          follows.some((f) => f.follower_id === userId && f.following_id === targetUserId)
      ),
    [follows, userId]
  );

  const toggleLike = useCallback(
    async (postId: string) => {
      if (!userId) return;
      const post = posts.find((p) => p.id === postId);
      if (!post) return;
      const liked = likes.some((l) => l.post_id === postId && l.user_id === userId);
      // Optimistic update
      setLikes((prev) =>
        liked
          ? prev.filter((l) => !(l.post_id === postId && l.user_id === userId))
          : [...prev, { post_id: postId, user_id: userId, created_at: new Date().toISOString() }]
      );
      await toggleSocialLike(postId, userId, post.author_id, liked);
    },
    [userId, posts, likes]
  );

  const addComment = useCallback(
    async (postId: string, content: string, parentId: string | null = null) => {
      if (!userId || !content.trim()) return;
      const post = posts.find((p) => p.id === postId);
      if (!post) return;
      try {
        const added = await addSocialComment(
          postId,
          userId,
          post.author_id,
          content,
          parentId,
          usernameToId
        );
        setComments((prev) => [...prev, added]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not add comment");
      }
    },
    [userId, posts, usernameToId]
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      if (!userId) return;
      await deleteSocialComment(commentId, userId);
      setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_id !== commentId));
    },
    [userId]
  );

  const toggleFollow = useCallback(
    async (targetUserId: string) => {
      if (!userId || userId === targetUserId) return;
      const following = follows.some(
        (f) => f.follower_id === userId && f.following_id === targetUserId
      );
      setFollows((prev) =>
        following
          ? prev.filter((f) => !(f.follower_id === userId && f.following_id === targetUserId))
          : [
              ...prev,
              {
                follower_id: userId,
                following_id: targetUserId,
                created_at: new Date().toISOString(),
              },
            ]
      );
      await toggleSocialFollow(userId, targetUserId, following);
    },
    [userId, follows]
  );

  const toggleSave = useCallback(
    async (postId: string) => {
      if (!userId) return;
      const saved = savedPostIds.has(postId);
      setSavedPosts((prev) =>
        saved
          ? prev.filter((s) => !(s.user_id === userId && s.post_id === postId))
          : [...prev, { user_id: userId, post_id: postId, created_at: new Date().toISOString() }]
      );
      await toggleSocialSavedPost(userId, postId, saved);
      toast.success(saved ? "Removed from saved" : "Saved to collection");
    },
    [userId, savedPostIds]
  );

  const createStory = useCallback(
    async (input: CreateStoryInput) => {
      if (!userId) return null;
      try {
        const created = await createSocialStory(userId, input);
        setStories((prev) => [created, ...prev]);
        toast.success("Story posted");
        return created;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not post story");
        return null;
      }
    },
    [userId]
  );

  const deleteStory = useCallback(
    async (storyId: string) => {
      if (!userId) return;
      await deleteSocialStory(storyId, userId);
      setStories((prev) => prev.filter((s) => s.id !== storyId));
      toast.success("Story deleted");
    },
    [userId]
  );

  const markStoryViewed = useCallback(
    async (storyId: string) => {
      if (!userId) return;
      setStoryViews((prev) => {
        if (prev.some((v) => v.story_id === storyId && v.viewer_id === userId)) return prev;
        return [
          ...prev,
          { story_id: storyId, viewer_id: userId, reaction: null, viewed_at: new Date().toISOString() },
        ];
      });
      await markSocialStoryViewed(storyId, userId);
    },
    [userId]
  );

  const reactStory = useCallback(
    async (story: SocialStory, reaction: string) => {
      if (!userId) return;
      setStoryViews((prev) => {
        const idx = prev.findIndex((v) => v.story_id === story.id && v.viewer_id === userId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], reaction, viewed_at: new Date().toISOString() };
          return next;
        }
        return [
          ...prev,
          { story_id: story.id, viewer_id: userId, reaction, viewed_at: new Date().toISOString() },
        ];
      });
      await reactSocialStory(story, userId, reaction);
      toast.success(`Sent ${reaction}`);
    },
    [userId]
  );

  const replyToStory = useCallback(
    async (story: SocialStory, text: string) => {
      if (!userId || !text.trim() || story.author_id === userId) return;
      const body = `Replied to your story: "${text.trim()}"`;
      if (!isSupabaseConfigured) {
        const conv = demoCreateOrGetDm(userId, story.author_id);
        if (conv) {
          const msg: Message = {
            id: crypto.randomUUID(),
            sender_id: userId,
            content: body,
            image_url: null,
            reply_to_id: null,
            file_type: null,
            edited_at: null,
            seen_at: null,
            created_at: new Date().toISOString(),
            group_id: null,
            is_spoiler: false,
            is_view_once: false,
            viewed_at: null,
            conversation_id: conv.id,
          };
          demoInsertMessage(msg);
        }
      } else {
        const dmKey = buildDmKey(userId, story.author_id);
        let convId: string | null = null;
        if (dmKey) {
          const { data: existing } = await db
            .from("conversations")
            .select("id")
            .eq("dm_key", dmKey)
            .maybeSingle();
          if (existing?.id) {
            convId = existing.id as string;
          } else {
            const { data: created } = await db
              .from("conversations")
              .insert({ type: "dm", dm_key: dmKey, created_by: userId })
              .select("id")
              .maybeSingle();
            if (created?.id) {
              convId = created.id as string;
              await db.from("conversation_members").insert([
                { conversation_id: convId, user_id: userId, role: "owner" },
                { conversation_id: convId, user_id: story.author_id, role: "member" },
              ]);
            }
          }
        }
        if (convId) {
          await supabase.from("messages").insert({
            sender_id: userId,
            content: body,
            conversation_id: convId,
          });
        }
      }
      await sendStoryReplyNotification(story, userId, text.trim());
      toast.success("Reply sent to messages");
    },
    [userId]
  );

  const createHighlight = useCallback(
    async (title: string, coverUrl: string, storyIds: string[]) => {
      if (!userId || !title.trim()) return;
      try {
        const hl = await createSocialHighlight(userId, title, coverUrl, storyIds);
        setHighlights((prev) => [hl, ...prev]);
        toast.success("Added to Highlights");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not create highlight");
      }
    },
    [userId]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!userId) return;
    setNotifications((prev) =>
      prev.map((n) => (n.recipient_id === userId ? { ...n, is_read: true } : n))
    );
    await markAllSocialNotificationsRead(userId);
  }, [userId]);

  const updateMyProfile = useCallback(
    async (patch: {
      bio: string;
      website: string;
      full_name?: string;
      avatar_url?: string | null;
    }) => {
      if (!userId || !profile) return;
      try {
        const updatedExtras = await updateSocialProfileExtras(userId, patch.bio, patch.website);
        setProfileExtras((prev) => [
          ...prev.filter((e) => e.user_id !== userId),
          updatedExtras,
        ]);

        const nextFullName = patch.full_name?.trim() || profile.full_name;
        const nextAvatar = patch.avatar_url !== undefined ? patch.avatar_url : profile.avatar_url;
        if (nextFullName !== profile.full_name || nextAvatar !== profile.avatar_url) {
          if (!isSupabaseConfigured) {
            const store = loadDemoStore();
            store.profiles = store.profiles.map((p) =>
              p.id === userId
                ? { ...p, full_name: nextFullName, avatar_url: nextAvatar, updated_at: new Date().toISOString() }
                : p
            );
            saveDemoStore(store);
            setProfile({ ...profile, full_name: nextFullName, avatar_url: nextAvatar });
          } else {
            const { data } = await supabase
              .from("profiles")
              .update({ full_name: nextFullName, avatar_url: nextAvatar })
              .eq("id", userId)
              .select("*")
              .maybeSingle();
            if (data) setProfile(data as UserProfile);
          }
        }
        toast.success("Profile updated");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not update profile");
      }
    },
    [userId, profile, setProfile]
  );

  const sharePostToChat = useCallback(
    async (post: SocialPost, conversationId: string | "global") => {
      if (!userId) return;
      const author = profilesById[post.author_id];
      const label = post.post_type === "reel" ? "Reel" : "Post";
      const snippet = post.caption ? ` — "${post.caption.slice(0, 80)}${post.caption.length > 80 ? "…" : ""}"` : "";
      const content = `Shared a ${label} by @${author?.username || "member"}${snippet}\n/social?post=${post.id}`;
      const isGlobal = conversationId === "global" || conversationId === GLOBAL_CONVERSATION_ID;
      const targetConvId = isGlobal ? null : conversationId;

      if (!isSupabaseConfigured) {
        const msg: Message = {
          id: crypto.randomUUID(),
          sender_id: userId,
          content,
          image_url: null,
          reply_to_id: null,
          file_type: null,
          edited_at: null,
          seen_at: null,
          created_at: new Date().toISOString(),
          group_id: null,
          is_spoiler: false,
          is_view_once: false,
          viewed_at: null,
          conversation_id: targetConvId,
        };
        demoInsertMessage(msg);
      } else {
        await supabase.from("messages").insert({
          sender_id: userId,
          content,
          conversation_id: targetConvId,
        });
      }
      toast.success("Shared to chat");
    },
    [userId, profilesById]
  );

  const value = useMemo<SocialContextValue>(
    () => ({
      loading,
      posts,
      likes,
      comments,
      follows,
      savedPosts,
      savedPostIds,
      stories,
      storyGroups,
      storyViews,
      viewedStoryIds,
      highlights,
      notifications: myNotifications,
      unreadNotifCount,
      profileExtrasById,
      profilesById,
      profilesList,
      conversations,
      composerOpen,
      composerMode,
      openComposer,
      closeComposer,
      refreshAll,
      createPost,
      deletePost,
      toggleLike,
      addComment,
      deleteComment,
      toggleFollow,
      toggleSave,
      createStory,
      deleteStory,
      markStoryViewed,
      reactStory,
      replyToStory,
      createHighlight,
      markAllNotificationsRead,
      updateMyProfile,
      sharePostToChat,
      isFollowing,
      isLikedByMe,
      getPostLikeCount,
      getPostComments,
    }),
    [
      loading,
      posts,
      likes,
      comments,
      follows,
      savedPosts,
      savedPostIds,
      stories,
      storyGroups,
      storyViews,
      viewedStoryIds,
      highlights,
      myNotifications,
      unreadNotifCount,
      profileExtrasById,
      profilesById,
      profilesList,
      conversations,
      composerOpen,
      composerMode,
      openComposer,
      closeComposer,
      refreshAll,
      createPost,
      deletePost,
      toggleLike,
      addComment,
      deleteComment,
      toggleFollow,
      toggleSave,
      createStory,
      deleteStory,
      markStoryViewed,
      reactStory,
      replyToStory,
      createHighlight,
      markAllNotificationsRead,
      updateMyProfile,
      sharePostToChat,
      isFollowing,
      isLikedByMe,
      getPostLikeCount,
      getPostComments,
    ]
  );

  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
}

export function useSocial() {
  const ctx = useContext(SocialContext);
  if (!ctx) throw new Error("useSocial must be used within a SocialProvider");
  return ctx;
}
