import { useState, useEffect, useRef, useMemo } from "react";
import {
  Play, Pause, Database, Volume2,
  FileText, FileSpreadsheet, FileCode, FileArchive, File as FileIcon,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { X, CornerUpLeft, Download, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Command, Trash2, Gamepad2, Trophy, Swords, Clock, Film,
  UserX, UserCheck, VolumeX, Hash, Sparkles, ImageIcon, HardDriveDownload, type LucideIcon,
} from "lucide-react";
import type { Message } from "./types";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { loadDemoStore, subscribeDemoStore } from "@/lib/demoStore";
import { YouTubeEmbed } from "./YouTubeEmbed";
import { InstagramEmbed } from "./InstagramEmbed";
import { PinterestEmbed, isPinterestUrl } from "./PinterestEmbed";
import { extractYouTubeId, isInstagramUrl, isSpotifyUrl, isAppleMusicUrl, detectFileTypeFromUrl } from "./utils";
import { SpotifyCard, AppleMusicCard } from "./MusicCard";
import { LinkPreviewCard } from "./LinkPreview";
import { URL_REGEX, URL_TEST, SLASH_COMMANDS, ADMIN_SLASH_COMMANDS, AI_COMMANDS } from "./constants";
import type { MessageRow } from "./types";

import { parseMessageMentions } from "@/lib/chatLogic";

// ─── @username & @all Mention Highlighting ────────────────────────────────────
export const MENTION_REGEX = /(@ai(?:-image)?\b)/gi;
export const MENTION_TEST = /^@ai(?:-image)?$/i;
export const MENTION_CLASS = "font-bold underline decoration-current underline-offset-2";

export const renderMarkdown = (text: string, _keyPrefix: string | number = "md"): React.ReactNode => {
  return text;
};

export const renderWithMention = (
  text: string,
  key?: string | number,
  options?: {
    isMine?: boolean;
    currentUsername?: string;
    onMentionClick?: (handle: string) => void;
  }
): React.ReactNode => {
  if (!text.includes("@")) return <span key={key}>{renderMarkdown(text, key ?? "m")}</span>;
  const segments = parseMessageMentions(text);
  const currentHandle = options?.currentUsername?.toLowerCase();
  const isMine = Boolean(options?.isMine);

  return (
    <span key={key}>
      {segments.map((seg, i) => {
        if (seg.type !== "mention") {
          return <span key={i}>{renderMarkdown(seg.value, i)}</span>;
        }
        const handle = seg.handle || "";
        const isAllOrSelf = handle === "all" || (Boolean(currentHandle) && handle === currentHandle);
        const clickable = handle !== "all" && handle !== "ai" && handle !== "ai-image" && Boolean(options?.onMentionClick);
        const pillClass = isMine
          ? isAllOrSelf
            ? "inline-block px-1 py-0.5 -my-0.5 rounded-md bg-black text-white font-semibold"
            : "inline-block px-1 py-0.5 -my-0.5 rounded-md bg-black/10 text-black font-semibold"
          : isAllOrSelf
            ? "inline-block px-1.5 py-0.5 -my-0.5 rounded-md bg-white text-black font-semibold"
            : "inline-block px-1 py-0.5 -my-0.5 rounded-md bg-white/15 text-white font-semibold";

        if (clickable) {
          return (
            <button
              key={i}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                options?.onMentionClick?.(handle);
              }}
              className={`${pillClass} hover:opacity-85 transition-opacity cursor-pointer`}
            >
              {seg.value}
            </button>
          );
        }

        return (
          <span key={i} className={pillClass}>
            {seg.value}
          </span>
        );
      })}
    </span>
  );
};

