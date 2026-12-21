import { useRef, useState } from "react";
import {
  BadgeCheck,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Heart,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Send,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";
import { formatCompactCount, formatTimeAgo, getFilterCss } from "@/lib/social/helpers";
import type { SocialPost } from "@/lib/social/types";
import { isAllowedEmbedUrl } from "@/lib/social/curatedReelsHelpers";
import { SocialAvatar } from "./SocialAvatar";
import { RichCaption } from "./RichCaption";
import { SyrooBrandAvatar, SyrooEmbedPlayer } from "./SyrooEmbedPlayer";
import { toast } from "sonner";

interface PostCardProps {
  post: SocialPost;
  onOpenDetail: (post: SocialPost) => void;
  onOpenShare: (post: SocialPost) => void;
  onOpenProfile: (username: string) => void;
  onTagClick: (tag: string) => void;
  onOpenStoryAuthor?: (authorId: string) => void;
}

export function PostCard({
  post,
  onOpenDetail,
  onOpenShare,
  onOpenProfile,
  onTagClick,
  onOpenStoryAuthor,
}: PostCardProps) {
  const { profile } = useAuth();
  const {
    profilesById,
    profileExtrasById,
    storyGroups,
    isFollowing,
    toggleFollow,
    isLikedByMe,
    toggleLike,
    getPostLikeCount,
    getPostComments,
    savedPostIds,
    toggleSave,
    addComment,
    deletePost,
  } = useSocial();

  const [slideIdx, setSlideIdx] = useState(0);
  const [heartBurst, setHeartBurst] = useState(false);
  const [muted, setMuted] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const lastTapRef = useRef<number>(0);

  const author = profilesById[post.author_id];
  const extras = profileExtrasById[post.author_id];
  const storyGroup = storyGroups.find((g) => g.author_id === post.author_id);
  const liked = isLikedByMe(post.id);
  const likeCount = getPostLikeCount(post.id);
  const postComments = getPostComments(post.id);
  const saved = savedPostIds.has(post.id);
  const following = isFollowing(post.author_id);
  const isOwner = Boolean(profile && profile.id === post.author_id);
  const canDelete = isOwner || Boolean(profile?.is_admin);
  const currentMedia = post.media_items[slideIdx] || post.media_items[0];
  const isSyrooPost = currentMedia?.posted_as === "syroo";
  const isEmbed = Boolean(currentMedia && isAllowedEmbedUrl(currentMedia.url));
  const displayName = isSyrooPost ? "syroo" : author?.username || "member";

  const handleMediaTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      if (!liked) void toggleLike(post.id);
      setHeartBurst(true);
      window.setTimeout(() => setHeartBurst(false), 700);
    }
    lastTapRef.current = now;
  };

  const handleQuickComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    await addComment(post.id, commentText.trim());
    setCommentText("");
  };

  const handleCopyLink = () => {
    const url = `${window.location.origin}/social?post=${post.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    toast.success("Post link copied");
    setMenuOpen(false);
  };

  return (
    <article className="border-b border-white/[0.08] pb-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 py-3 px-1">
        <div className="flex items-center gap-2.5 min-w-0">
          {isSyrooPost ? (
            <div className="shrink-0">
              <SyrooBrandAvatar size="sm" />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (storyGroup && onOpenStoryAuthor) onOpenStoryAuthor(post.author_id);
                else if (author) onOpenProfile(author.username);
              }}
              aria-label={`View ${author?.username || "user"}`}
              className="shrink-0"
            >
              <SocialAvatar
                profile={author}
                size="sm"
                storyState={storyGroup ? (storyGroup.hasUnseen ? "unseen" : "seen") : "none"}
              />
            </button>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm leading-tight">
              {isSyrooPost ? (
                <>
                  <span className="font-semibold text-white truncate">syroo</span>
                  <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => author && onOpenProfile(author.username)}
                    className="font-semibold text-white hover:text-white/80 truncate"
                  >
                    {displayName}
                  </button>
                  {extras?.is_verified && <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                </>
              )}
              <span className="text-white/35 text-xs" aria-hidden="true">·</span>
              <span className="text-white/45 text-xs shrink-0">{formatTimeAgo(post.created_at)}</span>
              {!isSyrooPost && !isOwner && !following && (
                <>
                  <span className="text-white/35 text-xs" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => void toggleFollow(post.author_id)}
                    className="text-xs font-semibold text-sky-400 hover:text-sky-300 shrink-0"
                  >
                    Follow
                  </button>
                </>
              )}
            </div>
            {post.location && (
              <div className="text-[11px] text-white/50 truncate mt-0.5">{post.location}</div>
            )}
          </div>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Post options"
            className="h-9 w-9 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-10 w-40 bg-[#121218] border border-white/10 rounded-xl shadow-xl py-1 z-20">
              <button
                type="button"
                onClick={handleCopyLink}
                className="w-full px-3.5 py-2 text-left text-xs text-white/85 hover:bg-white/10 flex items-center gap-2"
              >
                <Link2 className="w-3.5 h-3.5" />
                Copy link
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void deletePost(post.id);
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs text-red-400 hover:bg-white/10 flex items-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete post
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Media Surface */}
      {currentMedia ? (
        isEmbed ? (
          <div className="relative w-full overflow-hidden rounded-lg bg-black border border-white/[0.06] aspect-[4/5] max-h-[600px]">
            <SyrooEmbedPlayer url={currentMedia.url} title={post.caption || `Reel by ${displayName}`} />
          </div>
        ) : (
        <div
          onClick={handleMediaTap}
          className={`relative w-full overflow-hidden rounded-lg bg-zinc-950 border border-white/[0.06] select-none ${
            post.post_type === "reel" ? "aspect-[4/5] max-h-[600px]" : "aspect-square"
          }`}
        >
          {currentMedia.type === "video" ? (
            <>
              <video
                src={currentMedia.url}
                autoPlay
                loop
                muted={muted}
                playsInline
                style={{ filter: getFilterCss(post.filter_id) }}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMuted((m) => !m);
                }}
                aria-label={muted ? "Unmute video" : "Mute video"}
                className="absolute bottom-3 right-3 h-8 w-8 rounded-full bg-black/65 text-white flex items-center justify-center backdrop-blur-sm"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </>
          ) : (
            <img
              src={currentMedia.url}
              alt={currentMedia.alt || post.caption || "Social post"}
              referrerPolicy="no-referrer"
              style={{ filter: getFilterCss(post.filter_id) }}
              className="w-full h-full object-cover"
            />
          )}

        {/* Double-tap heart burst */}
        {heartBurst && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Heart className="w-24 h-24 text-white fill-white drop-shadow-2xl animate-ping" />
          </div>
        )}

        {/* Carousel controls */}
        {post.media_items.length > 1 && (
          <>
            {slideIdx > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIdx((i) => i - 1);
                }}
                aria-label="Previous photo"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            {slideIdx < post.media_items.length - 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIdx((i) => i + 1);
                }}
                aria-label="Next photo"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-sm"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
              {post.media_items.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSlideIdx(idx);
                  }}
                  aria-label={`View slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === slideIdx ? "w-4 bg-white" : "w-1.5 bg-white/45"
                  }`}
                />
              ))}
            </div>
          </>
        )}
        </div>
        )
      ) : (
        <div
          onClick={handleMediaTap}
          className="relative w-full rounded-xl bg-gradient-to-br from-zinc-900/90 to-[#0a0a0e] border border-white/[0.08] px-5 py-7 select-none"
        >
          <p className="text-[15px] leading-relaxed text-white/90 whitespace-pre-wrap">
            <RichCaption
              text={post.caption}
              onTagClick={onTagClick}
              onMentionClick={onOpenProfile}
            />
          </p>
        </div>
      )}

      {/* Action Bar */}
      <div className="flex items-center justify-between pt-2.5 px-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void toggleLike(post.id)}
            aria-label={liked ? `Unlike ${displayName}` : `Like ${displayName}`}
            className="h-10 w-10 -ml-2 rounded-full flex items-center justify-center hover:bg-white/[0.06] transition-transform active:scale-90"
          >
            <Heart
              className={`w-[23px] h-[23px] transition-colors ${
                liked ? "text-rose-500 fill-rose-500" : "text-white"
              }`}
            />
          </button>
          <button
            type="button"
            onClick={() => onOpenDetail(post)}
            aria-label="View comments"
            className="h-10 w-10 rounded-full flex items-center justify-center text-white hover:bg-white/[0.06] transition-colors"
          >
            <MessageCircle className="w-[22px] h-[22px]" />
          </button>
          <button
            type="button"
            onClick={() => onOpenShare(post)}
            aria-label="Share post to chat"
            className="h-10 w-10 rounded-full flex items-center justify-center text-white hover:bg-white/[0.06] transition-colors"
          >
            <Send className="w-[21px] h-[21px]" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => void toggleSave(post.id)}
          aria-label={saved ? "Remove bookmark" : "Save post"}
          className="h-10 w-10 -mr-2 rounded-full flex items-center justify-center hover:bg-white/[0.06] transition-colors"
        >
          <Bookmark
            className={`w-[22px] h-[22px] transition-colors ${
              saved ? "text-white fill-white" : "text-white"
            }`}
          />
        </button>
      </div>

      {/* Likes & Caption */}
      <div className="px-1 flex flex-col gap-1.5 text-sm">
        <span className="font-semibold text-white tabular-nums">
          {formatCompactCount(likeCount)} {likeCount === 1 ? "like" : "likes"}
        </span>

        {currentMedia && post.caption && (
          <p className="text-white/85 leading-relaxed">
            {isSyrooPost ? (
              <span className="font-semibold text-white mr-1.5">syroo</span>
            ) : (
              <button
                type="button"
                onClick={() => author && onOpenProfile(author.username)}
                className="font-semibold text-white mr-1.5 hover:text-white/80"
              >
                {displayName}
              </button>
            )}
            <RichCaption
              text={post.caption}
              onTagClick={onTagClick}
              onMentionClick={onOpenProfile}
            />
          </p>
        )}

        {postComments.length > 0 && (
          <button
            type="button"
            onClick={() => onOpenDetail(post)}
            className="text-xs text-white/45 hover:text-white/75 text-left w-fit mt-0.5"
          >
            View all {postComments.length} {postComments.length === 1 ? "comment" : "comments"}
          </button>
        )}

        {/* Quick inline comment */}
        <form onSubmit={handleQuickComment} className="flex items-center gap-2 mt-1">
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add a comment..."
            aria-label={`Add a comment on ${displayName}`}
            className="flex-1 bg-transparent text-xs text-white placeholder:text-white/35 focus:outline-none py-1"
          />
          {commentText.trim() && (
            <button
              type="submit"
              className="text-xs font-semibold text-sky-400 hover:text-sky-300 shrink-0"
            >
              Post
            </button>
          )}
        </form>
      </div>
    </article>
  );
}
