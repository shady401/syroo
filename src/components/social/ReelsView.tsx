import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BadgeCheck,
  Bookmark,
  Clapperboard,
  Heart,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Send,
  Settings2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";
import { formatCompactCount, getFilterCss } from "@/lib/social/helpers";
import { isStaffProfile } from "@/lib/chatLogic";
import {
  fetchInstagramReels,
  type InstagramReelItem,
  type NormalizedInstagramFeed,
} from "@/lib/social/instagramFeed";
import { isAllowedEmbedUrl } from "@/lib/social/curatedReelsHelpers";
import type { SocialPost } from "@/lib/social/types";
import { toast } from "@/hooks/use-toast";
import { SocialAvatar } from "./SocialAvatar";
import { RichCaption } from "./RichCaption";
import { SyrooBrandAvatar, SyrooEmbedPlayer } from "./SyrooEmbedPlayer";

interface ReelsViewProps {
  onOpenDetail: (post: SocialPost) => void;
  onOpenShare: (post: SocialPost) => void;
  onOpenProfile: (username: string) => void;
  onTagClick: (tag: string) => void;
}

function FallbackFeedReelCard({
  item,
  muted,
  onToggleMute,
}: {
  item: InstagramReelItem;
  muted: boolean;
  onToggleMute: () => void;
}) {
  const [paused, setPaused] = useState(false);

  const handleTogglePlay = (e: React.MouseEvent<HTMLVideoElement>) => {
    const video = e.currentTarget;
    if (video.paused) {
      void video.play().catch(() => {});
      setPaused(false);
    } else {
      video.pause();
      setPaused(true);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(item.permalink);
      toast({ title: "Reel link copied" });
    } catch {
      toast({ title: "Could not copy link", variant: "destructive" });
    }
  };

  return (
    <section
      aria-label="Syroo reel"
      className="snap-center relative w-full max-w-[400px] shrink-0 h-[calc(100dvh-8.5rem)] md:h-[min(720px,calc(100dvh-4rem))] rounded-none md:rounded-2xl overflow-hidden bg-zinc-950 border-0 md:border md:border-white/10"
    >
      {item.mediaType === "VIDEO" ? (
        <video
          src={item.mediaUrl}
          poster={item.thumbnailUrl || undefined}
          autoPlay
          loop
          muted={muted}
          playsInline
          onClick={handleTogglePlay}
          className="w-full h-full object-cover cursor-pointer"
        />
      ) : (
        <img
          src={item.mediaUrl}
          alt={item.caption || "Syroo reel"}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      )}

      {paused && item.mediaType === "VIDEO" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
          <div className="h-14 w-14 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white">
            <Play className="w-6 h-6 ml-0.5" />
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

      {item.mediaType === "VIDEO" && (
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? "Unmute reel" : "Mute reel"}
          className="absolute top-3 left-3 h-9 w-9 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/75 transition-colors z-10"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      )}

      <div className="absolute right-3 bottom-6 flex flex-col items-center gap-3.5 z-10">
        {item.mediaType === "VIDEO" && (
          <button
            type="button"
            onClick={(e) => {
              const section = e.currentTarget.closest("section");
              const video = section?.querySelector("video");
              if (!video) return;
              if (video.paused) {
                void video.play().catch(() => {});
                setPaused(false);
              } else {
                video.pause();
                setPaused(true);
              }
            }}
            aria-label={paused ? "Play reel" : "Pause reel"}
            className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white"
          >
            {paused ? <Play className="w-5 h-5 ml-0.5" /> : <Pause className="w-5 h-5" />}
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleCopyLink()}
          aria-label="Share reel link"
          className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white"
        >
          <Send className="w-5 h-5" />
        </button>
      </div>

      <div className="absolute left-4 right-16 bottom-6 z-10 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <SyrooBrandAvatar size="sm" />
          <span className="text-sm font-semibold text-white">syroo</span>
          <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        </div>

        {item.caption && (
          <p className="text-xs text-white/90 leading-relaxed line-clamp-3 whitespace-pre-line">
            {item.caption}
          </p>
        )}
      </div>
    </section>
  );
}

export function ReelsView({
  onOpenDetail,
  onOpenShare,
  onOpenProfile,
  onTagClick,
}: ReelsViewProps) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const isStaff = isStaffProfile(profile);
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
  const [igFeed, setIgFeed] = useState<NormalizedInstagramFeed | null>(null);
  const [loadingFeeds, setLoadingFeeds] = useState(true);

  const nativeReels = posts.filter((p) => p.post_type === "reel");

  useEffect(() => {
    let active = true;
    if (nativeReels.length > 0) {
      setLoadingFeeds(false);
      return;
    }
    const load = async () => {
      try {
        const beholdRes = await fetchInstagramReels();
        if (!active) return;
        setIgFeed(beholdRes);
      } finally {
        if (active) setLoadingFeeds(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [nativeReels.length]);

  const fallbackReels =
    nativeReels.length === 0 && igFeed?.configured ? igFeed.reels : [];

  if (loadingFeeds && nativeReels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 px-6 text-center gap-3">
        <Loader2 className="w-6 h-6 text-white/50 animate-spin" />
        <p className="text-xs text-white/45">Loading Reels...</p>
      </div>
    );
  }

  if (nativeReels.length === 0 && fallbackReels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 px-6 text-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-white/70">
          <Clapperboard className="w-7 h-7" />
        </div>
        <div className="max-w-xs">
          <h2 className="text-lg font-semibold text-white">No reels yet</h2>
          <p className="text-xs text-white/50 mt-1">
            {isStaff
              ? "Add reel links in Mod → Reels Feed, or create a reel directly on Syroo."
              : "Publish your first vertical reel to show up here."}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {isStaff && (
            <button
              type="button"
              onClick={() => navigate("/admin?section=instagram")}
              className="h-10 px-5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 flex items-center gap-1.5"
            >
              <Settings2 className="w-4 h-4" />
              <span>Manage Reels Feed</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openComposer("reel")}
            className={`h-10 px-5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              isStaff
                ? "bg-white/[0.08] border border-white/15 text-white hover:bg-white/[0.14]"
                : "bg-white text-black hover:bg-zinc-200"
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Create Reel</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100dvh-7rem)] md:h-[calc(100dvh-2rem)]">
      {isStaff && (
        <button
          type="button"
          onClick={() => navigate("/admin?section=instagram")}
          className="absolute top-3 right-3 md:right-5 z-20 h-9 px-3 rounded-lg bg-[#0a0a0a]/90 backdrop-blur-md border border-white/15 text-xs font-medium text-white hover:bg-white hover:text-black inline-flex items-center gap-1.5 transition-colors shadow-lg"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>Manage Reels</span>
        </button>
      )}

      <div className="h-full overflow-y-auto snap-y snap-mandatory flex flex-col items-center gap-5 py-2 md:py-4 scrollbar-none">
        {nativeReels.map((reel) => {
          const author = profilesById[reel.author_id];
          const extras = profileExtrasById[reel.author_id];
          const media = reel.media_items[0];
          const isSyroo = media?.posted_as === "syroo";
          const isEmbed = Boolean(media && isAllowedEmbedUrl(media.url));
          const displayName = isSyroo ? "syroo" : author?.username || "member";
          const liked = isLikedByMe(reel.id);
          const likeCount = getPostLikeCount(reel.id);
          const commentCount = getPostComments(reel.id).length;
          const saved = savedPostIds.has(reel.id);
          const isOwner = Boolean(profile && profile.id === reel.author_id);
          const following = isFollowing(reel.author_id);

          if (isEmbed && media) {
            return (
              <section
                key={reel.id}
                aria-label={`Reel by ${displayName}`}
                className="snap-center relative w-full max-w-[400px] shrink-0 h-[calc(100dvh-8.5rem)] md:h-[min(740px,calc(100dvh-4rem))] rounded-none md:rounded-2xl overflow-hidden bg-zinc-950 border-0 md:border md:border-white/10 flex flex-col"
              >
                {/* Embedded Video Surface (no overlays blocking native controls) */}
                <div className="flex-1 min-h-0 bg-black">
                  <SyrooEmbedPlayer url={media.url} title={reel.caption || `Reel by ${displayName}`} />
                </div>

                {/* Native Syroo Engagement & Attribution Bar */}
                <div className="shrink-0 bg-[#0a0a0a] border-t border-white/[0.08] px-3.5 py-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {isSyroo ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <SyrooBrandAvatar size="sm" />
                          <span className="text-xs sm:text-sm font-semibold text-white truncate">
                            syroo
                          </span>
                          <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => author && onOpenProfile(author.username)}
                            className="flex items-center gap-2 min-w-0"
                          >
                            <SocialAvatar profile={author} size="sm" />
                            <span className="text-xs sm:text-sm font-semibold text-white truncate">
                              {displayName}
                            </span>
                            {extras?.is_verified && (
                              <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            )}
                          </button>
                          {!isOwner && (
                            <button
                              type="button"
                              onClick={() => void toggleFollow(reel.author_id)}
                              className={`h-6 px-2.5 rounded-md text-[11px] font-semibold border transition-colors shrink-0 ${
                                following
                                  ? "border-white/25 bg-white/[0.06] text-white/85"
                                  : "border-white bg-white text-black"
                              }`}
                            >
                              {following ? "Following" : "Follow"}
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void toggleLike(reel.id)}
                        aria-label={liked ? `Unlike reel by ${displayName}` : `Like reel by ${displayName}`}
                        className="h-8 px-2 rounded-lg hover:bg-white/[0.08] inline-flex items-center gap-1 text-white transition-colors"
                      >
                        <Heart className={`w-4 h-4 ${liked ? "text-rose-500 fill-rose-500" : "text-white"}`} />
                        <span className="text-xs font-medium tabular-nums">
                          {formatCompactCount(likeCount)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenDetail(reel)}
                        aria-label={`Comments for reel by ${displayName}`}
                        className="h-8 px-2 rounded-lg hover:bg-white/[0.08] inline-flex items-center gap-1 text-white transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span className="text-xs font-medium tabular-nums">
                          {formatCompactCount(commentCount)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenShare(reel)}
                        aria-label={`Share reel by ${displayName}`}
                        className="h-8 w-8 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-white transition-colors"
                      >
                        <Send className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void toggleSave(reel.id)}
                        aria-label={saved ? `Unsave reel by ${displayName}` : `Save reel by ${displayName}`}
                        className="h-8 w-8 rounded-lg hover:bg-white/[0.08] flex items-center justify-center text-white transition-colors"
                      >
                        <Bookmark className={`w-4 h-4 ${saved ? "fill-white" : ""}`} />
                      </button>
                    </div>
                  </div>

                  {reel.caption && (
                    <p className="text-xs text-white/85 leading-relaxed line-clamp-2">
                      <RichCaption
                        text={reel.caption}
                        onTagClick={onTagClick}
                        onMentionClick={onOpenProfile}
                      />
                    </p>
                  )}
                </div>
              </section>
            );
          }

          return (
            <section
              key={reel.id}
              aria-label={`Reel by ${displayName}`}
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

              {media?.type === "video" && (
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? "Unmute reel" : "Mute reel"}
                  className="absolute top-3 left-3 h-9 w-9 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}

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

              <div className="absolute left-4 right-16 bottom-6 z-10 flex flex-col gap-2">
                <div className="flex items-center gap-2.5">
                  {isSyroo ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <SyrooBrandAvatar size="sm" />
                      <span className="text-sm font-semibold text-white truncate">syroo</span>
                      <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => author && onOpenProfile(author.username)}
                        className="flex items-center gap-2 min-w-0"
                      >
                        <SocialAvatar profile={author} size="sm" />
                        <span className="text-sm font-semibold text-white truncate">
                          {displayName}
                        </span>
                        {extras?.is_verified && (
                          <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        )}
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
                    </>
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

        {fallbackReels.map((item) => (
          <FallbackFeedReelCard
            key={`feed-${item.id}`}
            item={item}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
          />
        ))}
      </div>
    </div>
  );
}
