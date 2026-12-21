export type SocialFilterId = "normal" | "clarendon" | "bw" | "warm" | "cool" | "fade";

export type SocialPostType = "post" | "reel";

export type SocialTab = "feed" | "explore" | "reels" | "activity" | "profile";

export interface SocialMediaItem {
  url: string;
  type: "image" | "video";
  alt?: string;
  posted_as?: "syroo" | "user";
}

export interface SocialPost {
  id: string;
  author_id: string;
  post_type: SocialPostType;
  caption: string;
  location: string;
  media_items: SocialMediaItem[];
  filter_id: SocialFilterId;
  hashtags: string[];
  mentions: string[];
  tagged_user_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface SocialLike {
  post_id: string;
  user_id: string;
  created_at: string;
}

export interface SocialComment {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  content: string;
  created_at: string;
}

export interface SocialFollow {
  follower_id: string;
  following_id: string;
  created_at: string;
}

export interface SocialSavedPost {
  user_id: string;
  post_id: string;
  created_at: string;
}

export interface SocialStory {
  id: string;
  author_id: string;
  media_url: string;
  media_type: "image" | "video";
  caption: string;
  filter_id: SocialFilterId;
  created_at: string;
  expires_at: string;
}

export interface SocialStoryView {
  story_id: string;
  viewer_id: string;
  reaction: string | null;
  viewed_at: string;
}

export interface SocialHighlight {
  id: string;
  author_id: string;
  title: string;
  cover_url: string;
  story_ids: string[];
  created_at: string;
}

export type SocialNotificationKind =
  | "like"
  | "comment"
  | "follow"
  | "mention"
  | "story_reply"
  | "story_reaction";

export interface SocialNotification {
  id: string;
  recipient_id: string;
  actor_id: string;
  kind: SocialNotificationKind;
  post_id: string | null;
  story_id: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface SocialProfileExtras {
  user_id: string;
  bio: string;
  website: string;
  is_verified: boolean;
  updated_at: string;
}

export interface SocialStoreState {
  posts: SocialPost[];
  likes: SocialLike[];
  comments: SocialComment[];
  follows: SocialFollow[];
  savedPosts: SocialSavedPost[];
  stories: SocialStory[];
  storyViews: SocialStoryView[];
  highlights: SocialHighlight[];
  notifications: SocialNotification[];
  profileExtras: SocialProfileExtras[];
}

export interface CreatePostInput {
  post_type: SocialPostType;
  caption: string;
  location: string;
  media_items: SocialMediaItem[];
  filter_id: SocialFilterId;
  tagged_user_ids?: string[];
}

export interface CreateStoryInput {
  media_url: string;
  media_type: "image" | "video";
  caption: string;
  filter_id: SocialFilterId;
}

export interface SocialStoryGroup {
  author_id: string;
  stories: SocialStory[];
  hasUnseen: boolean;
  latestAt: string;
}

export interface SocialRealtimeEvent {
  kind: "sync";
  fromUserId: string;
  entity: "post" | "like" | "comment" | "follow" | "story" | "highlight" | "notification" | "profile";
  ts: number;
}
