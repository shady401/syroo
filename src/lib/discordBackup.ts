// ─── Discord Backup Utility for Dyno Global Chat ─────────────────────────────
// Calls the Vercel serverless endpoint /api/discord-backup with the user's
// verified Supabase access token so Discord webhook URLs remain server-only.
import type { Database as DB } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";

type Message = DB["public"]["Tables"]["messages"]["Row"];
type Reaction = DB["public"]["Tables"]["message_reactions"]["Row"];

export interface UserProfileInfo {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
}

const COLOR = {
  text: 0xffffff,
  image: 0xe5e5e5,
  video: 0xd4d4d4,
  audio: 0xa3a3a3,
  file: 0x737373,
  game: 0xf5f5f5,
  hidden: 0x525252,
  header: 0x171717,
  done: 0xffffff,
  empty: 0x262626,
};

const tsLong = (iso: string) => `<t:${Math.floor(new Date(iso).getTime() / 1000)}:F>`;
const tsShort = (iso: string) => `<t:${Math.floor(new Date(iso).getTime() / 1000)}:t>`;
const trunc = (s: string, max = 900) => (s.length > max ? s.slice(0, max) + "…" : s);
const esc = (s: string) => s.replace(/([*_`~>|\\])/g, "\\$1");

const FILE_LABEL: Record<string, string> = {
  image: "Image",
  gif: "GIF",
  sticker: "Sticker",
  video: "Video",
  audio: "Audio",
  pdf: "PDF",
  doc: "Document",
  xls: "Spreadsheet",
  ppt: "Presentation",
  zip: "Archive",
  html: "HTML",
  txt: "Text",
  code: "Code",
  file: "File",
  text: "Message",
};

const resolveFileType = (msg: Message): string => {
  if (msg.file_type) return msg.file_type;
  if (!msg.image_url) return "text";
  const u = msg.image_url.toLowerCase();
  if (/\.(mp4|webm|mov|avi)/.test(u)) return "video";
  if (/\.(mp3|wav|ogg|m4a|aac|flac|opus)/.test(u)) return "audio";
  if (/\.pdf$/.test(u)) return "pdf";
  if (/\.(doc|docx)$/.test(u)) return "doc";
  if (/\.(xls|xlsx|csv)$/.test(u)) return "xls";
  if (/\.(ppt|pptx)$/.test(u)) return "ppt";
  if (/\.(zip|rar|7z|tar|gz)$/.test(u)) return "zip";
  if (/\.(html|htm)$/.test(u)) return "html";
  if (/\.txt$/.test(u)) return "txt";
  if (/\.(js|ts|jsx|tsx|json|css|py|java|cpp|c|go|rs|php)$/.test(u)) return "code";
  return "image";
};

const isGameMsg = (c: string | null) => !!c?.startsWith("__GAME__:");
const isLboardMsg = (c: string | null) => c === "__LEADERBOARD__";
const isHiddenMsg = (c: string | null) => !!c?.startsWith("||") && !!c?.endsWith("||") && (c?.length ?? 0) > 4;

async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token ?? null;
}

/**
 * Fire-and-forget real-time backup for a single message (text, image, GIF, video, audio, or file).
 */
export async function backupSingleMessageToDiscord(params: {
  sender: string;
  senderUsername?: string;
  senderAvatar?: string | null;
  content: string | null;
  image_url: string | null;
  file_type: string | null;
  reply_to_content?: string | null;
  reply_to_sender?: string | null;
  timestamp: string;
}): Promise<boolean> {
  try {
    const token = await getAccessToken();
    if (!token) return false;
    const res = await fetch("/api/discord-backup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        mode: "message",
        sender: params.sender,
        sender_username: params.senderUsername,
        sender_avatar: params.senderAvatar ?? null,
        content: params.content,
        image_url: params.image_url,
        file_type: params.file_type,
        reply_to_content: params.reply_to_content ?? null,
        reply_to_sender: params.reply_to_sender ?? null,
        timestamp: params.timestamp,
      }),
    });
    const data = await res.json().catch(() => ({}));
    return !!data?.ok;
  } catch {
    return false;
  }
}

async function postArchivePayload(token: string, payload: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await fetch("/api/discord-backup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mode: "archive", ...payload }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return false;
    await new Promise((r) => setTimeout(r, 350));
    return true;
  } catch {
    return false;
  }
}

export interface BackupOptions {
  trigger: string;
  clearedBy: string;
  messageFilter?: (msg: Message) => boolean;
  messages: Message[];
  reactions: Reaction[];
  profiles: Record<string, UserProfileInfo>;
  onProgress?: (percent: number, label: string) => void;
}

/**
 * Full global chat archive backup to Discord (messages, images, videos, audio, and files).
 */
export async function backupToDiscord(opts: BackupOptions): Promise<boolean> {
  const { trigger, clearedBy, messageFilter, messages, reactions, profiles, onProgress } = opts;
  const prog = (pct: number, label: string) => onProgress?.(Math.round(pct), label);

  const token = await getAccessToken();
  if (!token) return false;

  prog(0, "Preparing backup…");
  const toBackup = messageFilter ? messages.filter(messageFilter) : [...messages];

  if (toBackup.length === 0) {
    prog(60, "No matching messages…");
    const ok = await postArchivePayload(token, {
      username: "Syroo Backup",
      embeds: [
        {
          title: "Syroo Chat Backup — Empty",
          description: `**${esc(clearedBy)}** ran \`${trigger}\`, with 0 matching messages.`,
          color: COLOR.empty,
          timestamp: new Date().toISOString(),
        },
      ],
    });
    prog(100, ok ? "Done" : "Webhook not configured");
    return ok;
  }

  const sorted = [...toBackup].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  const total = sorted.length;

  const stats = {
    total,
    text: sorted.filter((m) => !m.image_url && m.content && !m.content.startsWith("__") && !isHiddenMsg(m.content)).length,
    images: sorted.filter((m) => ["image", "gif", "sticker", "spoiler", "ai-image"].includes(resolveFileType(m))).length,
    videos: sorted.filter((m) => resolveFileType(m) === "video").length,
    audio: sorted.filter((m) => resolveFileType(m) === "audio").length,
    files: sorted.filter((m) => ["pdf", "doc", "xls", "ppt", "zip", "html", "txt", "code", "file"].includes(resolveFileType(m))).length,
    games: sorted.filter((m) => isGameMsg(m.content) || isLboardMsg(m.content)).length,
  };

  prog(5, "Sending archive summary…");
  const headerOk = await postArchivePayload(token, {
    username: "Syroo Backup",
    embeds: [
      {
        title: "Syroo Chat Archive",
        description: [
          `**Triggered by:** ${esc(clearedBy)}`,
          `**Action:** \`${trigger}\``,
          `**Archived at:** ${tsLong(new Date().toISOString())}`,
          `**Range:** ${tsShort(sorted[0].created_at)} → ${tsShort(sorted[total - 1].created_at)}`,
          "",
          "```",
          `Text messages : ${stats.text}`,
          `Images / GIFs : ${stats.images}`,
          `Videos        : ${stats.videos}`,
          `Voice / Audio : ${stats.audio}`,
          `Files / Docs  : ${stats.files}`,
          `Games         : ${stats.games}`,
          `TOTAL         : ${stats.total}`,
          "```",
        ].join("\n"),
        color: COLOR.header,
        timestamp: new Date().toISOString(),
        footer: { text: "Syroo Chat · Vercel Serverless Backup" },
      },
    ],
  });

  if (!headerOk) {
    prog(100, "Webhook not configured");
    return false;
  }

  let allOk = true;
  for (let i = 0; i < total; i++) {
    const msg = sorted[i];
    const profile = profiles[msg.sender_id];
    const senderName = profile ? `${profile.full_name} (@${profile.username})` : msg.sender_id.slice(0, 8);
    const ft = resolveFileType(msg);

    prog(10 + Math.round((i / total) * 82), `Backing up ${i + 1} / ${total}…`);

    // Media messages are uploaded as native attachments via message mode
    if (msg.image_url) {
      const ok = await backupSingleMessageToDiscord({
        sender: senderName,
        senderUsername: profile?.username,
        senderAvatar: profile?.avatar_url ?? null,
        content: msg.content && !msg.content.startsWith("__GROUP__:") ? msg.content : null,
        image_url: msg.image_url,
        file_type: ft,
        timestamp: msg.created_at,
      });
      if (!ok) allOk = false;
      await new Promise((r) => setTimeout(r, 350));
      continue;
    }

    const rxns = reactions.filter((r) => r.message_id === msg.id);
    const lines: string[] = [];
    if (isGameMsg(msg.content)) {
      lines.push(`Game started: **${msg.content!.replace("__GAME__:", "").toUpperCase()}**`);
    } else if (isLboardMsg(msg.content)) {
      lines.push("Leaderboard posted");
    } else if (isHiddenMsg(msg.content)) {
      lines.push(`*Hidden:* ||${trunc(esc(msg.content!.slice(2, -2)), 800)}||`);
    } else if (msg.content) {
      lines.push(trunc(esc(msg.content), 900));
    }

    if (rxns.length > 0) {
      const grouped: Record<string, string[]> = {};
      for (const r of rxns) {
        if (!grouped[r.emoji]) grouped[r.emoji] = [];
        grouped[r.emoji].push(profiles[r.user_id]?.username ?? r.user_id.slice(0, 8));
      }
      lines.push(
        "\n" +
          Object.entries(grouped)
            .map(([e, names]) => `${e} ${names.join(", ")}`)
            .join(" · "),
      );
    }

    const ok = await postArchivePayload(token, {
      username: senderName,
      avatar_url: profile?.avatar_url ?? undefined,
      embeds: [
        {
          description: lines.join("\n") || "*(empty)*",
          color: COLOR[ft as keyof typeof COLOR] ?? COLOR.text,
          footer: { text: `${FILE_LABEL[ft] ?? "Message"} · ${i + 1}/${total}` },
          timestamp: msg.created_at,
        },
      ],
    });
    if (!ok) allOk = false;
  }

  prog(96, "Finalizing archive…");
  await postArchivePayload(token, {
    username: "Syroo Backup",
    embeds: [
      {
        description: `Archive complete — **${total}** items backed up by **${esc(clearedBy)}** (\`${trigger}\`).`,
        color: COLOR.done,
        timestamp: new Date().toISOString(),
        footer: { text: "Syroo Chat" },
      },
    ],
  });

  prog(100, "Backup complete");
  return allOk;
}
