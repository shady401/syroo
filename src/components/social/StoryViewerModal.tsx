import { useEffect, useMemo, useState } from "react";
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  Pause,
  Play,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";
import { formatTimeAgo, getFilterCss } from "@/lib/social/helpers";
import type { SocialStoryGroup } from "@/lib/social/types";
import { SocialAvatar } from "./SocialAvatar";

const STORY_DURATION_MS = 5500;
const QUICK_REACTIONS = ["❤️", "🔥", "👏", "😂", "😮"];

interface StoryViewerModalProps {
  groups: SocialStoryGroup[];
  initialAuthorId: string;
  onClose: () => void;
  onOpenProfile?: (username: string) => void;
}

export function StoryViewerModal({
  groups,
  initialAuthorId,
  onClose,
  onOpenProfile,
}: StoryViewerModalProps) {
  const { profile } = useAuth();
  const {
    profilesById,
    storyViews,
    markStoryViewed,
    reactStory,
    replyToStory,
    deleteStory,
    createHighlight,
  } = useSocial();

  const initialGroupIdx = Math.max(
    0,
    groups.findIndex((g) => g.author_id === initialAuthorId)
  );
  const [groupIdx, setGroupIdx] = useState(initialGroupIdx);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [showViewers, setShowViewers] = useState(false);
  const [highlightTitle, setHighlightTitle] = useState("");
  const [showHighlightForm, setShowHighlightForm] = useState(false);

  const currentGroup = groups[groupIdx];
  const currentStory = currentGroup?.stories[storyIdx];
  const author = currentGroup ? profilesById[currentGroup.author_id] : undefined;
  const isOwn = Boolean(profile && currentStory && currentStory.author_id === profile.id);

  const viewers = useMemo(() => {
    if (!currentStory) return [];
    return storyViews
      .filter((v) => v.story_id === currentStory.id && v.viewer_id !== currentStory.author_id)
      .sort((a, b) => new Date(b.viewed_at).getTime() - new Date(a.viewed_at).getTime());
  }, [storyViews, currentStory]);

  useEffect(() => {
    if (currentStory) {
      void markStoryViewed(currentStory.id);
    }
  }, [currentStory?.id, markStoryViewed]);

  const goNext = () => {
    if (!currentGroup) return onClose();
    if (storyIdx < currentGroup.stories.length - 1) {
      setStoryIdx((i) => i + 1);
      setProgress(0);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx((g) => g + 1);
      setStoryIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
      setProgress(0);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setStoryIdx(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
    }
  };

  useEffect(() => {
    if (paused || showViewers || showHighlightForm || !currentStory) return;
    const stepMs = 80;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / STORY_DURATION_MS) * 100;
        if (next >= 100) {
          goNext();
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [paused, showViewers, showHighlightForm, groupIdx, storyIdx, currentStory?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!currentGroup || !currentStory) return null;

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    await replyToStory(currentStory, replyText.trim());
    setReplyText("");
    setPaused(false);
  };

  const handleAddHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!highlightTitle.trim()) return;
    await createHighlight(highlightTitle.trim(), currentStory.media_url, [currentStory.id]);
    setHighlightTitle("");
    setShowHighlightForm(false);
    setPaused(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Story viewer"
      className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 md:p-6"
    >
      {/* Close button (desktop corner) */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close story viewer"
        className="hidden md:flex absolute top-5 right-5 h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center text-white transition-colors"
      >
        <X className="w-5 h-5" />
      </button>

      {/* Prev / Next arrows on desktop */}
      {groupIdx > 0 || storyIdx > 0 ? (
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous story"
          className="hidden md:flex mr-4 h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center text-white transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      ) : (
        <div className="hidden md:block w-14" />
      )}

      <div className="relative w-full h-full md:w-[400px] md:h-[min(740px,90vh)] bg-zinc-950 md:rounded-2xl overflow-hidden flex flex-col border-0 md:border md:border-white/10">
        {/* Media */}
        {currentStory.media_type === "video" ? (
          <video
            src={currentStory.media_url}
            autoPlay
            playsInline
            loop
            style={{ filter: getFilterCss(currentStory.filter_id) }}
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            src={currentStory.media_url}
            alt={currentStory.caption || "Story"}
            style={{ filter: getFilterCss(currentStory.filter_id) }}
            className="w-full h-full object-cover"
          />
        )}

        {/* Scrims */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

        {/* Tap zones */}
        <button
          type="button"
          aria-label="Previous story frame"
          onClick={goPrev}
          className="absolute inset-y-20 left-0 w-1/3 z-10 cursor-pointer"
        />
        <button
          type="button"
          aria-label="Next story frame"
          onClick={goNext}
          className="absolute inset-y-20 right-0 w-2/3 z-10 cursor-pointer"
        />

        {/* Top Progress Bars + Author */}
        <div className="absolute top-0 inset-x-0 p-3 z-20 flex flex-col gap-2.5">
          <div className="flex items-center gap-1">
            {currentGroup.stories.map((s, idx) => (
              <div key={s.id} className="h-[2.5px] flex-1 bg-white/30 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white transition-[width] duration-75 ease-linear"
                  style={{
                    width:
                      idx < storyIdx ? "100%" : idx === storyIdx ? `${progress}%` : "0%",
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                if (author && onOpenProfile) {
                  onOpenProfile(author.username);
                  onClose();
                }
              }}
              className="flex items-center gap-2.5 min-w-0"
            >
              <SocialAvatar profile={author} size="sm" />
              <div className="text-left min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                  <span className="truncate">{author?.username || "member"}</span>
                  <span className="text-xs font-normal text-white/65">
                    {formatTimeAgo(currentStory.created_at)}
                  </span>
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? "Resume story" : "Pause story"}
                className="h-8 w-8 rounded-full flex items-center justify-center text-white/90 hover:bg-white/15"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              {isOwn && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setPaused(true);
                      setShowHighlightForm(true);
                    }}
                    aria-label="Add story to highlight"
                    className="h-8 w-8 rounded-full flex items-center justify-center text-white/90 hover:bg-white/15"
                  >
                    <BookmarkPlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteStory(currentStory.id);
                      onClose();
                    }}
                    aria-label="Delete story"
                    className="h-8 w-8 rounded-full flex items-center justify-center text-white/90 hover:text-red-400 hover:bg-white/15"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story"
                className="md:hidden h-8 w-8 rounded-full flex items-center justify-center text-white hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Caption & Footer Controls */}
        <div className="absolute bottom-0 inset-x-0 p-4 z-20 flex flex-col gap-3">
          {currentStory.caption && (
            <p className="text-sm text-white/95 drop-shadow text-center px-2">
              {currentStory.caption}
            </p>
          )}

          {isOwn ? (
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setPaused(true);
                  setShowViewers(true);
                }}
                className="flex items-center gap-2 text-xs font-medium text-white bg-black/50 backdrop-blur-md border border-white/15 rounded-full px-3.5 py-2 hover:bg-black/70 transition-colors"
              >
                <Eye className="w-4 h-4" />
                <span className="tabular-nums">
                  {viewers.length} {viewers.length === 1 ? "viewer" : "viewers"}
                </span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-center gap-2">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => void reactStory(currentStory, emoji)}
                    aria-label={`React with ${emoji}`}
                    className="h-9 w-9 rounded-full bg-black/45 hover:bg-white/20 backdrop-blur-md border border-white/10 text-base flex items-center justify-center transition-transform active:scale-125"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <form onSubmit={handleReplySubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onFocus={() => setPaused(true)}
                  onBlur={() => {
                    if (!replyText) setPaused(false);
                  }}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${author?.username || "story"}...`}
                  className="flex-1 h-10 px-4 rounded-full bg-black/50 border border-white/25 text-sm text-white placeholder:text-white/55 focus:outline-none focus:border-white/60 backdrop-blur-md"
                />
                <button
                  type="button"
                  onClick={() => void reactStory(currentStory, "❤️")}
                  aria-label="Like story"
                  className="h-10 w-10 rounded-full flex items-center justify-center text-white hover:bg-white/15"
                >
                  <Heart className="w-5 h-5" />
                </button>
                {replyText.trim() && (
                  <button
                    type="submit"
                    aria-label="Send reply"
                    className="h-10 w-10 rounded-full bg-white text-black flex items-center justify-center hover:bg-zinc-200 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </form>
            </div>
          )}
        </div>

        {/* Viewers Drawer (Owner Only) */}
        {showViewers && (
          <div className="absolute inset-x-0 bottom-0 max-h-[60%] bg-[#0c0c10] border-t border-white/10 rounded-t-2xl z-30 flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-sm font-semibold text-white">
                Viewers ({viewers.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowViewers(false);
                  setPaused(false);
                }}
                aria-label="Close viewers list"
                className="h-8 w-8 rounded-full flex items-center justify-center text-white/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-3 flex flex-col gap-2">
              {viewers.length === 0 ? (
                <p className="text-xs text-white/50 text-center py-6">No views yet.</p>
              ) : (
                viewers.map((v) => {
                  const vp = profilesById[v.viewer_id];
                  return (
                    <div
                      key={v.viewer_id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-white/5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <SocialAvatar profile={vp} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-white truncate">
                            {vp?.username || "member"}
                          </div>
                          <div className="text-[11px] text-white/45">
                            {formatTimeAgo(v.viewed_at)}
                          </div>
                        </div>
                      </div>
                      {v.reaction && <span className="text-lg">{v.reaction}</span>}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Save to Highlight Form */}
        {showHighlightForm && (
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm z-30 flex items-center justify-center p-6">
            <form
              onSubmit={handleAddHighlight}
              className="w-full max-w-xs bg-[#0e0e12] border border-white/10 rounded-2xl p-5 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">New Highlight</h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowHighlightForm(false);
                    setPaused(false);
                  }}
                  aria-label="Cancel highlight"
                  className="text-white/60 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                autoFocus
                value={highlightTitle}
                onChange={(e) => setHighlightTitle(e.target.value)}
                placeholder="Highlight title (e.g. Tokyo)"
                maxLength={24}
                className="h-10 px-3 rounded-lg bg-white/5 border border-white/15 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/40"
              />
              <button
                type="submit"
                disabled={!highlightTitle.trim()}
                className="h-10 rounded-lg bg-white text-black text-sm font-semibold hover:bg-zinc-200 disabled:opacity-40 transition-colors"
              >
                Add Highlight
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Next arrow on desktop */}
      {groupIdx < groups.length - 1 || storyIdx < currentGroup.stories.length - 1 ? (
        <button
          type="button"
          onClick={goNext}
          aria-label="Next story"
          className="hidden md:flex ml-4 h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center text-white transition-colors"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      ) : (
        <div className="hidden md:block w-14" />
      )}
    </div>
  );
}
