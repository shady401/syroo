import { useMemo } from "react";
import { Clapperboard, Heart, Layers, MessageCircle, Search, X } from "lucide-react";
import { useSocial } from "@/contexts/SocialContext";
import {
  extractTrendingHashtags,
  filterExplorePosts,
  formatCompactCount,
  getFilterCss,
} from "@/lib/social/helpers";
import { isAllowedEmbedUrl } from "@/lib/social/curatedReelsHelpers";
import type { SocialPost } from "@/lib/social/types";
import { SocialAvatar } from "./SocialAvatar";

interface ExploreViewProps {
  query: string;
  onQueryChange: (q: string) => void;
  onOpenDetail: (post: SocialPost) => void;
  onOpenProfile: (username: string) => void;
}

export function ExploreView({
  query,
  onQueryChange,
  onOpenDetail,
  onOpenProfile,
}: ExploreViewProps) {
  const {
    posts,
    profilesById,
    profilesList,
    getPostLikeCount,
    getPostComments,
  } = useSocial();

  const trendingTags = useMemo(() => extractTrendingHashtags(posts, 8), [posts]);

  const filteredPosts = useMemo(
    () => filterExplorePosts(posts, query, profilesById),
    [posts, query, profilesById]
  );

  const matchingPeople = useMemo(() => {
    const clean = query.trim().replace(/^@/, "").toLowerCase();
    if (!clean || query.trim().startsWith("#")) return [];
    return profilesList
      .filter(
        (p) =>
          p.username.toLowerCase().includes(clean) ||
          p.full_name.toLowerCase().includes(clean)
      )
      .slice(0, 6);
  }, [profilesList, query]);

  return (
    <div className="w-full max-w-4xl mx-auto px-3 md:px-6 py-4 flex flex-col gap-5">
      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search users, #hashtags, or locations"
          aria-label="Search explore"
          className="w-full h-11 pl-10 pr-10 rounded-xl bg-white/[0.06] border border-white/10 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/35"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Interactive Hashtag Filter Row */}
      {trendingTags.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => onQueryChange("")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              !query.trim()
                ? "bg-white text-black"
                : "bg-white/[0.06] text-white/70 hover:text-white"
            }`}
          >
            All
          </button>
          {trendingTags.map(({ tag, count }) => {
            const active = query.trim().toLowerCase() === `#${tag}`;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onQueryChange(active ? "" : `#${tag}`)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? "bg-white text-black"
                    : "bg-white/[0.06] text-white/70 hover:text-white"
                }`}
              >
                #{tag} <span className="opacity-55 tabular-nums ml-0.5">{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Matching People */}
      {matchingPeople.length > 0 && (
        <div className="flex flex-col gap-1 border-b border-white/[0.08] pb-4">
          <span className="text-xs font-medium text-white/45 mb-1">People</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {matchingPeople.map((person) => (
              <button
                key={person.id}
                type="button"
                onClick={() => onOpenProfile(person.username)}
                className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.06] text-left transition-colors"
              >
                <SocialAvatar profile={person} size="sm" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {person.username}
                  </div>
                  <div className="text-xs text-white/45 truncate">{person.full_name}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Explore Grid */}
      {filteredPosts.length === 0 ? (
        <div className="py-20 text-center text-sm text-white/45">
          No posts matched your search.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1 md:gap-2">
          {filteredPosts.map((post) => {
            const cover = post.media_items[0];
            const isEmbed = Boolean(cover && isAllowedEmbedUrl(cover.url));
            const labelOwner = cover?.posted_as === "syroo" ? "syroo" : profilesById[post.author_id]?.username || "member";
            const likeCount = getPostLikeCount(post.id);
            const commentCount = getPostComments(post.id).length;
            return (
              <button
                key={post.id}
                type="button"
                onClick={() => onOpenDetail(post)}
                aria-label={`Open ${post.post_type === "reel" ? "reel" : "post"} by ${labelOwner}`}
                className="group relative aspect-square overflow-hidden bg-zinc-950 rounded-sm md:rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {cover && !isEmbed ? (
                  <img
                    src={cover.url}
                    alt={cover.alt || post.caption || "Explore post"}
                    referrerPolicy="no-referrer"
                    style={{ filter: getFilterCss(post.filter_id) }}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : isEmbed ? (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-3 bg-gradient-to-br from-zinc-900 to-[#0a0a0e] text-center">
                    <div className="h-10 w-10 rounded-full bg-white/[0.08] border border-white/10 flex items-center justify-center text-white/85">
                      <Clapperboard className="w-5 h-5" />
                    </div>
                    <p className="text-[11px] font-medium text-white/80 line-clamp-2 leading-snug">
                      {post.caption || "Syroo Reel"}
                    </p>
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-3 bg-gradient-to-br from-zinc-900 to-[#0a0a0e] text-center">
                    <p className="text-xs text-white/85 line-clamp-5 leading-relaxed">
                      {post.caption}
                    </p>
                  </div>
                )}
                {post.post_type === "reel" ? (
                  <Clapperboard className="w-4 h-4 text-white drop-shadow absolute top-2 right-2" />
                ) : post.media_items.length > 1 ? (
                  <Layers className="w-4 h-4 text-white drop-shadow absolute top-2 right-2" />
                ) : null}

                <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white text-xs font-semibold tabular-nums">
                  <span className="flex items-center gap-1">
                    <Heart className="w-4 h-4 fill-white" />
                    {formatCompactCount(likeCount)}
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageCircle className="w-4 h-4 fill-white" />
                    {formatCompactCount(commentCount)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