// ─── Inline Invisible Text Renderer ──────────────────────────────────────────
export const InlineInvisibleText = ({ text, msgId, revealedParts, onRevealPart }: {
  text: string;
  msgId: string;
  revealedParts: Set<string>;
  onRevealPart: (key: string) => void;
}) => {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = 0;
  const regex = /\|\|([^|]+)\|\|/g;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plainText = text.slice(lastIndex, match.index);
      const urlParts = plainText.split(URL_REGEX);
      urlParts.forEach((part, i) => {
        if (URL_TEST.test(part)) {
          parts.push(
            <a key={`url-${lastIndex}-${i}`} href={part} target="_blank" rel="noopener noreferrer" className="underline decoration-current/50 hover:decoration-current transition-colors">
              {part}
            </a>
          );
        } else {
          parts.push(<span key={`plain-${lastIndex}-${i}`}>{part}</span>);
        }
      });
    }
    const partKey = `${msgId}-invis-${matchIndex}`;
    const isRevealed = revealedParts.has(partKey);
    parts.push(
      <span
        key={partKey}
        className={`cursor-pointer rounded px-0.5 transition-all duration-300 ${isRevealed ? "bg-current/10" : "bg-current/15 blur-sm select-none"}`}
        onClick={(e) => { e.stopPropagation(); onRevealPart(partKey); }}
        title={isRevealed ? "Click to hide" : "Tap to reveal"}
      >
        {isRevealed ? match[1] : "▓▓▓▓▓"}
      </span>
    );
    lastIndex = match.index + match[0].length;
    matchIndex++;
  }

  if (lastIndex < text.length) {
    const remaining = text.slice(lastIndex);
    const urlParts = remaining.split(URL_REGEX);
    urlParts.forEach((part, i) => {
      if (URL_TEST.test(part)) {
        parts.push(
          <a key={`url-end-${i}`} href={part} target="_blank" rel="noopener noreferrer" className="underline decoration-current/50 hover:decoration-current transition-colors">
            {part}
          </a>
        );
      } else {
        parts.push(<span key={`plain-end-${i}`}>{part}</span>);
      }
    });
  }

  return <>{parts}</>;
};

// ─── LinkifyText ──────────────────────────────────────────────────────────────
export const LinkifyText = ({
  text,
  isMine = false,
  createdAt,
  currentUsername,
  onMentionClick,
}: {
  text: string;
  isMine?: boolean;
  createdAt?: string;
  currentUsername?: string;
  onMentionClick?: (handle: string) => void;
}) => {
  const mentionOpts = { isMine, currentUsername, onMentionClick };
  const parts = text.split(URL_REGEX);
  const isRichEmbed = (p: string) => URL_TEST.test(p) && (extractYouTubeId(p) || isInstagramUrl(p) || isSpotifyUrl(p) || isAppleMusicUrl(p) || isPinterestUrl(p));
  const embedUrls = parts.filter(isRichEmbed);
  if (embedUrls.length > 0 && parts.filter((p) => p.trim()).length === embedUrls.length) {
    let igRendered = false;
    return (
      <span>
        {parts.map((part, i) => {
          if (!URL_TEST.test(part)) return <span key={i}>{part}</span>;
          if (extractYouTubeId(part)) return <YouTubeEmbed key={i} url={part} isMine={isMine} createdAt={createdAt} />;
          if (isInstagramUrl(part)) {
            if (igRendered) return null;
            igRendered = true;
            return <InstagramEmbed key={i} url={part} isMine={isMine} createdAt={createdAt} />;
          }
          if (isSpotifyUrl(part)) return <SpotifyCard key={i} url={part} />;
          if (isAppleMusicUrl(part)) return <AppleMusicCard key={i} url={part} />;
          if (isPinterestUrl(part)) return <PinterestEmbed key={i} url={part} isMine={isMine} createdAt={createdAt} />;
          return renderWithMention(part, i, mentionOpts);
        })}
      </span>
    );
  }
  let igRenderedInline = false;
  return (
    <span style={{ overflowWrap: "break-word", wordBreak: "break-word" }}>
      {parts.map((part, i) => {
        if (URL_TEST.test(part)) {
          if (extractYouTubeId(part)) return <YouTubeEmbed key={i} url={part} isMine={isMine} createdAt={createdAt} />;
          if (isInstagramUrl(part)) {
            if (igRenderedInline) {
              return (
                <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="underline decoration-current/50 hover:decoration-current transition-colors break-all">
                  {part}
                </a>
              );
            }
            igRenderedInline = true;
            return <InstagramEmbed key={i} url={part} isMine={isMine} createdAt={createdAt} />;
          }
          if (isSpotifyUrl(part)) return <SpotifyCard key={i} url={part} />;
          if (isAppleMusicUrl(part)) return <AppleMusicCard key={i} url={part} />;
          if (isPinterestUrl(part)) return <PinterestEmbed key={i} url={part} isMine={isMine} createdAt={createdAt} />;
          return <LinkPreviewCard key={i} url={part} />;
        }
        return renderWithMention(part, i, mentionOpts);
      })}
    </span>
  );
};

