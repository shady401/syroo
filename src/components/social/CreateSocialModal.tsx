import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial, type ComposerMode } from "@/contexts/SocialContext";
import { SOCIAL_FILTERS, getFilterCss } from "@/lib/social/helpers";
import { uploadSocialMedia } from "@/lib/social/service";
import { DEMO_PHOTO_PRESETS } from "@/lib/social/seedData";
import type { SocialFilterId, SocialMediaItem } from "@/lib/social/types";
import { toast } from "sonner";

export function CreateSocialModal() {
  const { profile } = useAuth();
  const { composerOpen, composerMode, closeComposer, createPost, createStory } = useSocial();

  const [mode, setMode] = useState<ComposerMode>(composerMode);
  const [mediaItems, setMediaItems] = useState<SocialMediaItem[]>([]);
  const [activeSlide, setActiveSlide] = useState(0);
  const [filterId, setFilterId] = useState<SocialFilterId>("normal");
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (composerOpen) {
      setMode(composerMode);
    }
  }, [composerOpen, composerMode]);

  if (!composerOpen || !profile) return null;

  const resetAndClose = () => {
    setMediaItems([]);
    setActiveSlide(0);
    setFilterId("normal");
    setCaption("");
    setLocation("");
    setErrorMsg(null);
    setDragging(false);
    closeComposer();
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      const added: SocialMediaItem[] = [];
      for (const file of Array.from(files).slice(0, mode === "post" ? 6 : 1)) {
        const uploaded = await uploadSocialMedia(file, profile.id);
        added.push({ url: uploaded.url, type: uploaded.type, alt: file.name });
      }
      setMediaItems((prev) => (mode === "post" ? [...prev, ...added].slice(0, 6) : added.slice(0, 1)));
      setActiveSlide(0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not process media.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handlePickPreset = (preset: { url: string; type: "image"; label: string }) => {
    const item: SocialMediaItem = { url: preset.url, type: preset.type, alt: preset.label };
    if (mode === "post") {
      setMediaItems((prev) => {
        if (prev.some((m) => m.url === item.url)) return prev;
        return [...prev, item].slice(0, 6);
      });
    } else {
      setMediaItems([item]);
      setActiveSlide(0);
    }
  };

  const canShare =
    mode === "post"
      ? mediaItems.length > 0 || caption.trim().length > 0
      : mediaItems.length > 0;

  const handlePublish = async () => {
    if (uploading) return;
    setErrorMsg(null);
    if (!canShare) {
      const msg =
        mode === "post"
          ? "Add a photo, video, or write a caption first."
          : "Add a photo or video first.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    setPublishing(true);
    try {
      if (mode === "story") {
        const first = mediaItems[0];
        const created = await createStory({
          media_url: first.url,
          media_type: first.type,
          caption,
          filter_id: filterId,
        });
        if (created) resetAndClose();
        else setErrorMsg("Could not post your story. Please try again.");
      } else {
        const created = await createPost({
          post_type: mode,
          caption,
          location,
          media_items: mediaItems,
          filter_id: filterId,
        });
        if (created) resetAndClose();
        else setErrorMsg("Could not publish your post. Check the error message and try again.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not publish post.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setPublishing(false);
    }
  };

  const currentMedia = mediaItems[activeSlide];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create social content"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-0 md:p-6"
    >
      <div className="w-full h-full md:h-auto md:max-h-[90vh] md:max-w-4xl bg-[#0a0a0e] md:rounded-2xl border-0 md:border md:border-white/10 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close composer"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-1 p-1 bg-white/[0.06] rounded-lg">
            {(["post", "reel", "story"] as ComposerMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  if (m !== "post" && mediaItems.length > 1) {
                    setMediaItems([mediaItems[0]]);
                    setActiveSlide(0);
                  }
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                  mode === m ? "bg-white text-black" : "text-white/65 hover:text-white"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing || uploading || !canShare}
            className="h-9 px-4 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            {publishing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {publishing ? "Sharing..." : "Share"}
          </button>
        </div>

        {/* Inline Error Banner */}
        {errorMsg && (
          <div
            role="alert"
            className="px-4 py-2.5 bg-red-500/15 border-b border-red-500/30 text-xs text-red-200 flex items-center gap-2 shrink-0"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span className="flex-1 min-w-0">{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Dismiss error"
              className="text-red-300/70 hover:text-red-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto md:overflow-hidden grid grid-cols-1 md:grid-cols-[1.2fr_1fr]">
          {/* Media Preview Column */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFilesSelected(e.dataTransfer.files);
            }}
            className={`relative bg-black flex flex-col items-center justify-center min-h-[300px] md:min-h-[540px] border-b md:border-b-0 md:border-r transition-colors ${
              dragging ? "border-white/70 bg-white/[0.04]" : "border-white/10"
            }`}
          >
            {uploading && (
              <div className="absolute inset-0 z-20 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-white">
                <Loader2 className="w-7 h-7 animate-spin" />
                <span className="text-xs font-medium text-white/80">Preparing media...</span>
              </div>
            )}
            {currentMedia ? (
              <>
                {currentMedia.type === "video" ? (
                  <video
                    src={currentMedia.url}
                    controls
                    style={{ filter: getFilterCss(filterId) }}
                    className="w-full h-[340px] md:h-[540px] object-contain"
                  />
                ) : (
                  <img
                    src={currentMedia.url}
                    alt={currentMedia.alt || "Preview"}
                    style={{ filter: getFilterCss(filterId) }}
                    className="w-full h-[340px] md:h-[540px] object-contain"
                  />
                )}

                {mediaItems.length > 1 && (
                  <>
                    {activeSlide > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveSlide((i) => i - 1)}
                        aria-label="Previous slide"
                        className="absolute left-3 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/70 text-white flex items-center justify-center"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                    )}
                    {activeSlide < mediaItems.length - 1 && (
                      <button
                        type="button"
                        onClick={() => setActiveSlide((i) => i + 1)}
                        aria-label="Next slide"
                        className="absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/70 text-white flex items-center justify-center"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
                      {mediaItems.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveSlide(idx)}
                          aria-label={`Slide ${idx + 1}`}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === activeSlide ? "w-5 bg-white" : "w-1.5 bg-white/40"
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}

                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  {mode === "post" && mediaItems.length < 6 && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Add another photo"
                      className="h-8 w-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const next = mediaItems.filter((_, i) => i !== activeSlide);
                      setMediaItems(next);
                      setActiveSlide(Math.max(0, Math.min(activeSlide, next.length - 1)));
                    }}
                    aria-label="Remove selected media"
                    className="h-8 w-8 rounded-full bg-black/70 hover:bg-red-600/80 text-white flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <div className="p-8 flex flex-col items-center text-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-white/80">
                  <Camera className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">
                    {mode === "story"
                      ? "Share a 24h story"
                      : mode === "reel"
                      ? "Publish a vertical reel"
                      : "Create a new post"}
                  </h3>
                  <p className="text-xs text-white/50 mt-1">
                    {mode === "post"
                      ? "Select up to 6 photos or a video for a carousel."
                      : "Upload a photo or short video clip."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="h-10 px-5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors flex items-center gap-2"
                >
                  <ImagePlus className="w-4 h-4" />
                  {uploading ? "Loading..." : "Select from device"}
                </button>

                <div className="w-full pt-2">
                  <p className="text-[11px] text-white/45 mb-2">Or pick from studio library</p>
                  <div className="grid grid-cols-5 gap-1.5 max-w-xs mx-auto">
                    {DEMO_PHOTO_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => handlePickPreset(p)}
                        title={p.label}
                        className="aspect-square rounded-lg overflow-hidden border border-white/10 hover:border-white/60 transition-colors"
                      >
                        <img src={p.url} alt={p.label} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple={mode === "post"}
              onChange={(e) => void handleFilesSelected(e.target.files)}
              className="hidden"
            />
          </div>

          {/* Details & Filters Column */}
          <div className="p-4 md:p-5 flex flex-col gap-4 overflow-y-auto md:max-h-[540px]">
            {/* Filter Picker */}
            <div>
              <span className="text-xs font-medium text-white/60 block mb-2">Filter</span>
              <div className="grid grid-cols-3 gap-2">
                {SOCIAL_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterId(f.id)}
                    className={`flex flex-col items-center gap-1 p-1 rounded-xl border transition-colors ${
                      filterId === f.id
                        ? "border-white bg-white/[0.08]"
                        : "border-white/10 hover:border-white/25"
                    }`}
                  >
                    <div className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-zinc-900">
                      <img
                        src={currentMedia?.url || DEMO_PHOTO_PRESETS[0].url}
                        alt={f.label}
                        style={{ filter: f.cssFilter }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="text-[11px] text-white/80 font-medium">{f.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Caption */}
            <div>
              <label htmlFor="social-caption" className="text-xs font-medium text-white/60 block mb-1.5">
                Caption
              </label>
              <textarea
                id="social-caption"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="Write a caption... Use #hashtags and @mentions"
                className="w-full p-3 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/40 resize-none"
              />
              <div className="text-[11px] text-white/35 text-right mt-1 tabular-nums">
                {caption.length}/500
              </div>
            </div>

            {/* Location (Posts & Reels) */}
            {mode !== "story" && (
              <div>
                <label htmlFor="social-location" className="text-xs font-medium text-white/60 block mb-2">
                  Location
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="social-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Add location"
                    maxLength={80}
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/40"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
