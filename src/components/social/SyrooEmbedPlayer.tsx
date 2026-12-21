import { isAllowedEmbedUrl } from "@/lib/social/curatedReelsHelpers";

export function SyrooBrandAvatar({ size = "sm" }: { size?: "xs" | "sm" }) {
  const dims = size === "xs" ? "w-6 h-6 text-[10px]" : "w-8 h-8 text-xs";
  return (
    <div
      aria-hidden="true"
      className={`${dims} rounded-full bg-white text-black font-syne font-bold flex items-center justify-center shrink-0 select-none`}
    >
      S
    </div>
  );
}

interface SyrooEmbedPlayerProps {
  url: string;
  title?: string;
  className?: string;
}

/**
 * Clean sandboxed iframe player for curated reel URLs.
 * Validates against strict Instagram/YouTube embed allowlists before rendering.
 * Omits unsupported iframe features (like web-share) to prevent browser warnings.
 */
export function SyrooEmbedPlayer({ url, title = "Syroo Reel", className = "" }: SyrooEmbedPlayerProps) {
  if (!isAllowedEmbedUrl(url)) return null;

  return (
    <iframe
      src={url}
      title={title}
      loading="lazy"
      referrerPolicy="strict-origin-when-cross-origin"
      allow="encrypted-media; picture-in-picture; fullscreen; autoplay"
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
      className={`w-full h-full border-0 bg-black ${className}`}
    />
  );
}