// ─── Storage Indicator ────────────────────────────────────────────────────────
export const StorageIndicator = ({ inline = false }: { inline?: boolean }) => {
  const [storageData, setStorageData] = useState<{
    totalMB: number; textCount: number; textMB: number;
    photoCount: number; photoMB: number; videoCount: number; videoMB: number;
    audioCount: number; audioMB: number; fileCount: number; fileMB: number;
  } | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const channelId = useRef(`storage-rt-${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    const computeFromRows = (msgs: MessageRow[]) => {
      let photoSize = 0, videoSize = 0, audioSize = 0, fileSize = 0;
      let photoCount = 0, videoCount = 0, audioCount = 0, fileCount = 0;
      let textCount = 0, textSize = 0;
      for (const m of msgs) {
        if (m.content) { textCount++; textSize += new Blob([m.content]).size; }
        if (m.image_url) {
          const ft = m.file_type || detectFileTypeFromUrl(m.image_url);
          if (ft === "video") { videoCount++; videoSize += 5 * 1024 * 1024; }
          else if (ft === "audio") { audioCount++; audioSize += 1 * 1024 * 1024; }
          else if (["pdf", "doc", "xls", "ppt", "zip", "html", "txt", "code", "file"].includes(ft)) { fileCount++; fileSize += 1 * 1024 * 1024; }
          else { photoCount++; photoSize += 500 * 1024; }
        }
      }
      const totalBytes = textSize + photoSize + videoSize + audioSize + fileSize;
      setStorageData({
        totalMB: totalBytes / (1024 * 1024),
        textCount, textMB: textSize / (1024 * 1024),
        photoCount, photoMB: photoSize / (1024 * 1024),
        videoCount, videoMB: videoSize / (1024 * 1024),
        audioCount, audioMB: audioSize / (1024 * 1024),
        fileCount, fileMB: fileSize / (1024 * 1024),
      });
    };

    if (!isSupabaseConfigured) {
      const refreshDemo = () => {
        const store = loadDemoStore();
        computeFromRows(
          store.messages.map((m) => ({
            content: m.content,
            file_type: m.file_type,
            image_url: m.image_url,
          }))
        );
      };
      refreshDemo();
      return subscribeDemoStore(refreshDemo);
    }

    const fetchStorage = async () => {
      try {
        const { data: msgs } = await supabase.from("messages").select("content, file_type, image_url");
        if (msgs) computeFromRows(msgs as MessageRow[]);
      } catch { /* ignore */ }
    };
    fetchStorage();

    const channel = supabase.channel(channelId.current)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => {
        fetchStorage();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  if (!storageData) return null;
  const maxMB = 1024;
  const pct = Math.min((storageData.totalMB / maxMB) * 100, 100);
  const strokeColor = pct >= 85 ? "#ef4444" : "#ffffff";
  const barClass = pct >= 85 ? "bg-red-500" : "bg-white";
  const formatSize = (mb: number) => mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : mb >= 1 ? `${mb.toFixed(1)} MB` : `${(mb * 1024).toFixed(0)} KB`;

  if (inline) {
    return (
      <div className="bg-[#0e0e0e] border border-white/10 rounded-xl p-2.5 space-y-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-white/85">{formatSize(storageData.totalMB)} / 1 GB</span>
            <span className={`text-[9px] font-bold ${pct >= 85 ? "text-red-400" : "text-white"}`}>{Math.round(pct)}%</span>
          </div>
          <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-700 ${barClass}`} style={{ width: `${Math.max(pct, 1)}%` }} />
          </div>
        </div>
        <div className="space-y-1 text-[10px] text-white/50">
          <div className="flex items-center justify-between">
            <span>Text ({storageData.textCount})</span>
            <span className="font-medium text-white/80">{formatSize(storageData.textMB)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Photos ({storageData.photoCount})</span>
            <span className="font-medium text-white/80">{formatSize(storageData.photoMB)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Videos ({storageData.videoCount})</span>
            <span className="font-medium text-white/80">{formatSize(storageData.videoMB)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Audio ({storageData.audioCount})</span>
            <span className="font-medium text-white/80">{formatSize(storageData.audioMB)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Files ({storageData.fileCount})</span>
            <span className="font-medium text-white/80">{formatSize(storageData.fileMB)}</span>
          </div>
        </div>
      </div>
    );
  }

  const circumference = 2 * Math.PI * 9;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
      <button onClick={() => setDialogOpen(true)} className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-colors" title="Storage Usage">
        <Database className="w-3.5 h-3.5 text-white/60" />
        <svg width="24" height="24" className="cursor-pointer">
          <circle cx="12" cy="12" r="9" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="2.5" />
          <circle cx="12" cy="12" r="9" fill="none" stroke={strokeColor} strokeWidth="2.5" strokeDasharray={circumference * 0.75} strokeDashoffset={dashOffset} strokeLinecap="round" transform="rotate(-90 12 12)" className="transition-all duration-500" />
          <text x="12" y="13" textAnchor="middle" dominantBaseline="middle" fill={strokeColor} fontSize="6" fontWeight="bold">{pct < 1 ? "<1" : Math.round(pct)}%</text>
        </svg>
      </button>
      <DialogContent className="bg-[#0a0a0a] border-white/15 max-w-[280px] z-[9999] text-white">
        <DialogHeader>
          <DialogTitle className="text-base flex items-center gap-2 text-white"><Database className="w-4 h-4 text-white" /> Storage Usage</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 text-sm text-white/60 pt-2">
          <p className="flex items-center gap-1.5">Text: {storageData.textCount} msgs ({formatSize(storageData.textMB)})</p>
          <p className="flex items-center gap-1.5">Photos: {storageData.photoCount} ({formatSize(storageData.photoMB)})</p>
          <p>Videos: {storageData.videoCount} ({formatSize(storageData.videoMB)})</p>
          <p>Audio: {storageData.audioCount} ({formatSize(storageData.audioMB)})</p>
          <hr className="border-white/10 my-2" />
          <p className="font-medium text-white">Total: {formatSize(storageData.totalMB)} / 1 GB</p>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ─── Media Viewer ─────────────────────────────────────────────────────────────
type MediaViewerItem = { url: string; type: string; msg?: Message };

export const MediaViewer = ({
  url, type, onClose, onSave, onReply,
  items, initialIndex = 0,
  onSaveItem, onReplyItem,
  viewOnce = false,
}: {
  url: string;
  type: string;
  onClose: () => void;
  onSave?: () => void;
  onReply?: () => void;
  items?: MediaViewerItem[];
  initialIndex?: number;
  onSaveItem?: (url: string) => void;
  onReplyItem?: (msg: Message) => void;
  viewOnce?: boolean;
}) => {
  const [idx, setIdx] = useState(initialIndex);
  const hasGroup = items && items.length > 1;
  const curr = hasGroup ? items[idx] : { url, type };
  const canPrev = hasGroup && idx > 0;
  const canNext = hasGroup && idx < items.length - 1;

  useEffect(() => {
    if (!viewOnce) return;
    const close = () => onClose();
    const onVis = () => { if (document.hidden) close(); };
    window.addEventListener("blur", close);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", close);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [viewOnce, onClose]);

  const handleSave = viewOnce ? undefined : (hasGroup && onSaveItem ? () => onSaveItem(curr.url) : onSave);
  const handleReply = hasGroup && onReplyItem && curr.msg ? () => onReplyItem(curr.msg!) : onReply;

  const blockCtx = viewOnce ? (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); } : undefined;
  const voStyle: React.CSSProperties = viewOnce
    ? { userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", pointerEvents: "auto" }
    : {};

  return (
    <div className="fixed inset-0 z-[99999] bg-black/95 flex items-center justify-center" onClick={onClose} onContextMenu={blockCtx} style={voStyle}>
      <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 py-3 z-10" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="p-2 text-white/80 hover:text-white rounded-full hover:bg-white/10 transition-colors"><X className="w-6 h-6" /></button>
        {viewOnce && (
          <span className="text-white/70 text-xs uppercase tracking-widest font-semibold">View once</span>
        )}
        {hasGroup && !viewOnce && (
          <span className="text-white/60 text-sm">{idx + 1} / {items.length}</span>
        )}
        <div className="flex items-center gap-1">
          {handleReply && (
            <button onClick={handleReply} className="p-2.5 text-white/80 hover:text-white rounded-full hover:bg-white/15 transition-colors" title="Reply">
              <CornerUpLeft className="w-5 h-5" />
            </button>
          )}
          {handleSave && (
            <button onClick={handleSave} className="p-2.5 text-white/80 hover:text-white rounded-full hover:bg-white/15 transition-colors" title="Save">
              <Download className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {canPrev && !viewOnce && (
        <button
          onClick={(e) => { e.stopPropagation(); setIdx((i) => i - 1); }}
          className="absolute left-3 top-1/2 -translate-y-1/2 z-10 p-2 text-white/80 hover:text-white rounded-full bg-black/60 hover:bg-black/80 border border-white/15 transition-colors"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      <div onClick={(e) => e.stopPropagation()} onContextMenu={blockCtx} className="max-w-[90vw] max-h-[90vh]" style={voStyle}>
        {curr.type === "video"
          ? <video key={curr.url} src={curr.url} controls={!viewOnce} autoPlay controlsList={viewOnce ? "nodownload noremoteplayback" : undefined} disablePictureInPicture={viewOnce} onContextMenu={blockCtx} className="max-w-full max-h-[85vh] rounded-lg" style={voStyle} />
          : <img key={curr.url} src={curr.url} alt="media" draggable={!viewOnce} onContextMenu={blockCtx} className="max-w-full max-h-[85vh] object-contain rounded-lg" style={voStyle} />}
      </div>

      {canNext && !viewOnce && (
        <button
          onClick={(e) => { e.stopPropagation(); setIdx((i) => i + 1); }}
          className="absolute right-3 top-1/2 -translate-y-1/2 z-10 p-2 text-white/80 hover:text-white rounded-full bg-black/60 hover:bg-black/80 border border-white/15 transition-colors"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}
    </div>
  );
};

// ─── Slash Command helpers ─────────────────────────────────────────────────────
const getCommandIcon = (command: string): LucideIcon => {
  if (command.startsWith("@ai-image") || command.startsWith("@ai image") || command.startsWith("@ai draw")) return ImageIcon;
  if (command.startsWith("@ai")) return Sparkles;
  if (command.startsWith("/clear")) return Trash2;
  if (command === "/media") return Film;
  if (command === "/recent" || command.startsWith("/recent ")) return Clock;
  if (command === "/rps") return Gamepad2;
  if (command === "/ttt") return Hash;
  if (command === "/chess") return Swords;
  if (command === "/leaderboard") return Trophy;
  if (command.startsWith("/kick") || command.startsWith("/ban")) return UserX;
  if (command.startsWith("/unban")) return UserCheck;
  if (command.startsWith("/mute")) return VolumeX;
  if (command.startsWith("/unmute")) return Volume2;
  if (command === "/backup") return HardDriveDownload;
  return Command;
};

const GLASS_CARD_STYLE = {
  background: "#0a0a0a",
  border: "1px solid rgba(255,255,255,0.16)",
} as const;

const GLASS_HEADER_STYLE = {
  background: "#121212",
  borderBottom: "1px solid rgba(255,255,255,0.1)",
} as const;

// ─── Slash Command Menu ───────────────────────────────────────────────────────
export const SlashCommandMenu = ({ filter, onSelect, isAdmin }: { filter: string; onSelect: (cmd: string) => void; isAdmin: boolean }) => {
  const allCmds = [...(isAdmin ? [...SLASH_COMMANDS, ...ADMIN_SLASH_COMMANDS] : SLASH_COMMANDS), ...AI_COMMANDS];
  const filtered = allCmds.filter((c) => c.command.startsWith(filter));
  if (filtered.length === 0) return null;
  return (
    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-[9999] w-[90%] max-w-sm rounded-2xl overflow-hidden shadow-2xl" style={GLASS_CARD_STYLE}>
      <div className="px-3.5 py-2 flex items-center gap-2" style={GLASS_HEADER_STYLE}>
        <Command className="w-3 h-3 text-white/75" />
        <p className="text-[10px] font-bold text-white/80 tracking-widest uppercase">Commands</p>
      </div>
      <div className="p-1 flex flex-col max-h-60 overflow-y-auto">
        {filtered.map((cmd) => {
          const Icon = getCommandIcon(cmd.command);
          return (
            <button
              key={cmd.command}
              onClick={() => onSelect(cmd.command)}
              className="w-full text-left px-3 py-2 rounded-xl flex items-center gap-3 text-xs transition-colors hover:bg-white/10"
            >
              <Icon className="w-3.5 h-3.5 shrink-0 text-white/60" />
              <span className="font-mono text-white font-medium">{cmd.command}</span>
              <span className="text-white/40 text-[10px] ml-auto truncate">{cmd.description}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// Category grouping for slash commands
const GAME_CMDS = new Set(["/rps", "/ttt", "/chess", "/leaderboard"]);
const CLEANUP_CMDS = new Set([
  "/clear", "/clear ", "/clear-images", "/clear-videos",
  "/clear-media", "/clear-files", "/clear-ai", "/media", "/recent ",
]);
const AI_CMDS = new Set(["@ai ", "@ai-image "]);
type SlashCategory = "ai" | "games" | "cleanup" | "admin";
const CATEGORY_META: Record<SlashCategory, { label: string; icon: LucideIcon; tint: string }> = {
  admin:   { label: "Admin",  icon: UserX,    tint: "text-white" },
  cleanup: { label: "Chat",   icon: Trash2,   tint: "text-white" },
  games:   { label: "Games",  icon: Gamepad2, tint: "text-white" },
  ai:      { label: "AI",     icon: Sparkles, tint: "text-white" },
};

const categorize = (cmd: string): SlashCategory => {
  if (AI_CMDS.has(cmd)) return "ai";
  if (GAME_CMDS.has(cmd)) return "games";
  if (CLEANUP_CMDS.has(cmd)) return "cleanup";
  return "admin";
};

export const SlashCommandPopup = ({ onSelect, isAdmin, onClose }: { onSelect: (cmd: string) => void; isAdmin: boolean; onClose: () => void }) => {
  const allCmds = useMemo(
    () => [...(isAdmin ? [...SLASH_COMMANDS, ...ADMIN_SLASH_COMMANDS] : SLASH_COMMANDS), ...AI_COMMANDS],
    [isAdmin]
  );
  const [visible, setVisible] = useState(false);
  const [activeCategory, setActiveCategory] = useState<SlashCategory | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleClose = () => {
    setVisible(false);
    setTimeout(onClose, 150);
  };

  const grouped = useMemo(() => {
    const g: Record<SlashCategory, typeof allCmds> = { ai: [], games: [], cleanup: [], admin: [] };
    for (const c of allCmds) g[categorize(c.command)].push(c);
    return g;
  }, [allCmds]);

  const categories = (Object.keys(CATEGORY_META) as SlashCategory[]).filter((k) => grouped[k].length > 0);
  const activeCmds = activeCategory ? grouped[activeCategory] : [];

  return (
    <>
      <div className="fixed inset-0 z-[9998]" onClick={handleClose} />
      <div
        className="absolute bottom-full right-0 mb-2 origin-bottom-right z-[9999]"
        style={{
          opacity: visible ? 1 : 0,
          transform: visible ? "scale(1) translateY(0)" : "scale(0.88) translateY(8px)",
          transition: "opacity 0.15s ease, transform 0.2s cubic-bezier(0.34,1.3,0.64,1)",
          pointerEvents: visible ? "auto" : "none",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rounded-2xl overflow-hidden shadow-2xl w-64 max-h-80 flex flex-col" style={GLASS_CARD_STYLE}>
          <div className="sticky top-0 px-3 py-2.5 flex items-center gap-2 shrink-0" style={GLASS_HEADER_STYLE}>
            {activeCategory ? (
              <button
                onClick={() => setActiveCategory(null)}
                className="p-0.5 -ml-1 rounded-lg hover:bg-white/10 text-white"
                aria-label="Back to categories"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            ) : (
              <Command className="w-3.5 h-3.5 text-white/75" />
            )}
            <p className="text-[11px] font-bold text-white tracking-wider uppercase">
              {activeCategory ? CATEGORY_META[activeCategory].label : "Commands"}
            </p>
          </div>

          {!activeCategory ? (
            <div className="p-2 grid grid-cols-2 gap-2">
              {categories.map((cat) => {
                const meta = CATEGORY_META[cat];
                const Icon = meta.icon;
                const isAiCat = cat === "ai";
                return (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className="flex flex-col items-center justify-center gap-1.5 py-3 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 transition-colors"
                  >
                    <Icon className={`w-5 h-5 ${meta.tint}`} />
                    <span className="text-[11px] font-semibold text-white/90">{meta.label}</span>
                    <span className="text-[9px] text-white/45">
                      {isAiCat ? "Coming soon" : `${grouped[cat].length} cmds`}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : activeCategory === "ai" ? (
            <div className="p-4 text-center space-y-2">
              <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center mx-auto text-white/75">
                <Sparkles className="w-4 h-4" />
              </div>
              <p className="text-xs font-semibold text-white">Syroo AI</p>
              <p className="text-[11px] text-white/50 leading-relaxed">
                AI replies and image generation are coming soon to Syroo.
              </p>
            </div>
          ) : (
            <div className="p-1.5 overflow-y-auto flex flex-col gap-0.5">
              {activeCmds.map((cmd) => {
                const Icon = getCommandIcon(cmd.command);
                return (
                  <button
                    key={cmd.command}
                    onClick={() => { onSelect(cmd.command); handleClose(); }}
                    className="w-full text-left px-3 py-2 rounded-xl flex items-center gap-3 text-xs transition-colors hover:bg-white/10"
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0 text-white/60" />
                    <span className="font-mono text-white font-medium">{cmd.command}</span>
                    <span className="text-white/40 text-[10px] ml-auto truncate">{cmd.description}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

// ─── Voice Message Player ─────────────────────────────────────────────────────
export const VoiceMessagePlayer = ({ url, isMine }: { url: string; isMine: boolean }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrentTime(audio.currentTime);
    const onMeta = () => setDuration(audio.duration);
    const onEnd = () => setIsPlaying(false);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("ended", onEnd);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("ended", onEnd);
    };
  }, []);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) audioRef.current.pause(); else audioRef.current.play();
    setIsPlaying((p) => !p);
  };

  const cycleSpeed = () => {
    const rates = [1, 1.5, 2];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const formatTime = (t: number) => {
    if (!isFinite(t) || isNaN(t)) return "0:00";
    return `${Math.floor(t / 60)}:${Math.floor(t % 60).toString().padStart(2, "0")}`;
  };

  const BAR_COUNT = 40;

  const waveformBars = useMemo(() => {
    let s = 0;
    for (let i = 0; i < url.length; i++) s = ((s * 31) + url.charCodeAt(i)) >>> 0;
    const lcg = (n: number) => (((n * 1664525) + 1013904223) >>> 0);
    return Array.from({ length: BAR_COUNT }, (_, i) => {
      s = lcg(s);
      const r = (s >>> 0) / 0xFFFFFFFF;
      const pos = i / (BAR_COUNT - 1);
      const envelope = 0.3 + 0.7 * Math.sin(pos * Math.PI);
      return Math.max(12, Math.round((20 + r * 65) * envelope + 8));
    });
  }, [url]);

  const progress = duration > 0 ? currentTime / duration : 0;
  const playheadIndex = Math.round(progress * (BAR_COUNT - 1));

  const handleWaveformClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audioRef.current.currentTime = ratio * duration;
  };

  return (
    <div className={`flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-2xl ${isMine ? "bg-black/10" : "bg-white/10"} w-[min(210px,56vw)] sm:w-[260px] max-w-full max-h-[68px] overflow-hidden`}>
      <audio ref={audioRef} src={url} preload="metadata" />

      <button
        onClick={togglePlay}
        className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-90 ${
          isMine ? "bg-black text-white hover:bg-black/85" : "bg-white text-black hover:bg-white/90"
        }`}
      >
        {isPlaying ? <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 ml-0.5" />}
      </button>

      <div className="flex-1 flex flex-col gap-1 min-w-0 overflow-hidden">
        <div
          className="relative flex items-end gap-[1.5px] h-7 sm:h-8 w-full cursor-pointer select-none overflow-hidden"
          onClick={handleWaveformClick}
        >
          {waveformBars.map((h, i) => {
            const isPlayed = i <= playheadIndex;
            const proximity = Math.abs(i - playheadIndex);
            const isNearPlayhead = isPlaying && proximity <= 4;
            return (
              <div
                key={i}
                className={[
                  "flex-1 min-w-[1.5px] max-w-[3px] rounded-full transition-colors duration-75",
                  isPlayed ? (isMine ? "bg-black" : "bg-white") : (isMine ? "bg-black/25" : "bg-white/25"),
                  isNearPlayhead ? "voice-waveform-bar" : "",
                ].join(" ")}
                style={{
                  height: `${h}%`,
                  transformOrigin: "bottom",
                  animationDuration: isNearPlayhead ? `${0.38 + proximity * 0.07}s` : undefined,
                }}
              />
            );
          })}

          {duration > 0 && (
            <div
              className={`absolute bottom-[28%] w-2 h-2 rounded-full pointer-events-none ${isMine ? "bg-black" : "bg-white"}`}
              style={{
                left: `calc(${progress * 100}% - 4px)`,
                transition: "left 0.1s linear",
              }}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-1">
          <span className={`text-[10px] tabular-nums ${isMine ? "text-black/75" : "text-white/80"}`}>
            {formatTime(currentTime)}
          </span>
          <button
            onClick={(e) => { e.stopPropagation(); cycleSpeed(); }}
            className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md transition-all ${
              isMine ? "text-black bg-black/10 hover:bg-black/20" : "text-white bg-white/10 hover:bg-white/20"
            }`}
          >
            {playbackRate}×
          </button>
          <span className={`text-[10px] tabular-nums ${isMine ? "text-black/60" : "text-white/60"}`}>
            {formatTime(duration)}
          </span>
        </div>
      </div>
    </div>
  );
};

// ─── File Message Bubble ──────────────────────────────────────────────────────
export const getFileIcon = (fileType: string) => {
  switch (fileType) {
    case "pdf": return <FileText className="w-7 h-7 text-current opacity-85" />;
    case "doc": return <FileText className="w-7 h-7 text-current opacity-85" />;
    case "xls": return <FileSpreadsheet className="w-7 h-7 text-current opacity-85" />;
    case "ppt": return <FileText className="w-7 h-7 text-current opacity-85" />;
    case "zip": return <FileArchive className="w-7 h-7 text-current opacity-85" />;
    case "html": return <FileCode className="w-7 h-7 text-current opacity-85" />;
    case "txt": return <FileText className="w-7 h-7 text-current opacity-85" />;
    case "code": return <FileCode className="w-7 h-7 text-current opacity-85" />;
    default: return <FileIcon className="w-7 h-7 text-current opacity-85" />;
  }
};

export const getFileTypeLabel = (fileType: string) => {
  switch (fileType) {
    case "pdf": return "PDF";
    case "doc": return "Document";
    case "xls": return "Spreadsheet";
    case "ppt": return "Presentation";
    case "zip": return "Archive";
    case "html": return "HTML";
    case "txt": return "Text";
    case "code": return "Code";
    default: return "File";
  }
};

export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

interface FileMessageBubbleProps {
  url: string;
  fileType: string;
  fileName?: string;
  fileSize?: number;
  isMine: boolean;
}

export const FileMessageBubble = ({ url, fileType, fileName, fileSize, isMine }: FileMessageBubbleProps) => {
  let displayName = `file.${fileType}`;
  let displaySize: number | undefined = fileSize;
  if (fileName) {
    if (fileName.includes("|")) {
      const [name, sizeStr] = fileName.split("|");
      displayName = name || displayName;
      displaySize = parseInt(sizeStr, 10) || undefined;
    } else {
      displayName = fileName;
    }
  }

  const [dlState, setDlState] = useState<"idle" | "fetching" | "done" | "error">("idle");
  const [dlProgress, setDlProgress] = useState(0);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (dlState === "fetching") return;
    setDlState("fetching");
    setDlProgress(0);
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", url, true);
        xhr.responseType = "blob";
        xhr.onprogress = (ev) => {
          if (ev.lengthComputable) setDlProgress(Math.round((ev.loaded / ev.total) * 100));
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response as Blob);
          else reject(new Error(`HTTP ${xhr.status}`));
        };
        xhr.onerror = () => reject(new Error("Network error"));
        xhr.send();
      });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = displayName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      setDlState("done");
      setTimeout(() => setDlState("idle"), 3000);
    } catch {
      setDlState("error");
      setTimeout(() => setDlState("idle"), 3000);
    }
  };

  return (
    <div
      className={`w-[min(220px,60vw)] sm:w-64 max-w-full rounded-2xl px-3.5 sm:px-4 py-3 cursor-pointer transition-all hover:opacity-95 ${
        isMine
          ? "rounded-br-md bg-white text-black border border-white/20"
          : "rounded-bl-md bg-[#111111] text-white border border-white/15"
      }`}
      onClick={handleDownload}
    >
      <div className="flex items-center gap-3">
        <div className={`shrink-0 p-2 rounded-xl ${isMine ? "bg-black/10" : "bg-white/10"}`}>
          {dlState === "fetching" ? (
            <div className="w-7 h-7 flex items-center justify-center">
              <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="31.4" strokeDashoffset="10" strokeLinecap="round" />
              </svg>
            </div>
          ) : dlState === "done" ? (
            <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          ) : dlState === "error" ? (
            <svg className="w-7 h-7 text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          ) : (
            getFileIcon(fileType)
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate" title={displayName}>{displayName}</p>
          <p className={`text-xs mt-0.5 flex items-center gap-1 flex-wrap ${isMine ? "text-black/60" : "text-white/60"}`}>
            {dlState === "fetching" ? (
              <span>Downloading{dlProgress > 0 ? ` ${dlProgress}%` : "…"}</span>
            ) : dlState === "done" ? (
              <span>Downloaded ✓</span>
            ) : dlState === "error" ? (
              <span className="text-red-500">Failed — tap to retry</span>
            ) : (
              <>
                <span>{getFileTypeLabel(fileType)}</span>
                {displaySize ? <span>• {formatFileSize(displaySize)}</span> : null}
              </>
            )}
          </p>
          {dlState === "fetching" && dlProgress > 0 && (
            <div className={`mt-1.5 w-full h-1 rounded-full overflow-hidden ${isMine ? "bg-black/15" : "bg-white/15"}`}>
              <div className={`h-full rounded-full transition-all duration-150 ${isMine ? "bg-black" : "bg-white"}`} style={{ width: `${dlProgress}%` }} />
            </div>
          )}
        </div>
        <div className="shrink-0 opacity-60">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </div>
      </div>
    </div>
  );
};
