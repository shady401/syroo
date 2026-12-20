import { useState } from "react";
import {
  BadgeCheck,
  Bookmark,
  Clapperboard,
  Heart,
  MessageCircle,
  Plus,
  Send,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";
import { formatCompactCount, getFilterCss } from "@/lib/social/helpers";
import type { SocialPost } from "@/lib/social/types";
import { SocialAvatar } from "./SocialAvatar";
import { RichCaption } from "./RichCaption";

interface ReelsViewProps {
  onOpenDetail: (post: SocialPost) => void;
  onOpenShare: (post: SocialPost) => void;
  onOpenProfile: (username: string) => void;
  onTagClick: (tag: string) => void;
}

export function ReelsView({
  onOpenDetail,
  onOpenShare,
  onOpenProfile,
  onTagClick,
}: ReelsViewProps) {
  const { profile } = useAuth();
  const {
    posts,
    profilesById,
    profileExtrasById,
    isLikedByMe,
    toggleLike,
    getPostLikeCount,
    getPostComments,
    savedPostIds,
    toggleSave,
    isFollowing,
    toggleFollow,
    openComposer,
  } = useSocial();

  const [muted, setMuted] = useState(true);
  const reels = posts.filter((p) => p.post_type === "reel");

  if (reels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 px-6 text-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-white/70">
          <Clapperboard className="w-7 h-7" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-white">No reels yet</h2>
          <p className="text-xs text-white/50 mt-1">
            Publish your first vertical reel to show up here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openComposer("reel")}
          className="h-10 px-5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Create Reel
        </button>
      </div>
    );
  }

  return (
    <div className="h-[calc(100dvh-7rem)] md:h-[calc(100dvh-2rem)] overflow-y-auto snap-y snap-mandatory flex flex-col items-center gap-5 py-2 md:py-4 scrollbar-none">
      {reels.map((reel) => {
        const author = profilesById[reel.author_id];
        const extras = profileExtrasById[reel.author_id];
        const media = reel.media_items[0];
        const liked = isLikedByMe(reel.id);
        const likeCount = getPostLikeCount(reel.id);
        const commentCount = getPostComments(reel.id).length;
        const saved = savedPostIds.has(reel.id);
        const isOwner = Boolean(profile && profile.id === reel.author_id);
        const following = isFollowing(reel.author_id);

        return (
          <section
            key={reel.id}
            aria-label={`Reel by ${author?.username || "member"}`}
            className="snap-center relative w-full max-w-[400px] shrink-0 h-[calc(100dvh-8.5rem)] md:h-[min(720px,calc(100dvh-4rem))] rounded-none md:rounded-2xl overflow-hidden bg-zinc-950 border-0 md:border md:border-white/10"
          >
            {media?.type === "video" ? (
              <video
                src={media.url}
                autoPlay
                loop
                muted={muted}
                playsInline
                style={{ filter: getFilterCss(reel.filter_id) }}
                className="w-full h-full object-cover"
              />
            ) : (
              <img
                src={media?.url}
                alt={media?.alt || reel.caption || "Reel"}
                style={{ filter: getFilterCss(reel.filter_id) }}
                className="w-full h-full object-cover"
              />
            )}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

            {/* Top mute button */}
            {media?.type === "video" && (
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? "Unmute reel" : "Mute reel"}
                className="absolute top-3 right-3 h-9 w-9 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}

            {/* Right Action Rail */}
            <div className="absolute right-3 bottom-6 flex flex-col items-center gap-4 z-10">
              <button
                type="button"
                onClick={() => void toggleLike(reel.id)}
                aria-label={liked ? "Unlike reel" : "Like reel"}
                className="flex flex-col items-center gap-1 text-white"
              >
                <div className="h-11 w-11 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center">
                  <Heart className={`w-6 h-6 ${liked ? "text-rose-500 fill-rose-500" : "text-white"}`} />
                </div>
                <span className="text-[11px] font-medium tabular-nums">
                  {formatCompactCount(likeCount)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenDetail(reel)}
                aria-label="Open reel comments"
                className="flex flex-col items-center gap-1 text-white"
              >
                <div className="h-11 w-11 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center">
                  <MessageCircle className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-medium tabular-nums">
                  {formatCompactCount(commentCount)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenShare(reel)}
                aria-label="Share reel"
                className="h-11 w-11 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-white"
              >
                <Send className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => void toggleSave(reel.id)}
                aria-label={saved ? "Unsave reel" : "Save reel"}
                className="h-11 w-11 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-white"
              >
                <Bookmark className={`w-5 h-5 ${saved ? "fill-white" : ""}`} />
              </button>
            </div>

            {/* Bottom Creator & Caption */}
            <div className="absolute left-4 right-16 bottom-6 z-10 flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => author && onOpenProfile(author.username)}
                  className="flex items-center gap-2 min-w-0"
                >
                  <SocialAvatar profile={author} size="sm" />
                  <span className="text-sm font-semibold text-white truncate">
                    {author?.username || "member"}
                  </span>
                  {extras?.is_verified && <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                </button>
                {!isOwner && (
                  <button
                    type="button"
                    onClick={() => void toggleFollow(reel.author_id)}
                    className={`h-7 px-3 rounded-lg text-[11px] font-semibold border transition-colors shrink-0 ${
                      following
                        ? "border-white/30 bg-black/40 text-white/90"
                        : "border-white bg-white text-black"
                    }`}
                  >
                    {following ? "Following" : "Follow"}
                  </button>
                )}
              </div>

              {reel.caption && (
                <p className="text-xs text-white/90 leading-relaxed line-clamp-3">
                  <RichCaption
                    text={reel.caption}
                    onTagClick={onTagClick}
                    onMentionClick={onOpenProfile}
                  />
                </p>
              )}

              {reel.location && (
                <div className="text-[11px] text-white/60">{reel.location}</div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
