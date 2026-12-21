import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BadgeCheck,
  Bookmark,
  Clapperboard,
  ExternalLink,
  Heart,
  Instagram,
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
import type { SocialPost } from "@/lib/social/types";
import { toast } from "@/hooks/use-toast";
import { SocialAvatar } from "./SocialAvatar";
import { RichCaption } from "./RichCaption";

interface ReelsViewProps {
  onOpenDetail: (post: SocialPost) => void;
  onOpenShare: (post: SocialPost) => void;
  onOpenProfile: (username: string) => void;
  onTagClick: (tag: string) => void;
}

function InstagramReelCard({
  item,
  muted,
  onToggleMute,
  isStaff,
  onManage,
}: {
  item: InstagramReelItem;
  muted: boolean;
  onToggleMute: () => void;
  isStaff: boolean;
  onManage: () => void;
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
      aria-label={`Instagram reel by @${item.username}`}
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
          alt={item.caption || `Instagram post by @${item.username}`}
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

      {/* Top Controls */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10 pointer-events-none">
        <a
          href={`https://www.instagram.com/${encodeURIComponent(item.username)}/`}
          target="_blank"
          rel="noopener noreferrer"
          className="pointer-events-auto inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-black/55 backdrop-blur-md text-[11px] font-medium text-white hover:bg-black/75 transition-colors"
        >
          <Instagram className="w-3.5 h-3.5" />
          <span>@{item.username}</span>
        </a>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          {isStaff && (
            <button
              type="button"
              onClick={onManage}
              aria-label="Manage Instagram feed"
              className="h-8 px-2.5 rounded-full bg-black/55 backdrop-blur-md text-[11px] font-medium text-white/90 hover:text-white hover:bg-black/75 inline-flex items-center gap-1 transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Manage</span>
            </button>
          )}
          {item.mediaType === "VIDEO" && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? "Unmute reel" : "Mute reel"}
              className="h-8 w-8 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/75 transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Right Action Rail */}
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
          aria-label="Copy Instagram reel link"
          className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white"
        >
          <Send className="w-5 h-5" />
        </button>

        <a
          href={item.permalink}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open on Instagram"
          className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center text-white"
        >
          <ExternalLink className="w-5 h-5" />
        </a>
      </div>

      {/* Bottom Creator & Caption */}
      <div className="absolute left-4 right-16 bottom-6 z-10 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <a
            href={item.permalink}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-white hover:underline truncate"
          >
            @{item.username}
          </a>
          <span className="text-[11px] text-white/55">Instagram</span>
        </div>

        {item.caption && (
          <p className="text-xs text-white/90 leading-relaxed line-clamp-3 whitespace-pre-line">
            {item.caption}
          </p>
        )}

        <a
          href={item.permalink}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[11px] font-medium text-white/75 hover:text-white inline-flex items-center gap-1 w-fit"
        >
          <span>Open on Instagram</span>
          <ExternalLink className="w-3 h-3" />
        </a>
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
  const [loadingIg, setLoadingIg] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetchInstagramReels();
        if (active) setIgFeed(res);
      } finally {
        if (active) setLoadingIg(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const nativeReels = posts.filter((p) => p.post_type === "reel");
  const hasIgReels = Boolean(igFeed?.configured && igFeed.reels.length > 0);
  const igConnectedEmpty = Boolean(igFeed?.configured && !hasIgReels && !igFeed.error && igFeed.username);
  const showNativeReels = (!hasIgReels && !igConnectedEmpty) || !igFeed?.showOnlyInstagram;
  const visibleNativeReels = showNativeReels ? nativeReels : [];

  if (loadingIg && nativeReels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 px-6 text-center gap-3">
        <Loader2 className="w-6 h-6 text-white/50 animate-spin" />
        <p className="text-xs text-white/45">Loading Reels...</p>
      </div>
    );
  }

  if (igConnectedEmpty && visibleNativeReels.length === 0 && igFeed?.username) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-6 text-center gap-5">
        {igFeed.profilePictureUrl ? (
          <img
            src={igFeed.profilePictureUrl}
            alt={`@${igFeed.username}`}
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-full object-cover border border-white/15"
          />
        ) : (
          <div className="w-16 h-16 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-white/80">
            <Instagram className="w-8 h-8" />
          </div>
        )}
        <div className="max-w-sm space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
            <Instagram className="w-4 h-4" />
            <span>@{igFeed.username}</span>
            <span className="text-[11px] font-medium text-emerald-400">Connected</span>
          </div>
          <h2 className="text-lg font-semibold text-white">Waiting for your first Reel</h2>
          <p className="text-xs text-white/50 leading-relaxed">
            Your Instagram account is linked via Behold.so, but no public Reels or posts have synced yet. New Reels you post on Instagram will appear here automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <a
            href={`https://www.instagram.com/${encodeURIComponent(igFeed.username)}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 inline-flex items-center gap-1.5"
          >
            <span>Open Instagram</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          {isStaff && (
            <button
              type="button"
              onClick={() => navigate("/admin?section=instagram")}
              className="h-10 px-4 rounded-lg bg-white/[0.08] border border-white/15 text-xs font-semibold text-white hover:bg-white/[0.14] inline-flex items-center gap-1.5"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Manage Feed</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!hasIgReels && visibleNativeReels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 px-6 text-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-white/70">
          <Clapperboard className="w-7 h-7" />
        </div>
        <div className="max-w-xs">
          <h2 className="text-lg font-semibold text-white">No reels yet</h2>
          <p className="text-xs text-white/50 mt-1">
            {igFeed?.configured && igFeed.error
              ? igFeed.error
              : isStaff
              ? "Connect your Instagram account via Behold.so or publish your first reel."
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
              <Instagram className="w-4 h-4" />
              <span>Connect Instagram Feed</span>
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
      {isStaff && !hasIgReels && (
        <button
          type="button"
          onClick={() => navigate("/admin?section=instagram")}
          className="absolute top-3 right-3 md:right-5 z-20 h-9 px-3 rounded-lg bg-[#0a0a0a]/90 backdrop-blur-md border border-white/15 text-xs font-medium text-white hover:bg-white hover:text-black inline-flex items-center gap-1.5 transition-colors shadow-lg"
        >
          <Instagram className="w-3.5 h-3.5" />
          <span>{igConnectedEmpty && igFeed?.username ? `@${igFeed.username}` : "Connect Instagram"}</span>
        </button>
      )}

      <div className="h-full overflow-y-auto snap-y snap-mandatory flex flex-col items-center gap-5 py-2 md:py-4 scrollbar-none">

      {hasIgReels &&
        igFeed!.reels.map((item) => (
          <InstagramReelCard
            key={`ig-${item.id}`}
            item={item}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            isStaff={isStaff}
            onManage={() => navigate("/admin?section=instagram")}
          />
        ))}

      {visibleNativeReels.map((reel) => {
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
    </div>
  );
}
