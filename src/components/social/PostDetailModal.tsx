import { useMemo, useState } from "react";
import {
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  Heart,
  MessageCircle,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";
import { formatCompactCount, formatTimeAgo, getFilterCss } from "@/lib/social/helpers";
import type { SocialComment, SocialPost } from "@/lib/social/types";
import { isAllowedEmbedUrl } from "@/lib/social/curatedReelsHelpers";
import { SocialAvatar } from "./SocialAvatar";
import { RichCaption } from "./RichCaption";
import { SyrooBrandAvatar, SyrooEmbedPlayer } from "./SyrooEmbedPlayer";

interface PostDetailModalProps {
  post: SocialPost;
  onClose: () => void;
  onOpenShare: (post: SocialPost) => void;
  onOpenProfile: (username: string) => void;
  onTagClick: (tag: string) => void;
}

export function PostDetailModal({
  post,
  onClose,
  onOpenShare,
  onOpenProfile,
  onTagClick,
}: PostDetailModalProps) {
  const { profile } = useAuth();
  const {
    profilesById,
    profileExtrasById,
    isLikedByMe,
    toggleLike,
    getPostLikeCount,
    getPostComments,
    savedPostIds,
    toggleSave,
    addComment,
    deleteComment,
    deletePost,
    isFollowing,
    toggleFollow,
  } = useSocial();

  const [slideIdx, setSlideIdx] = useState(0);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<SocialComment | null>(null);

  const author = profilesById[post.author_id];
  const extras = profileExtrasById[post.author_id];
  const liked = isLikedByMe(post.id);
  const likeCount = getPostLikeCount(post.id);
  const saved = savedPostIds.has(post.id);
  const isOwner = Boolean(profile && profile.id === post.author_id);
  const canDelete = isOwner || Boolean(profile?.is_admin);
  const following = isFollowing(post.author_id);
  const comments = getPostComments(post.id);
  const currentMedia = post.media_items[slideIdx] || post.media_items[0];
  const isSyrooPost = currentMedia?.posted_as === "syroo";
  const isEmbed = Boolean(currentMedia && isAllowedEmbedUrl(currentMedia.url));
  const displayName = isSyrooPost ? "syroo" : author?.username || "member";

  const { topLevel, repliesByParent } = useMemo(() => {
    const top: SocialComment[] = [];
    const map: Record<string, SocialComment[]> = {};
    for (const c of comments) {
      if (c.parent_id) {
        map[c.parent_id] = [...(map[c.parent_id] || []), c];
      } else {
        top.push(c);
      }
    }
    return { topLevel: top, repliesByParent: map };
  }, [comments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    await addComment(post.id, text.trim(), replyTo?.id ?? null);
    setText("");
    setReplyTo(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Post details"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-0 md:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full md:h-[min(680px,88vh)] md:max-w-5xl bg-[#0a0a0e] md:rounded-2xl border-0 md:border md:border-white/10 overflow-hidden grid grid-cols-1 md:grid-cols-[1.25fr_1fr]"
      >
        {/* Left Media */}
        <div className="relative bg-black flex items-center justify-center min-h-[260px] max-h-[45vh] md:max-h-none border-b md:border-b-0 md:border-r border-white/10">
          {isEmbed && currentMedia ? (
            <div className="w-full h-full">
              <SyrooEmbedPlayer url={currentMedia.url} title={post.caption || `Reel by ${displayName}`} />
            </div>
          ) : currentMedia?.type === "video" ? (
            <video
              src={currentMedia.url}
              controls
              autoPlay
              playsInline
              style={{ filter: getFilterCss(post.filter_id) }}
              className="w-full h-full object-contain"
            />
          ) : currentMedia ? (
            <img
              src={currentMedia.url}
              alt={currentMedia.alt || post.caption || "Post"}
              style={{ filter: getFilterCss(post.filter_id) }}
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-10 bg-gradient-to-br from-zinc-900 to-black text-center">
              <p className="text-lg sm:text-xl font-medium text-white/90 leading-relaxed max-w-md whitespace-pre-wrap">
                {post.caption}
              </p>
            </div>
          )}

          {post.media_items.length > 1 && (
            <>
              {slideIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => i - 1)}
                  aria-label="Previous slide"
                  className="absolute left-3 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/70 text-white flex items-center justify-center"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
              {slideIdx < post.media_items.length - 1 && (
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => i + 1)}
                  aria-label="Next slide"
                  className="absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/70 text-white flex items-center justify-center"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close post details"
            className="md:hidden absolute top-3 right-3 h-9 w-9 rounded-full bg-black/70 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Right Info & Comments */}
        <div className="flex flex-col min-h-0 h-full overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {isSyrooPost ? (
                <SyrooBrandAvatar size="sm" />
              ) : (
                <SocialAvatar profile={author} size="sm" />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm">
                  {isSyrooPost ? (
                    <>
                      <span className="font-semibold text-white truncate">syroo</span>
                      <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (author) {
                            onOpenProfile(author.username);
                            onClose();
                          }
                        }}
                        className="font-semibold text-white hover:underline truncate"
                      >
                        {displayName}
                      </button>
                      {extras?.is_verified && <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                      {!isOwner && !following && (
                        <button
                          type="button"
                          onClick={() => void toggleFollow(post.author_id)}
                          className="text-xs font-semibold text-sky-400 hover:text-sky-300 ml-1"
                        >
                          Follow
                        </button>
                      )}
                    </>
                  )}
                </div>
                {post.location && (
                  <div className="text-[11px] text-white/45 truncate">{post.location}</div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {canDelete && (
                <button
                  type="button"
                  onClick={async () => {
                    await deletePost(post.id);
                    onClose();
                  }}
                  aria-label="Delete post"
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-white/55 hover:text-red-400 hover:bg-white/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="hidden md:flex h-8 w-8 rounded-lg items-center justify-center text-white/60 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Scrollable Comments Thread */}
          <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">
            {post.caption && (
              <div className="flex items-start gap-2.5">
                {isSyrooPost ? (
                  <SyrooBrandAvatar size="xs" />
                ) : (
                  <SocialAvatar profile={author} size="xs" />
                )}
                <div className="text-sm text-white/85 leading-relaxed min-w-0">
                  {isSyrooPost ? (
                    <span className="font-semibold text-white mr-1.5">syroo</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (author) {
                          onOpenProfile(author.username);
                          onClose();
                        }
                      }}
                      className="font-semibold text-white mr-1.5"
                    >
                      {displayName}
                    </button>
                  )}
                  <RichCaption
                    text={post.caption}
                    onTagClick={(tag) => {
                      onTagClick(tag);
                      onClose();
                    }}
                    onMentionClick={(u) => {
                      onOpenProfile(u);
                      onClose();
                    }}
                  />
                  <div className="text-[11px] text-white/40 mt-1">
                    {formatTimeAgo(post.created_at)}
                  </div>
                </div>
              </div>
            )}

            {topLevel.length === 0 ? (
              <p className="text-xs text-white/40 py-6 text-center">
                No comments yet. Start the conversation.
              </p>
            ) : (
              topLevel.map((comment) => {
                const ca = profilesById[comment.author_id];
                const replies = repliesByParent[comment.id] || [];
                const canDeleteComment =
                  profile && (profile.id === comment.author_id || profile.is_admin || isOwner);
                return (
                  <div key={comment.id} className="flex flex-col gap-2.5">
                    <div className="flex items-start gap-2.5 group">
                      <SocialAvatar profile={ca} size="xs" />
                      <div className="flex-1 min-w-0 text-sm">
                        <p className="text-white/85 leading-snug">
                          <button
                            type="button"
                            onClick={() => {
                              if (ca) {
                                onOpenProfile(ca.username);
                                onClose();
                              }
                            }}
                            className="font-semibold text-white mr-1.5"
                          >
                            {ca?.username || "member"}
                          </button>
                          <RichCaption
                            text={comment.content}
                            onTagClick={(tag) => {
                              onTagClick(tag);
                              onClose();
                            }}
                            onMentionClick={(u) => {
                              onOpenProfile(u);
                              onClose();
                            }}
                          />
                        </p>
                        <div className="flex items-center gap-3 mt-1 text-[11px] text-white/40">
                          <span>{formatTimeAgo(comment.created_at)}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(comment);
                              setText(ca ? `@${ca.username} ` : "");
                            }}
                            className="hover:text-white/80 font-medium"
                          >
                            Reply
                          </button>
                          {canDeleteComment && (
                            <button
                              type="button"
                              onClick={() => void deleteComment(comment.id)}
                              className="opacity-0 group-hover:opacity-100 hover:text-red-400 transition-opacity"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {replies.length > 0 && (
                      <div className="pl-9 flex flex-col gap-2.5">
                        {replies.map((reply) => {
                          const ra = profilesById[reply.author_id];
                          return (
                            <div key={reply.id} className="flex items-start gap-2">
                              <CornerDownRight className="w-3.5 h-3.5 text-white/25 mt-1 shrink-0" />
                              <SocialAvatar profile={ra} size="xs" />
                              <div className="flex-1 min-w-0 text-xs">
                                <p className="text-white/85 leading-snug">
                                  <span className="font-semibold text-white mr-1.5">
                                    {ra?.username || "member"}
                                  </span>
                                  <RichCaption
                                    text={reply.content}
                                    onTagClick={(tag) => {
                                      onTagClick(tag);
                                      onClose();
                                    }}
                                    onMentionClick={(u) => {
                                      onOpenProfile(u);
                                      onClose();
                                    }}
                                  />
                                </p>
                                <span className="text-[10px] text-white/35 mt-0.5 block">
                                  {formatTimeAgo(reply.created_at)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Actions + Input */}
          <div className="border-t border-white/10 px-4 pt-2.5 pb-3 shrink-0 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1 -ml-2">
                <button
                  type="button"
                  onClick={() => void toggleLike(post.id)}
                  aria-label={liked ? "Unlike post" : "Like post"}
                  className="h-9 w-9 rounded-full flex items-center justify-center hover:bg-white/[0.06]"
                >
                  <Heart
                    className={`w-5 h-5 ${liked ? "text-rose-500 fill-rose-500" : "text-white"}`}
                  />
                </button>
                <button
                  type="button"
                  aria-label="Comment count"
                  className="h-9 w-9 rounded-full flex items-center justify-center text-white"
                >
                  <MessageCircle className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenShare(post)}
                  aria-label="Share post"
                  className="h-9 w-9 rounded-full flex items-center justify-center text-white hover:bg-white/[0.06]"
                >
                  <Send className="w-5 h-5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => void toggleSave(post.id)}
                aria-label={saved ? "Unsave post" : "Save post"}
                className="h-9 w-9 -mr-2 rounded-full flex items-center justify-center hover:bg-white/[0.06]"
              >
                <Bookmark className={`w-5 h-5 ${saved ? "text-white fill-white" : "text-white"}`} />
              </button>
            </div>

            <div className="text-xs font-semibold text-white tabular-nums">
              {formatCompactCount(likeCount)} {likeCount === 1 ? "like" : "likes"}
            </div>

            {replyTo && (
              <div className="flex items-center justify-between text-[11px] text-white/55 bg-white/[0.04] px-2.5 py-1 rounded-lg">
                <span>
                  Replying to @{profilesById[replyTo.author_id]?.username || "member"}
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="text-white/70 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Add a comment..."
                className="flex-1 h-9 px-3 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/35"
              />
              <button
                type="submit"
                disabled={!text.trim()}
                className="h-9 px-3.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 disabled:opacity-35 transition-colors shrink-0"
              >
                Post
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
