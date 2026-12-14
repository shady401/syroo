// Vercel Serverless Function — POST /api/discord-backup
// Backs up global chat messages, images, GIFs, videos, voice/MP3 audio, and files
// to Discord via server-side webhooks (webhook URLs never ship to the browser).
//
// Env vars on Vercel (Server-side only — never prefix with VITE_):
//   DISCORD_WEBHOOK_URL        = main Discord webhook (receives all messages + media)
//   DISCORD_IMAGES_WEBHOOK_URL = separate channel webhook for images/GIFs/stickers
//   DISCORD_VIDEOS_WEBHOOK_URL = separate channel webhook for videos
//   DISCORD_AUDIO_WEBHOOK_URL  = separate channel webhook for voice messages & MP3/audio
//                                (also accepts DISCORD_VOICE_WEBHOOK_URL as an alias)
//   DISCORD_FILES_WEBHOOK_URL  = separate channel webhook for PDFs, ZIPs & other files
//
// Modes:
//   mode: "message" (default) — backs up a single chat message with native file attachment
//   mode: "archive"           — relays a formatted archive/summary embed (admin backup)

import { verifySupabaseUser } from "./_verifyUser.js";

export const config = { runtime: "nodejs" };

const DISCORD_MAX_BYTES = 24 * 1024 * 1024; // 24 MB safe ceiling under Discord's 25 MB limit

interface MessageBackupBody {
  mode?: "message";
  sender?: string;
  sender_username?: string;
  sender_avatar?: string | null;
  content?: string | null;
  image_url?: string | null;
  file_type?: string | null;
  reply_to_content?: string | null;
  reply_to_sender?: string | null;
  timestamp?: string;
}

interface ArchiveBackupBody {
  mode: "archive";
  content?: string;
  username?: string;
  avatar_url?: string;
  embeds?: unknown[];
}

function isAllowedDiscordWebhook(rawUrl: string | undefined): rawUrl is string {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    const validHost =
      host === "discord.com" ||
      host === "discordapp.com" ||
      host === "canary.discord.com" ||
      host === "ptb.discord.com";
    return validHost && parsed.pathname.startsWith("/api/webhooks/");
  } catch {
    return false;
  }
}

function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();

    // Block loopback / private / link-local IP literals
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }

    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
    if (supabaseUrl) {
      try {
        const supaHost = new URL(supabaseUrl).hostname.toLowerCase();
        if (host === supaHost) return true;
      } catch {
        // ignore invalid env
      }
    }

    // Allow Supabase Storage hosts and GIPHY public media CDNs
    if (host.endsWith(".supabase.co")) return true;
    if (host === "giphy.com" || host.endsWith(".giphy.com")) return true;
    return false;
  } catch {
    return false;
  }
}

type MediaCategory = "image" | "video" | "audio" | "file";

function detectMediaCategory(url: string, ft: string | null | undefined): MediaCategory {
  const t = (ft || "").toLowerCase();
  if (t === "audio" || t === "voice") return "audio";
  if (t === "video") return "video";
  if (["image", "gif", "sticker", "spoiler", "ai-image"].includes(t)) return "image";

  const clean = url.toLowerCase().split("?")[0];
  if (/\.(mp3|wav|ogg|m4a|aac|flac|opus)$/.test(clean)) return "audio";
  if (/\.(mp4|mov|avi|mkv|webm)$/.test(clean)) return "video";
  if (/\.(png|jpg|jpeg|gif|webp|avif)$/.test(clean)) return "image";
  return "file";
}

function guessContentType(url: string, ft: string | null | undefined): string {
  const clean = url.toLowerCase().split("?")[0];
  const t = (ft || "").toLowerCase();

  if (clean.endsWith(".webm") && (t === "audio" || t === "voice")) return "audio/webm";
  if (clean.endsWith(".mp3")) return "audio/mpeg";
  if (clean.endsWith(".wav")) return "audio/wav";
  if (clean.endsWith(".ogg")) return "audio/ogg";
  if (clean.endsWith(".m4a")) return "audio/mp4";
  if (clean.endsWith(".aac")) return "audio/aac";
  if (clean.endsWith(".flac")) return "audio/flac";
  if (clean.endsWith(".opus")) return "audio/opus";
  if (clean.endsWith(".mp4")) return "video/mp4";
  if (clean.endsWith(".webm")) return "video/webm";
  if (clean.endsWith(".mov")) return "video/quicktime";
  if (clean.endsWith(".gif")) return "image/gif";
  if (clean.endsWith(".png")) return "image/png";
  if (clean.endsWith(".jpg") || clean.endsWith(".jpeg")) return "image/jpeg";
  if (clean.endsWith(".webp")) return "image/webp";
  if (clean.endsWith(".pdf")) return "application/pdf";

  if (t === "audio" || t === "voice") return "audio/mpeg";
  if (t === "video") return "video/mp4";
  if (t === "gif") return "image/gif";
  if (t === "image" || t === "sticker" || t === "spoiler" || t === "ai-image") return "image/png";
  return "application/octet-stream";
}

