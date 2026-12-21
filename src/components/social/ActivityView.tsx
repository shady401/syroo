import { CheckCheck, Clapperboard, Heart } from "lucide-react";
import { useSocial } from "@/contexts/SocialContext";
import { formatTimeAgo } from "@/lib/social/helpers";
import { isAllowedEmbedUrl } from "@/lib/social/curatedReelsHelpers";
import type { SocialNotification, SocialPost } from "@/lib/social/types";
import { SocialAvatar } from "./SocialAvatar";

interface ActivityViewProps {
  onOpenPost: (post: SocialPost) => void;
  onOpenProfile: (username: string) => void;
}

function describeNotification(n: SocialNotification): string {
  switch (n.kind) {
    case "like":
      return "liked your post";
    case "comment":
      return `commented: ${n.message}`;
    case "follow":
      return "started following you";
    case "mention":
      return n.message || "mentioned you";
    case "story_reaction":
      return `reacted ${n.message} to your story`;
    case "story_reply":
      return `replied to your story: ${n.message}`;
    default:
      return "interacted with you";
  }
}

export function ActivityView({ onOpenPost, onOpenProfile }: ActivityViewProps) {
  const {
    notifications,
    unreadNotifCount,
    markAllNotificationsRead,
    profilesById,
    posts,
    isFollowing,
    toggleFollow,
  } = useSocial();

  return (
    <div className="w-full max-w-2xl mx-auto px-3 md:px-6 py-4 flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
        <div>
          <h2 className="font-syne text-xl font-bold text-white">Activity</h2>
          <p className="text-xs text-white/45 mt-0.5 tabular-nums">
            {unreadNotifCount > 0 ? `${unreadNotifCount} unread` : "All caught up"}
          </p>
        </div>
        {unreadNotifCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllNotificationsRead()}
            className="h-9 px-3.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="py-20 flex flex-col items-center text-center gap-3 text-white/45">
          <Heart className="w-9 h-9 text-white/25" />
          <p className="text-sm">When people like, comment, or follow you, it appears here.</p>
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-white/[0.06]">
          {notifications.map((n) => {
            const actor = profilesById[n.actor_id];
            const relatedPost = n.post_id ? posts.find((p) => p.id === n.post_id) : undefined;
            const following = actor ? isFollowing(actor.id) : false;

            return (
              <div
                key={n.id}
                className={`flex items-center justify-between gap-3 py-3 px-2 rounded-lg transition-colors ${
                  n.is_read ? "" : "bg-white/[0.03]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (relatedPost) onOpenPost(relatedPost);
                    else if (actor) onOpenProfile(actor.username);
                  }}
                  className="flex items-center gap-3 min-w-0 text-left flex-1"
                >
                  <SocialAvatar profile={actor} size="md" />
                  <div className="min-w-0 text-sm">
                    <p className="text-white/85 leading-snug">
                      <span className="font-semibold text-white mr-1">
                        {actor?.username || "member"}
                      </span>
                      {describeNotification(n)}
                      <span className="text-white/40 text-xs ml-1.5">
                        {formatTimeAgo(n.created_at)}
                      </span>
                    </p>
                  </div>
                </button>

                {n.kind === "follow" && actor ? (
                  <button
                    type="button"
                    onClick={() => void toggleFollow(actor.id)}
                    className={`h-8 px-3.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                      following
                        ? "bg-white/10 text-white/85 hover:bg-white/15"
                        : "bg-white text-black hover:bg-zinc-200"
                    }`}
                  >
                    {following ? "Following" : "Follow"}
                  </button>
                ) : relatedPost?.media_items[0] ? (
                  <button
                    type="button"
                    onClick={() => onOpenPost(relatedPost)}
                    aria-label="Open post"
                    className="w-11 h-11 rounded-md overflow-hidden shrink-0 border border-white/10 bg-zinc-900 flex items-center justify-center text-white/75"
                  >
                    {isAllowedEmbedUrl(relatedPost.media_items[0].url) ? (
                      <Clapperboard className="w-4 h-4" />
                    ) : (
                      <img
                        src={relatedPost.media_items[0].url}
                        alt="Post thumbnail"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
