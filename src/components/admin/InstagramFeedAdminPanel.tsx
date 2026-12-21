import { useEffect, useState } from "react";
import {
  Check,
  Clapperboard,
  ExternalLink,
  Instagram,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  fetchInstagramReels,
  isValidBeholdFeedUrl,
  loadInstagramFeedConfig,
  parseBeholdFeedInput,
  saveInstagramFeedConfig,
  type InstagramReelItem,
} from "@/lib/social/instagramFeed";
import { toast } from "@/hooks/use-toast";

interface InstagramFeedAdminPanelProps {
  currentUserId: string;
}

export function InstagramFeedAdminPanel({ currentUserId }: InstagramFeedAdminPanelProps) {
  const [feedInput, setFeedInput] = useState("");
  const [showOnlyInstagram, setShowOnlyInstagram] = useState(true);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [saving, setSaving] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusOk, setStatusOk] = useState<string | null>(null);
  const [previewUser, setPreviewUser] = useState<string | null>(null);
  const [previewAvatar, setPreviewAvatar] = useState<string | null>(null);
  const [previewFollowers, setPreviewFollowers] = useState<number | null>(null);
  const [previewSource, setPreviewSource] = useState<string | null>(null);
  const [previewReels, setPreviewReels] = useState<InstagramReelItem[]>([]);
  const [hasSavedConfig, setHasSavedConfig] = useState(false);

  const loadFeedState = async () => {
    try {
      const cfg = await loadInstagramFeedConfig();
      if (cfg) {
        setFeedInput(cfg.feedUrl);
        setShowOnlyInstagram(cfg.showOnlyInstagram);
        setHasSavedConfig(true);
      } else {
        setFeedInput("");
        setHasSavedConfig(false);
      }
      const live = await fetchInstagramReels();
      if (live.configured) {
        setPreviewUser(live.username);
        setPreviewAvatar(live.profilePictureUrl ?? null);
        setPreviewFollowers(typeof live.followersCount === "number" ? live.followersCount : null);
        setPreviewSource(live.source);
        setPreviewReels(live.reels.slice(0, 6));
        if (live.error && !cfg) setStatusError(live.error);
      } else {
        setPreviewUser(null);
        setPreviewAvatar(null);
        setPreviewFollowers(null);
        setPreviewSource(null);
        setPreviewReels([]);
      }
    } finally {
      setLoadingConfig(false);
    }
  };

  useEffect(() => {
    void loadFeedState();
  }, []);

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);
    setStatusOk(null);

    const canonicalUrl = parseBeholdFeedInput(feedInput);
    if (!canonicalUrl) {
      setStatusError("Paste a valid Behold.so feed URL, feed ID, or <behold-widget> snippet.");
      return;
    }

    setSaving(true);
    try {
      const tested = await fetchInstagramReels({ previewUrl: canonicalUrl });
      if (tested.error) {
        setStatusError(tested.error);
        return;
      }

      const saved = await saveInstagramFeedConfig(
        { feedUrl: canonicalUrl, showOnlyInstagram },
        currentUserId
      );
      if (!saved.ok) {
        setStatusError(saved.error || "Could not save Instagram feed configuration.");
        return;
      }

      setFeedInput(canonicalUrl);
      setHasSavedConfig(true);
      setPreviewUser(tested.username);
      setPreviewAvatar(tested.profilePictureUrl ?? null);
      setPreviewFollowers(typeof tested.followersCount === "number" ? tested.followersCount : null);
      setPreviewSource(tested.source);
      setPreviewReels(tested.reels.slice(0, 6));
      setStatusOk(
        tested.reels.length > 0
          ? `Connected${tested.username ? ` @${tested.username}` : ""} · Loaded ${tested.reels.length} item${tested.reels.length === 1 ? "" : "s"}.`
          : `Connected${tested.username ? ` @${tested.username}` : ""} · No public Reels or posts returned yet.`
      );
      toast({
        title: "Instagram Reels connected",
        description: tested.username
          ? `Linked to @${tested.username}.`
          : "Single-account feed saved.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOnlyInstagram = async (next: boolean) => {
    setShowOnlyInstagram(next);
    const canonicalUrl = parseBeholdFeedInput(feedInput);
    if (!hasSavedConfig || !canonicalUrl || !isValidBeholdFeedUrl(canonicalUrl)) return;
    const saved = await saveInstagramFeedConfig(
      { feedUrl: canonicalUrl, showOnlyInstagram: next },
      currentUserId
    );
    if (!saved.ok) {
      setShowOnlyInstagram(!next);
      setStatusError(saved.error || "Could not update toggle.");
      return;
    }
    toast({
      title: next ? "Instagram-only mode enabled" : "Showing Instagram + Syroo reels",
    });
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setStatusError(null);
    setStatusOk(null);
    try {
      const res = await saveInstagramFeedConfig(null, currentUserId);
      if (!res.ok) {
        setStatusError(res.error || "Could not disconnect feed.");
        return;
      }
      setFeedInput("");
      setHasSavedConfig(false);
      setPreviewUser(null);
      setPreviewAvatar(null);
      setPreviewFollowers(null);
      setPreviewSource(null);
      setPreviewReels([]);
      setStatusOk("Instagram feed disconnected. Native Syroo reels will display normally.");
      toast({ title: "Instagram feed disconnected" });
    } finally {
      setDisconnecting(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="font-syne text-xl font-bold text-white">Instagram Reels Feed</h1>
          <p className="text-xs text-white/50 mt-0.5">
            Connect one Instagram account via Behold.so to automatically display its Reels on Syroo.
          </p>
        </div>
        {previewUser && (
          <a
            href={`https://www.instagram.com/${encodeURIComponent(previewUser)}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.06] border border-white/10 text-xs font-medium text-white hover:bg-white/[0.12] transition-colors w-fit shrink-0"
          >
            <Instagram className="w-3.5 h-3.5" />
            <span>@{previewUser}</span>
            <ExternalLink className="w-3 h-3 text-white/50" />
          </a>
        )}
      </div>

      {/* Connected Account Banner */}
      {previewUser && (
        <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {previewAvatar ? (
              <img
                src={previewAvatar}
                alt={`@${previewUser}`}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-white/[0.08] border border-white/10 flex items-center justify-center text-white shrink-0">
                <Instagram className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                @{previewUser}
                <span className="ml-2 text-[11px] font-medium text-emerald-400">Connected</span>
              </p>
              <p className="text-xs text-white/50 truncate">
                {typeof previewFollowers === "number" ? `${previewFollowers} followers · ` : ""}
                {previewReels.length > 0
                  ? `${previewReels.length} synced item${previewReels.length === 1 ? "" : "s"}`
                  : "Waiting for public Reels or posts on Instagram"}
              </p>
            </div>
          </div>

          <a
            href={`https://www.instagram.com/${encodeURIComponent(previewUser)}/`}
            target="_blank"
            rel="noopener noreferrer"
            className="h-8 px-3 rounded-lg bg-white/[0.06] border border-white/10 text-xs font-medium text-white hover:bg-white/[0.12] inline-flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <span>Open IG</span>
            <ExternalLink className="w-3 h-3 text-white/60" />
          </a>
        </div>
      )}

      {/* Feed Form */}
      <form
        onSubmit={handleTestAndSave}
        className="rounded-2xl bg-[#0a0a0a] border border-white/10 p-4 sm:p-5 space-y-4"
      >
        {loadingConfig ? (
          <div className="flex items-center gap-2 text-xs text-white/50 py-4">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading feed configuration...</span>
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <label htmlFor="behold-feed-url" className="block text-xs font-medium text-white/80">
                Behold.so Feed URL, Feed ID, or Embed Snippet
              </label>
              <input
                id="behold-feed-url"
                type="text"
                value={feedInput}
                onChange={(e) => {
                  setFeedInput(e.target.value);
                  setStatusError(null);
                  setStatusOk(null);
                }}
                placeholder="https://feeds.behold.so/XXXXXXXX or <behold-widget feed-id=...>"
                className="w-full h-10 px-3.5 rounded-xl bg-white/[0.04] border border-white/15 text-xs sm:text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-white/40 transition-colors"
                required
              />
              <p className="text-[11px] text-white/40">
                Accepts HTTPS <span className="font-mono text-white/60">feeds.behold.so</span> links, a Behold feed ID, or a pasted{" "}
                <span className="font-mono text-white/60">&lt;behold-widget&gt;</span> snippet. You can also override it via{" "}
                <span className="font-mono text-white/60">INSTAGRAM_FEED_URL</span>.
              </p>
            </div>

            <label className="flex items-start gap-3 p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] cursor-pointer">
              <input
                type="checkbox"
                checked={showOnlyInstagram}
                onChange={(e) => void handleToggleOnlyInstagram(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-white rounded"
              />
              <div className="space-y-0.5">
                <span className="text-xs font-medium text-white block">
                  Show only this Instagram account on Reels
                </span>
                <span className="text-[11px] text-white/45 block">
                  Turn off to mix Syroo member-uploaded reels alongside your Instagram reels.
                </span>
              </div>
            </label>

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
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{saving ? "Testing..." : "Test & Save Feed"}</span>
              </button>

              {hasSavedConfig && (
                <button
                  type="button"
                  disabled={disconnecting}
                  onClick={() => void handleDisconnect()}
                  className="h-9 px-3.5 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-medium text-red-400 hover:bg-red-500/15 hover:border-red-500/30 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors"
                >
                  {disconnecting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Disconnect</span>
                </button>
              )}

              {previewSource === "env" && (
                <span className="text-[11px] text-white/45 ml-auto">
                  Active source: server environment variable
                </span>
              )}
              {previewSource === "default" && (
                <span className="text-[11px] text-white/45 ml-auto">
                  Active source: connected default feed
                </span>
              )}
            </div>
          </>
        )}
      </form>

      {/* Preview Thumbnails */}
      <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-white">Feed Preview</h2>
          <span className="text-[11px] text-white/45 tabular-nums">
            {previewReels.length > 0 ? `${previewReels.length} shown` : "No items yet"}
          </span>
        </div>

        {previewReels.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <Clapperboard className="w-5 h-5 text-white/30 mx-auto" />
            <p className="text-xs text-white/55">
              {previewUser
                ? `@${previewUser} is connected, but Behold.so returned 0 posts right now.`
                : "Save a Behold.so feed above to preview your latest Reels here."}
            </p>
            {previewUser && (
              <p className="text-[11px] text-white/40 max-w-md mx-auto">
                Make sure your Instagram account has public Reels/posts and that Behold.so has refreshed the feed. They will appear automatically here and on the Reels tab.
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {previewReels.map((item) => (
              <a
                key={item.id}
                href={item.permalink}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative aspect-[9/16] rounded-xl overflow-hidden bg-zinc-950 border border-white/10 hover:border-white/30 transition-colors"
              >
                {item.thumbnailUrl ? (
                  <img
                    src={item.thumbnailUrl}
                    alt={item.caption || `Reel by @${item.username}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/35">
                    <Clapperboard className="w-5 h-5" />
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/85 to-transparent">
                  <span className="text-[10px] font-medium text-white truncate block">
                    @{item.username}
                  </span>
                </div>
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