function guessFilename(url: string, ft: string | null | undefined): string {
  const seg = decodeURIComponent(url.split("?")[0].split("/").pop() || "attachment");
  const safe = seg.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (safe.includes(".")) return safe;
  const extMap: Record<string, string> = {
    video: "mp4",
    audio: "mp3",
    voice: "mp3",
    gif: "gif",
    image: "png",
    sticker: "png",
    spoiler: "png",
    "ai-image": "png",
    pdf: "pdf",
  };
  return `${safe}.${extMap[(ft || "").toLowerCase()] || "bin"}`;
}

async function postJsonToDiscord(webhookUrl: string, body: Record<string, unknown>): Promise<boolean> {
  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (res.status === 429) {
    const data = (await res.json().catch(() => ({ retry_after: 1 }))) as { retry_after?: number };
    await new Promise((r) => setTimeout(r, Math.min(Number(data?.retry_after ?? 1) * 1000 + 250, 5000)));
    const retry = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
    return retry.ok;
  }
  return res.ok;
}

async function postAttachmentToDiscord(
  webhookUrl: string,
  payload: Record<string, unknown>,
  bytes: ArrayBuffer,
  filename: string,
  contentType: string,
): Promise<boolean> {
  const buildForm = () => {
    const form = new FormData();
    form.append("payload_json", JSON.stringify(payload));
    form.append("files[0]", new Blob([bytes], { type: contentType }), filename);
    return form;
  };

  const res = await fetch(webhookUrl, {
    method: "POST",
    body: buildForm(),
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 429) {
    const data = (await res.json().catch(() => ({ retry_after: 1 }))) as { retry_after?: number };
    await new Promise((r) => setTimeout(r, Math.min(Number(data?.retry_after ?? 1) * 1000 + 250, 5000)));
    const retry = await fetch(webhookUrl, {
      method: "POST",
      body: buildForm(),
      signal: AbortSignal.timeout(20000),
    });
    return retry.ok;
  }
  return res.ok;
}

function getTargetWebhooks(mediaUrl: string | null | undefined, fileType: string | null | undefined): string[] {
  const targets: string[] = [];
  const add = (url: string | undefined) => {
    const trimmed = url?.trim();
    if (isAllowedDiscordWebhook(trimmed) && !targets.includes(trimmed)) {
      targets.push(trimmed);
    }
  };

  // Primary channel receives all messages + media
  add(process.env.DISCORD_WEBHOOK_URL);

  if (!mediaUrl) return targets;

  // Separate dedicated channel by media category
  const category = detectMediaCategory(mediaUrl, fileType);
  if (category === "image") {
    add(process.env.DISCORD_IMAGES_WEBHOOK_URL);
  } else if (category === "video") {
    add(process.env.DISCORD_VIDEOS_WEBHOOK_URL);
  } else if (category === "audio") {
    add(process.env.DISCORD_AUDIO_WEBHOOK_URL || process.env.DISCORD_VOICE_WEBHOOK_URL);
  } else {
    add(process.env.DISCORD_FILES_WEBHOOK_URL);
  }

  return targets;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const user = await verifySupabaseUser(req.headers?.authorization ?? "");
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  let body: MessageBackupBody | ArchiveBackupBody;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body ?? {});
  } catch {
    res.status(400).json({ error: "Invalid JSON body" });
    return;
  }

  try {
    // ── Archive / summary relay mode ───────────────────────────────────────
    if (body.mode === "archive") {
      const mainWebhook = process.env.DISCORD_WEBHOOK_URL?.trim();
      if (!isAllowedDiscordWebhook(mainWebhook)) {
        res.status(200).json({ ok: false, skipped: true, reason: "DISCORD_WEBHOOK_URL not configured" });
        return;
      }
      const safePayload = {
        content: typeof body.content === "string" ? body.content.slice(0, 1900) : undefined,
        username: typeof body.username === "string" ? body.username.slice(0, 80) : "Syroo Backup",
        avatar_url: typeof body.avatar_url === "string" && body.avatar_url.startsWith("https://") ? body.avatar_url : undefined,
        embeds: Array.isArray(body.embeds) ? body.embeds.slice(0, 10) : undefined,
        allowed_mentions: { parse: [] as string[] },
      };
      const ok = await postJsonToDiscord(mainWebhook, safePayload);
      res.status(200).json({ ok, mode: "archive" });
      return;
    }

    // ── Single real-time message & media backup mode ───────────────────────
    const msg = body as MessageBackupBody;
    const webhooks = getTargetWebhooks(msg.image_url, msg.file_type);
    if (webhooks.length === 0) {
      res.status(200).json({ ok: false, skipped: true, reason: "No Discord backup webhook configured" });
      return;
    }

    const senderLabel = (msg.sender || "User").toString().slice(0, 80);
    const avatarUrl = typeof msg.sender_avatar === "string" && msg.sender_avatar.startsWith("https://") ? msg.sender_avatar : undefined;

    const lines: string[] = [];
    if (msg.reply_to_sender || msg.reply_to_content) {
      const who = (msg.reply_to_sender || "member").slice(0, 60);
      const snippet = (msg.reply_to_content || "").slice(0, 120);
      lines.push(`> Replying to **${who}**${snippet ? `: ${snippet}` : ""}`);
    }
    if (msg.content) {
      lines.push(msg.content);
    }
    const contentText = lines.join("\n").slice(0, 1900) || undefined;

    // Media message: fetch binary safely and upload as native Discord attachment
    if (msg.image_url) {
      if (!isAllowedMediaUrl(msg.image_url)) {
        res.status(400).json({ ok: false, error: "Media URL host is not allowed" });
        return;
      }

      let bytes: ArrayBuffer | null = null;
      let contentType = guessContentType(msg.image_url, msg.file_type);
      const filename = guessFilename(msg.image_url, msg.file_type);
      const category = detectMediaCategory(msg.image_url, msg.file_type);
      let fallbackReason = "";

      try {
        const mediaRes = await fetch(msg.image_url, { signal: AbortSignal.timeout(15000) });
        if (!mediaRes.ok) {
          fallbackReason = `HTTP ${mediaRes.status}`;
        } else {
          const buf = await mediaRes.arrayBuffer();
          if (buf.byteLength > DISCORD_MAX_BYTES) {
            fallbackReason = "file exceeds Discord 25 MB upload limit";
          } else {
            bytes = buf;
            const headerCt = mediaRes.headers.get("content-type");
            // Keep audio MIME type for voice notes even if storage serves generic octet-stream or video/webm
            if (headerCt && !(category === "audio" && !headerCt.startsWith("audio/"))) {
              contentType = headerCt;
            }
          }
        }
      } catch {
        fallbackReason = "could not fetch media binary";
      }

      const results = await Promise.all(
        webhooks.map(async (wh) => {
          if (bytes) {
            const attached = await postAttachmentToDiscord(
              wh,
              {
                username: senderLabel,
                avatar_url: avatarUrl,
                content: contentText,
                allowed_mentions: { parse: [] as string[] },
              },
              bytes,
              filename,
              contentType,
            );
            if (attached) return true;
          }
          // Link fallback so the backup never silently drops media
          const fallbackContent = `${contentText ? contentText + "\n" : ""}${msg.image_url}${fallbackReason ? `\n_(${fallbackReason})_` : ""}`.slice(0, 1900);
          return postJsonToDiscord(wh, {
            username: senderLabel,
            avatar_url: avatarUrl,
            content: fallbackContent,
            allowed_mentions: { parse: [] as string[] },
          });
        }),
      );

      res.status(200).json({
        ok: results.every(Boolean),
        mode: bytes ? "attachment" : "link-fallback",
        category,
        channels: webhooks.length,
      });
      return;
    }

    // Text-only message
    const results = await Promise.all(
      webhooks.map((wh) =>
        postJsonToDiscord(wh, {
          username: senderLabel,
          avatar_url: avatarUrl,
          content: contentText ?? "*(empty message)*",
          allowed_mentions: { parse: [] as string[] },
        }),
      ),
    );
    res.status(200).json({ ok: results.every(Boolean), mode: "text", channels: webhooks.length });
  } catch (err) {
    console.error("[discord-backup]", err);
    res.status(500).json({ ok: false, error: "Backup failed" });
  }
}
