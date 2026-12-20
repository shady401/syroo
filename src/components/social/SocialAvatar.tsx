import { useState } from "react";
import type { UserProfile } from "@/components/chat/types";

interface SocialAvatarProps {
  profile?: UserProfile | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  storyState?: "none" | "unseen" | "seen";
  className?: string;
}

const SIZE_MAP = {
  xs: { outer: "w-7 h-7", inner: "text-[10px]", ring: "p-[1.5px]" },
  sm: { outer: "w-9 h-9", inner: "text-xs", ring: "p-[2px]" },
  md: { outer: "w-11 h-11", inner: "text-sm", ring: "p-[2px]" },
  lg: { outer: "w-16 h-16", inner: "text-lg", ring: "p-[2.5px]" },
  xl: { outer: "w-24 h-24 md:w-28 md:h-28", inner: "text-2xl", ring: "p-[3px]" },
};

const BG_PALETTES = [
  "from-zinc-700 to-zinc-900",
  "from-stone-700 to-neutral-900",
  "from-slate-700 to-zinc-900",
  "from-neutral-600 to-stone-900",
];

function getInitials(profile?: UserProfile | null): string {
  const source = profile?.full_name || profile?.username || "?";
  const parts = source.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export function SocialAvatar({
  profile,
  size = "sm",
  storyState = "none",
  className = "",
}: SocialAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const cfg = SIZE_MAP[size];
  const paletteIdx =
    ((profile?.username || "a").charCodeAt(0) + (profile?.id || "0").charCodeAt(0)) %
    BG_PALETTES.length;

  const ringClass =
    storyState === "unseen"
      ? `bg-gradient-to-tr from-amber-500 via-rose-500 to-fuchsia-600 ${cfg.ring}`
      : storyState === "seen"
      ? `bg-white/20 ${cfg.ring}`
      : "";

  const content =
    profile?.avatar_url && !imgFailed ? (
      <img
        src={profile.avatar_url}
        alt={profile.full_name || profile.username}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full rounded-full object-cover bg-zinc-900"
      />
    ) : (
      <div
        className={`w-full h-full rounded-full bg-gradient-to-br ${BG_PALETTES[paletteIdx]} flex items-center justify-center font-semibold text-white/90 select-none ${cfg.inner}`}
      >
        {getInitials(profile)}
      </div>
    );

  if (storyState === "none") {
    return (
      <div className={`${cfg.outer} rounded-full shrink-0 overflow-hidden ${className}`}>
        {content}
      </div>
    );
  }

  return (
    <div className={`${cfg.outer} rounded-full shrink-0 ${ringClass} ${className}`}>
      <div className="w-full h-full rounded-full bg-[#050505] p-[2px] overflow-hidden">
        {content}
      </div>
    </div>
  );
}
