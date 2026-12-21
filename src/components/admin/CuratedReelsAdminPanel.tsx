import { useMemo, useState } from "react";
import {
  Check,
  Clapperboard,
  Heart,
  Loader2,
  MessageCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";
import {
  isAllowedEmbedUrl,
  parseBulkCuratedReelUrls,
} from "@/lib/social/curatedReelsHelpers";
import { formatCompactCount } from "@/lib/social/helpers";

interface CuratedReelsAdminPanelProps {
  currentUserId: string;
  currentUsername: string;
}

export function CuratedReelsAdminPanel({
  currentUserId,
  currentUsername,
}: CuratedReelsAdminPanelProps) {
  const { profile } = useAuth();
  const {
    posts,
    profilesById,
    createPost,
    deletePost,
    getPostLikeCount,
    getPostComments,
  } = useSocial();

  const [urlInput, setUrlInput] = useState("");
  const [captionInput, setCaptionInput] = useState("");
  const [postedAs, setPostedAs] = useState<"syroo" | "user">("syroo");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusOk, setStatusOk] = useState<string | null>(null);

  const curatedPosts = useMemo(
    () =>
      posts.filter(
        (p) =>
          p.post_type === "reel" &&
          p.media_items[0]?.url &&
          isAllowedEmbedUrl(p.media_items[0].url)
      ),
    [posts]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);
    setStatusOk(null);

    const trimmed = urlInput.trim();
    if (!trimmed) {
      setStatusError("Paste at least one public Instagram Reel or YouTube Short link.");
      return;
    }

    const existingUrls = new Set(curatedPosts.map((p) => p.media_items[0]?.url));
    const { added, rejected, duplicates } = parseBulkCuratedReelUrls(trimmed, {
      caption: captionInput,
      addedBy: currentUsername,
    });

    const fresh = added.filter((item) => !existingUrls.has(item.embedUrl));
    const dupCount = duplicates + (added.length - fresh.length);

    if (fresh.length === 0) {
      if (dupCount > 0 && rejected.length === 0) {
        setStatusError("Those reel link(s) are already published on Syroo.");
      } else {
        setStatusError(
          "No valid reel links found. Paste individual public Instagram Reel or YouTube Short links (profile URLs won't work)."
        );
      }
      return;
    }

    setSaving(true);
    try {
      let publishedCount = 0;
      for (const item of fresh) {
        const created = await createPost({
          post_type: "reel",
          caption: item.caption || "",
          location: "",
          media_items: [
            {
              url: item.embedUrl,
              type: "video",
              alt: item.caption || "Syroo Reel",
              posted_as: postedAs,
            },
          ],
          filter_id: "normal",
        });
        if (created) publishedCount += 1;
      }

      if (publishedCount === 0) {
        setStatusError("Could not publish reel(s). Make sure social tables are set up in Supabase.");
        return;
      }

      setUrlInput("");
      setCaptionInput("");
      const notes: string[] = [];
      if (dupCount > 0) notes.push(`${dupCount} duplicate skipped`);
      if (rejected.length > 0) notes.push(`${rejected.length} invalid skipped`);
      setStatusOk(
        `Published ${publishedCount} reel${publishedCount === 1 ? "" : "s"} to Syroo${
          notes.length ? ` (${notes.join(", ")})` : ""
        }.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (postId: string) => {
    setDeletingId(postId);
    setStatusError(null);
    setStatusOk(null);
    try {
      await deletePost(postId);
      setStatusOk("Removed reel from Syroo.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="font-syne text-xl font-bold text-white">Reels Feed</h1>
          <p className="text-xs text-white/50 mt-0.5">
            Paste public reel links to publish them natively as Syroo reels with likes, comments, saves, and shares.
          </p>
        </div>
        <span className="text-xs text-white/50 tabular-nums shrink-0">
          {curatedPosts.length} published reel{curatedPosts.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Add Link Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl bg-[#0a0a0a] border border-white/10 p-4 sm:p-5 space-y-4"
      >
        <div className="space-y-1.5">
          <label htmlFor="curated-reel-urls" className="block text-xs font-medium text-white/80">
            Reel link(s)
          </label>
          <textarea
            id="curated-reel-urls"
            rows={3}
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              setStatusError(null);
              setStatusOk(null);
            }}
            placeholder={"https://www.instagram.com/reel/...\nhttps://www.youtube.com/shorts/..."}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/15 text-xs sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/40 transition-colors resize-y"
          />
          <p className="text-[11px] text-white/40">
            No Instagram or YouTube badges appear on the Reels tab. Only Admins and Moderators see this panel.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label htmlFor="curated-reel-caption" className="block text-xs font-medium text-white/80">
              Caption (optional, single link)
            </label>
            <input
              id="curated-reel-caption"
              type="text"
              value={captionInput}
              onChange={(e) => setCaptionInput(e.target.value)}
              maxLength={200}
              placeholder="Write a caption for Syroo..."
              className="w-full h-10 px-3.5 rounded-xl bg-white/[0.04] border border-white/15 text-xs sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/40 transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-white/80">Show reel as</span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/10 h-10">
              <button
                type="button"
                onClick={() => setPostedAs("syroo")}
                className={`rounded-lg text-xs font-medium transition-colors ${
                  postedAs === "syroo"
                    ? "bg-white text-black font-semibold"
                    : "text-white/65 hover:text-white"
                }`}
              >
                Syroo
              </button>
              <button
                type="button"
                onClick={() => setPostedAs("user")}
                className={`rounded-lg text-xs font-medium transition-colors truncate px-2 ${
                  postedAs === "user"
                    ? "bg-white text-black font-semibold"
                    : "text-white/65 hover:text-white"
                }`}
              >
                @{currentUsername}
              </button>
            </div>
          </div>
        </div>

        {statusError && (
          <p role="alert" className="text-xs text-red-400">
            {statusError}
          </p>
        )}
        {statusOk && (
          <p className="text-xs text-emerald-400 flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{statusOk}</span>
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>{saving ? "Publishing..." : "Publish Reel(s)"}</span>
          </button>
        </div>
      </form>

      {/* Published Curated Reels List */}
      <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-white">Published Reels</h2>
          <span className="text-[11px] text-white/45">Live in Reels & Feed with full likes/comments</span>
        </div>

        {curatedPosts.length === 0 ? (
          <div className="py-10 px-6 text-center space-y-2">
            <Clapperboard className="w-5 h-5 text-white/30 mx-auto" />
            <p className="text-xs text-white/55">No link-added reels published yet</p>
            <p className="text-[11px] text-white/40 max-w-sm mx-auto">
              Paste any public reel link above to publish it directly as a Syroo reel.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.08]">
            {curatedPosts.map((post) => {
              const firstMedia = post.media_items[0];
              const isSyroo = firstMedia?.posted_as === "syroo";
              const author = profilesById[post.author_id];
              const likes = getPostLikeCount(post.id);
              const comments = getPostComments(post.id).length;
              const isBusy = deletingId === post.id;
              const canDelete = post.author_id === currentUserId || Boolean(profile?.is_admin);

              return (
                <div
                  key={post.id}
                  className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-white shrink-0">
                      <Clapperboard className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-medium text-white truncate">
                        {post.caption || "Syroo Reel"}
                      </p>
                      <p className="text-[11px] text-white/45 truncate mt-0.5 flex items-center gap-2">
                        <span>{isSyroo ? "Shown as Syroo" : `Shown as @${author?.username || currentUsername}`}</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Heart className="w-3 h-3" /> {formatCompactCount(likes)}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <MessageCircle className="w-3 h-3" /> {formatCompactCount(comments)}
                        </span>
                      </p>
                    </div>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(post.id)}
                      aria-label="Delete reel"
                      className="h-8 w-8 rounded-lg bg-white/[0.05] border border-white/10 text-red-400 hover:bg-red-500/15 hover:border-red-500/30 disabled:opacity-40 flex items-center justify-center shrink-0 transition-colors"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
