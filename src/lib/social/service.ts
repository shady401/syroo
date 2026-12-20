import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { extractHashtags, extractMentions, isUuid, sanitizeWebsiteUrl } from "./helpers";
import { createSeededSocialStore } from "./seedData";
import type {
  CreatePostInput,
  CreateStoryInput,
  SocialComment,
  SocialFollow,
  SocialHighlight,
  SocialLike,
  SocialNotification,
  SocialNotificationKind,
  SocialPost,
  SocialProfileExtras,
  SocialRealtimeEvent,
  SocialSavedPost,
  SocialStoreState,
  SocialStory,
  SocialStoryView,
} from "./types";

const LOCAL_STORE_KEY = "syroo_social_store_v1";
const LOCAL_BC_NAME = "syroo_social_v1";
const LOCAL_CHANGE_EVENT = "syroo-social-local-changed";

// Generated Database types omit newer Syroo migrations; query through untyped handle.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

function emptyStore(): SocialStoreState {
  return {
    posts: [],
    likes: [],
    comments: [],
    follows: [],
    savedPosts: [],
    stories: [],
    storyViews: [],
    highlights: [],
    notifications: [],
    profileExtras: [],
  };
}

export function loadLocalSocialStore(): SocialStoreState {
  if (typeof window === "undefined") return emptyStore();
  try {
    const raw = window.localStorage.getItem(LOCAL_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SocialStoreState>;
      if (parsed && Array.isArray(parsed.posts)) {
        return {
          posts: parsed.posts,
          likes: Array.isArray(parsed.likes) ? parsed.likes : [],
          comments: Array.isArray(parsed.comments) ? parsed.comments : [],
          follows: Array.isArray(parsed.follows) ? parsed.follows : [],
          savedPosts: Array.isArray(parsed.savedPosts) ? parsed.savedPosts : [],
          stories: Array.isArray(parsed.stories) ? parsed.stories : [],
          storyViews: Array.isArray(parsed.storyViews) ? parsed.storyViews : [],
          highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          profileExtras: Array.isArray(parsed.profileExtras) ? parsed.profileExtras : [],
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  const seeded = createSeededSocialStore();
  saveLocalSocialStore(seeded);
  return seeded;
}

function saveLocalSocialStore(store: SocialStoreState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(store));
    window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
  } catch {
    // ignore quota errors
  }
}

let localBc: BroadcastChannel | null = null;
function getLocalBc(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!localBc) localBc = new BroadcastChannel(LOCAL_BC_NAME);
  return localBc;
}

// Single ref-counted Supabase Realtime channel (prevents destroying active listeners)
type SocialSyncListener = {
  userId: string;
  onSync: (event: SocialRealtimeEvent) => void;
};

let sharedSocialChannel: ReturnType<typeof supabase.channel> | null = null;
let sharedSocialReady: Promise<void> | null = null;
const syncListeners = new Set<SocialSyncListener>();

function ensureSharedSocialChannel() {
  if (sharedSocialChannel && sharedSocialReady) {
    return { channel: sharedSocialChannel, ready: sharedSocialReady };
  }
  const ch = supabase.channel("syroo-social-rt", {
    config: { broadcast: { self: false, ack: false } },
  });
  ch.on("broadcast", { event: "social_sync" }, ({ payload }) => {
    const evt = payload as SocialRealtimeEvent | null;
    if (!evt || evt.kind !== "sync") return;
    syncListeners.forEach((listener) => {
      listener.onSync(evt);
    });
  });
  sharedSocialChannel = ch;
  sharedSocialReady = new Promise<void>((resolve) => {
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        resolve();
      }
    });
  });
  return { channel: ch, ready: sharedSocialReady };
}

export function subscribeSocialRealtime(
  userId: string,
  onSync: (event: SocialRealtimeEvent) => void
): () => void {
  if (!isSupabaseConfigured) {
    const onLocal = () => {
      onSync({ kind: "sync", fromUserId: userId, entity: "post", ts: Date.now() });
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === LOCAL_STORE_KEY) onLocal();
    };
    const bc = getLocalBc();
    const onBc = (e: MessageEvent<SocialRealtimeEvent>) => {
      if (e.data && e.data.kind === "sync") onSync(e.data);
    };
    window.addEventListener(LOCAL_CHANGE_EVENT, onLocal);
    window.addEventListener("storage", onStorage);
    bc?.addEventListener("message", onBc);
    return () => {
      window.removeEventListener(LOCAL_CHANGE_EVENT, onLocal);
      window.removeEventListener("storage", onStorage);
      bc?.removeEventListener("message", onBc);
    };
  }

  const listener: SocialSyncListener = { userId, onSync };
  syncListeners.add(listener);
  ensureSharedSocialChannel();

  return () => {
    syncListeners.delete(listener);
    if (syncListeners.size === 0 && sharedSocialChannel) {
      const toRemove = sharedSocialChannel;
      sharedSocialChannel = null;
      sharedSocialReady = null;
      supabase.removeChannel(toRemove);
    }
  };
}

