export const getInitials = (name?: string | null): string => {
  const cleaned = (name || "").trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
};

export const EMOJI_RAIN_TRIGGERS: Record<string, string> = {
  "🗿": "🗿", "🙌": "🙌", "😭": "😭", "😁": "😁", "🤣": "🤣",
  "😅": "😅", "🙏": "🙏", "🛐": "🛐", "🌚": "🌚", "💸": "💸",
  "💀": "💀", "😎": "😎", "👹": "👹", "🧐": "🧐", "🤓": "🤓",
  "😏": "😏", "😔": "😔", "👍": "👍", "🔥": "🔥", "❤️": "❤️",
  "💯": "💯", "🎉": "🎉",
};

export const MEME_TRIGGERS = [
  "gadhi", "pagal aurat", "abbe chal", "hatt",
  "gadhe", "shut up", "nikal", "oyeeee",
  "potty", "haggu", "wewe", "motki",
];

export const ADMIN_SLASH_COMMANDS = [
  { command: "/mute @", description: "Mute a member (e.g. /mute @username)" },
  { command: "/unmute @", description: "Unmute a member (e.g. /unmute @username)" },
  { command: "/kick @", description: "Kick a member from chat (e.g. /kick @username)" },
  { command: "/ban @", description: "Ban a member from chat (e.g. /ban @username)" },
  { command: "/unban @", description: "Unban a member (e.g. /unban @username)" },
];

export const AI_COMMANDS = [
  { command: "@ai ", description: "Syroo AI assistant — Coming soon" },
  { command: "@ai-image ", description: "Syroo AI image generator — Coming soon" },
];

export const SLASH_COMMANDS = [
  { command: "/clear", description: "Clear all messages" },
  { command: "/clear ", description: "Clear N oldest messages (e.g. /clear 50)" },
  { command: "/clear-images", description: "Clear all images" },
  { command: "/clear-videos", description: "Clear all videos" },
  { command: "/clear-media", description: "Clear all images and videos" },
  { command: "/clear-files", description: "Delete all shared files from chat & storage" },
  { command: "/clear-ai", description: "Clear AI replies and @ai mentions" },
  { command: "/media", description: "Clear games and leaderboard from chat" },
  { command: "/recent ", description: "Delete N most recent messages (e.g. /recent 10)" },
  { command: "/rps", description: "Play Rock Paper Scissors" },
  { command: "/ttt", description: "Play Tic-Tac-Toe" },
  { command: "/chess", description: "Play Chess" },
  { command: "/leaderboard", description: "Show game leaderboard" },
];

export const QUICK_EMOJIS = ["❤️", "😂", "😮", "😢", "🔥", "👍"];

export const EMOJI_REGEX = /^(?:\p{Emoji_Presentation}|\p{Emoji}\uFE0F){1,3}$/u;
export const URL_REGEX = /(https?:\/\/[^\s]+)/g;
export const URL_TEST = /https?:\/\/[^\s]+/;
export const INLINE_INVISIBLE_REGEX = /\|\|([^|]+)\|\|/;