export function emitSocialSync(
  fromUserId: string,
  entity: SocialRealtimeEvent["entity"]
): void {
  const evt: SocialRealtimeEvent = { kind: "sync", fromUserId, entity, ts: Date.now() };
  if (!isSupabaseConfigured) {
    getLocalBc()?.postMessage(evt);
    return;
  }
  const { channel, ready } = ensureSharedSocialChannel();
  ready.then(() => {
    channel.send({ type: "broadcast", event: "social_sync", payload: evt }).catch(() => {});
  });
}

// Convert uploaded File to compressed data URL for safe local preview or fallback
export async function fileToOptimizedDataUrl(file: File, maxDim = 1280, quality = 0.82): Promise<string> {
  if (file.type.startsWith("video/")) {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read video file."));
      reader.readAsDataURL(file);
    });
  }

  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve(String(reader.result || ""));
      img.src = String(reader.result || "");
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

export async function uploadSocialMedia(file: File, userId: string): Promise<{ url: string; type: "image" | "video" }> {
  const type: "image" | "video" = file.type.startsWith("video/") ? "video" : "image";
  if (isSupabaseConfigured) {
    try {
      const ext = (file.name.split(".").pop() || (type === "video" ? "mp4" : "jpg")).toLowerCase();
      const path = `social/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage
        .from("chat-media")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (!error) {
        const { data } = supabase.storage.from("chat-media").getPublicUrl(path);
        if (data?.publicUrl) return { url: data.publicUrl, type };
      }
    } catch {
      // Fall through to compressed data URL
    }
  }
  const url = await fileToOptimizedDataUrl(file);
  return { url, type };
}

export async function fetchAllSocialData(currentUserId: string): Promise<SocialStoreState> {
  if (!isSupabaseConfigured) {
    return loadLocalSocialStore();
  }

  try {
    const [
      postsRes,
      likesRes,
      commentsRes,
      followsRes,
      savedRes,
      storiesRes,
      storyViewsRes,
      highlightsRes,
      notifsRes,
      extrasRes,
    ] = await Promise.all([
      db.from("social_posts").select("*").order("created_at", { ascending: false }).limit(200),
      db.from("social_likes").select("*"),
      db.from("social_comments").select("*").order("created_at", { ascending: true }),
      db.from("social_follows").select("*"),
      db.from("social_saved_posts").select("*").eq("user_id", currentUserId),
      db.from("social_stories").select("*").order("created_at", { ascending: false }),
      db.from("social_story_views").select("*"),
      db.from("social_highlights").select("*").order("created_at", { ascending: false }),
      db
        .from("social_notifications")
        .select("*")
        .eq("recipient_id", currentUserId)
        .order("created_at", { ascending: false })
        .limit(100),
      db.from("social_profile_extras").select("*"),
    ]);

    return {
      posts: (postsRes.data as SocialPost[]) || [],
      likes: (likesRes.data as SocialLike[]) || [],
      comments: (commentsRes.data as SocialComment[]) || [],
      follows: (followsRes.data as SocialFollow[]) || [],
      savedPosts: (savedRes.data as SocialSavedPost[]) || [],
      stories: (storiesRes.data as SocialStory[]) || [],
      storyViews: (storyViewsRes.data as SocialStoryView[]) || [],
      highlights: (highlightsRes.data as SocialHighlight[]) || [],
      notifications: (notifsRes.data as SocialNotification[]) || [],
      profileExtras: (extrasRes.data as SocialProfileExtras[]) || [],
    };
  } catch {
    return emptyStore();
  }
}

async function createNotification(input: {
  recipient_id: string;
  actor_id: string;
  kind: SocialNotificationKind;
  post_id?: string | null;
  story_id?: string | null;
  message?: string;
}): Promise<SocialNotification | null> {
  if (!input.recipient_id || input.recipient_id === input.actor_id) return null;
  const now = new Date().toISOString();
  const notif: SocialNotification = {
    id: crypto.randomUUID(),
    recipient_id: input.recipient_id,
    actor_id: input.actor_id,
    kind: input.kind,
    post_id: input.post_id ?? null,
    story_id: input.story_id ?? null,
    message: input.message || "",
    is_read: false,
    created_at: now,
  };

  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    store.notifications = [notif, ...store.notifications].slice(0, 200);
    saveLocalSocialStore(store);
    emitSocialSync(input.actor_id, "notification");
    return notif;
  }

  const { data } = await db
    .from("social_notifications")
    .insert({
      recipient_id: notif.recipient_id,
      actor_id: notif.actor_id,
      kind: notif.kind,
      post_id: isUuid(notif.post_id) ? notif.post_id : null,
      story_id: isUuid(notif.story_id) ? notif.story_id : null,
      message: notif.message,
      is_read: false,
    })
    .select("*")
    .maybeSingle();
  emitSocialSync(input.actor_id, "notification");
  return (data as SocialNotification) || null;
}

export async function createSocialPost(
  authorId: string,
  input: CreatePostInput,
  usernameToId: Record<string, string>
): Promise<SocialPost> {
  const now = new Date().toISOString();
  const hashtags = extractHashtags(input.caption);
  const mentions = extractMentions(input.caption);
  const taggedIds = new Set<string>(input.tagged_user_ids || []);
  for (const m of mentions) {
    const uid = usernameToId[m.toLowerCase()];
    if (uid && uid !== authorId) taggedIds.add(uid);
  }

  const post: SocialPost = {
    id: crypto.randomUUID(),
    author_id: authorId,
    post_type: input.post_type,
    caption: input.caption.trim(),
    location: input.location.trim(),
    media_items: input.media_items,
    filter_id: input.filter_id,
    hashtags,
    mentions,
    tagged_user_ids: Array.from(taggedIds),
    created_at: now,
    updated_at: now,
  };

  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    store.posts = [post, ...store.posts];
    saveLocalSocialStore(store);
  } else {
    const { data, error } = await db
      .from("social_posts")
      .insert({
        id: post.id,
        author_id: post.author_id,
        post_type: post.post_type,
        caption: post.caption,
        location: post.location,
        media_items: post.media_items,
        filter_id: post.filter_id,
        hashtags: post.hashtags,
        mentions: post.mentions,
        tagged_user_ids: post.tagged_user_ids.filter(isUuid),
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (data) Object.assign(post, data);
  }

  for (const m of mentions) {
    const targetId = usernameToId[m.toLowerCase()];
    if (targetId && targetId !== authorId) {
      void createNotification({
        recipient_id: targetId,
        actor_id: authorId,
        kind: "mention",
        post_id: post.id,
        message: `mentioned you in a ${post.post_type}`,
      });
    }
  }

  emitSocialSync(authorId, "post");
  return post;
}

export async function deleteSocialPost(postId: string, actorId: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    store.posts = store.posts.filter((p) => p.id !== postId);
    store.likes = store.likes.filter((l) => l.post_id !== postId);
    store.comments = store.comments.filter((c) => c.post_id !== postId);
    store.savedPosts = store.savedPosts.filter((s) => s.post_id !== postId);
    saveLocalSocialStore(store);
  } else {
    const { error } = await db.from("social_posts").delete().eq("id", postId);
    if (error) throw new Error(error.message);
  }
  emitSocialSync(actorId, "post");
}

export async function toggleSocialLike(
  postId: string,
  userId: string,
  postAuthorId: string,
  currentlyLiked: boolean
): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    if (currentlyLiked) {
      store.likes = store.likes.filter((l) => !(l.post_id === postId && l.user_id === userId));
    } else if (!store.likes.some((l) => l.post_id === postId && l.user_id === userId)) {
      store.likes = [...store.likes, { post_id: postId, user_id: userId, created_at: new Date().toISOString() }];
    }
    saveLocalSocialStore(store);
  } else if (currentlyLiked) {
    await db.from("social_likes").delete().eq("post_id", postId).eq("user_id", userId);
  } else {
    await db.from("social_likes").insert({ post_id: postId, user_id: userId });
  }

  if (!currentlyLiked && postAuthorId !== userId) {
    void createNotification({
      recipient_id: postAuthorId,
      actor_id: userId,
      kind: "like",
      post_id: postId,
      message: "liked your post",
    });
  }
  emitSocialSync(userId, "like");
}

export async function addSocialComment(
  postId: string,
  authorId: string,
  postAuthorId: string,
  content: string,
  parentId: string | null = null,
  usernameToId: Record<string, string> = {}
): Promise<SocialComment> {
  const clean = content.trim();
  const comment: SocialComment = {
    id: crypto.randomUUID(),
    post_id: postId,
    author_id: authorId,
    parent_id: parentId,
    content: clean,
    created_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    store.comments = [...store.comments, comment];
    saveLocalSocialStore(store);
  } else {
    const { data, error } = await db
      .from("social_comments")
      .insert({
        id: comment.id,
        post_id: comment.post_id,
        author_id: comment.author_id,
        parent_id: isUuid(comment.parent_id) ? comment.parent_id : null,
        content: comment.content,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (data) Object.assign(comment, data);
  }

  if (postAuthorId !== authorId) {
    void createNotification({
      recipient_id: postAuthorId,
      actor_id: authorId,
      kind: "comment",
      post_id: postId,
      message: clean,
    });
  }
  for (const m of extractMentions(clean)) {
    const uid = usernameToId[m.toLowerCase()];
    if (uid && uid !== authorId && uid !== postAuthorId) {
      void createNotification({
        recipient_id: uid,
        actor_id: authorId,
        kind: "mention",
        post_id: postId,
        message: clean,
      });
    }
  }
  emitSocialSync(authorId, "comment");
  return comment;
}

export async function deleteSocialComment(commentId: string, actorId: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    store.comments = store.comments.filter((c) => c.id !== commentId && c.parent_id !== commentId);
    saveLocalSocialStore(store);
  } else {
    await db.from("social_comments").delete().eq("id", commentId);
  }
  emitSocialSync(actorId, "comment");
}

export async function toggleSocialFollow(
  followerId: string,
  followingId: string,
  currentlyFollowing: boolean
): Promise<void> {
  if (followerId === followingId) return;
  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    if (currentlyFollowing) {
      store.follows = store.follows.filter(
        (f) => !(f.follower_id === followerId && f.following_id === followingId)
      );
    } else if (!store.follows.some((f) => f.follower_id === followerId && f.following_id === followingId)) {
      store.follows = [
        ...store.follows,
        { follower_id: followerId, following_id: followingId, created_at: new Date().toISOString() },
      ];
    }
    saveLocalSocialStore(store);
  } else if (currentlyFollowing) {
    await db
      .from("social_follows")
      .delete()
      .eq("follower_id", followerId)
      .eq("following_id", followingId);
  } else {
    await db
      .from("social_follows")
      .insert({ follower_id: followerId, following_id: followingId });
  }

  if (!currentlyFollowing) {
    void createNotification({
      recipient_id: followingId,
      actor_id: followerId,
      kind: "follow",
      message: "started following you",
    });
  }
  emitSocialSync(followerId, "follow");
}

export async function toggleSocialSavedPost(
  userId: string,
  postId: string,
  currentlySaved: boolean
): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    if (currentlySaved) {
      store.savedPosts = store.savedPosts.filter((s) => !(s.user_id === userId && s.post_id === postId));
    } else if (!store.savedPosts.some((s) => s.user_id === userId && s.post_id === postId)) {
      store.savedPosts = [
        ...store.savedPosts,
        { user_id: userId, post_id: postId, created_at: new Date().toISOString() },
      ];
    }
    saveLocalSocialStore(store);
    return;
  }
  if (currentlySaved) {
    await db.from("social_saved_posts").delete().eq("user_id", userId).eq("post_id", postId);
  } else {
    await db.from("social_saved_posts").insert({ user_id: userId, post_id: postId });
  }
}

export async function createSocialStory(authorId: string, input: CreateStoryInput): Promise<SocialStory> {
  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 3600_000);
  const story: SocialStory = {
    id: crypto.randomUUID(),
    author_id: authorId,
    media_url: input.media_url,
    media_type: input.media_type,
    caption: input.caption.trim(),
    filter_id: input.filter_id,
    created_at: now.toISOString(),
    expires_at: expires.toISOString(),
  };

  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    store.stories = [story, ...store.stories];
    saveLocalSocialStore(store);
  } else {
    const { data, error } = await db
      .from("social_stories")
      .insert({
        id: story.id,
        author_id: story.author_id,
        media_url: story.media_url,
        media_type: story.media_type,
        caption: story.caption,
        filter_id: story.filter_id,
        expires_at: story.expires_at,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (data) Object.assign(story, data);
  }
  emitSocialSync(authorId, "story");
  return story;
}

export async function deleteSocialStory(storyId: string, actorId: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    store.stories = store.stories.filter((s) => s.id !== storyId);
    store.storyViews = store.storyViews.filter((v) => v.story_id !== storyId);
    saveLocalSocialStore(store);
  } else {
    await db.from("social_stories").delete().eq("id", storyId);
  }
  emitSocialSync(actorId, "story");
}

export async function markSocialStoryViewed(storyId: string, viewerId: string): Promise<void> {
  const now = new Date().toISOString();
  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    if (!store.storyViews.some((v) => v.story_id === storyId && v.viewer_id === viewerId)) {
      store.storyViews = [
        ...store.storyViews,
        { story_id: storyId, viewer_id: viewerId, reaction: null, viewed_at: now },
      ];
      saveLocalSocialStore(store);
    }
    return;
  }
  await db.from("social_story_views").upsert(
    { story_id: storyId, viewer_id: viewerId, viewed_at: now },
    { onConflict: "story_id,viewer_id", ignoreDuplicates: true }
  );
}

export async function reactSocialStory(
  story: SocialStory,
  viewerId: string,
  reaction: string
): Promise<void> {
  const now = new Date().toISOString();
  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    const existing = store.storyViews.find((v) => v.story_id === story.id && v.viewer_id === viewerId);
    if (existing) {
      existing.reaction = reaction;
      existing.viewed_at = now;
    } else {
      store.storyViews = [
        ...store.storyViews,
        { story_id: story.id, viewer_id: viewerId, reaction, viewed_at: now },
      ];
    }
    saveLocalSocialStore(store);
  } else {
    await db
      .from("social_story_views")
      .upsert(
        { story_id: story.id, viewer_id: viewerId, reaction, viewed_at: now },
        { onConflict: "story_id,viewer_id" }
      );
  }
  if (story.author_id !== viewerId) {
    void createNotification({
      recipient_id: story.author_id,
      actor_id: viewerId,
      kind: "story_reaction",
      story_id: story.id,
      message: reaction,
    });
  }
  emitSocialSync(viewerId, "story");
}

export async function sendStoryReplyNotification(
  story: SocialStory,
  senderId: string,
  message: string
): Promise<void> {
  if (story.author_id === senderId) return;
  await createNotification({
    recipient_id: story.author_id,
    actor_id: senderId,
    kind: "story_reply",
    story_id: story.id,
    message: message.trim(),
  });
}

export async function createSocialHighlight(
  authorId: string,
  title: string,
  coverUrl: string,
  storyIds: string[]
): Promise<SocialHighlight> {
  const hl: SocialHighlight = {
    id: crypto.randomUUID(),
    author_id: authorId,
    title: title.trim(),
    cover_url: coverUrl,
    story_ids: storyIds,
    created_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    store.highlights = [hl, ...store.highlights];
    saveLocalSocialStore(store);
  } else {
    const { data, error } = await db
      .from("social_highlights")
      .insert({
        id: hl.id,
        author_id: hl.author_id,
        title: hl.title,
        cover_url: hl.cover_url,
        story_ids: hl.story_ids.filter(isUuid),
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    if (data) Object.assign(hl, data);
  }
  emitSocialSync(authorId, "highlight");
  return hl;
}

export async function markAllSocialNotificationsRead(userId: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    store.notifications = store.notifications.map((n) =>
      n.recipient_id === userId ? { ...n, is_read: true } : n
    );
    saveLocalSocialStore(store);
    return;
  }
  await db
    .from("social_notifications")
    .update({ is_read: true })
    .eq("recipient_id", userId)
    .eq("is_read", false);
}

export async function updateSocialProfileExtras(
  userId: string,
  bio: string,
  website: string
): Promise<SocialProfileExtras> {
  const cleanWebsite = sanitizeWebsiteUrl(website);
  const now = new Date().toISOString();
  if (!isSupabaseConfigured) {
    const store = loadLocalSocialStore();
    const existing = store.profileExtras.find((e) => e.user_id === userId);
    const updated: SocialProfileExtras = {
      user_id: userId,
      bio: bio.trim(),
      website: cleanWebsite,
      is_verified: existing?.is_verified ?? false,
      updated_at: now,
    };
    store.profileExtras = [
      ...store.profileExtras.filter((e) => e.user_id !== userId),
      updated,
    ];
    saveLocalSocialStore(store);
    emitSocialSync(userId, "profile");
    return updated;
  }

  const { data, error } = await db
    .from("social_profile_extras")
    .upsert(
      { user_id: userId, bio: bio.trim(), website: cleanWebsite, updated_at: now },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  emitSocialSync(userId, "profile");
  return data as SocialProfileExtras;
}
