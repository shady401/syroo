export interface AvatarStyleOption {
  id: string;
  label: string;
}

export interface SuggestedAvatar {
  url: string;
  style: string;
  label: string;
  seed: string;
}

export const AVATAR_STYLES: AvatarStyleOption[] = [
  { id: "bottts-neutral", label: "Robots" },
  { id: "adventurer-neutral", label: "Adventurer" },
  { id: "thumbs", label: "Thumbs" },
  { id: "notionists-neutral", label: "Sketch" },
  { id: "shapes", label: "Shapes" },
  { id: "fun-emoji", label: "Emoji" },
  { id: "lorelei-neutral", label: "Portrait" },
  { id: "pixel-art-neutral", label: "Pixel" },
  { id: "avataaars-neutral", label: "Cartoon" },
  { id: "identicon", label: "Geometric" },
];

const CURATED_SEEDS = [
  "nova",
  "echo",
  "pulse",
  "drift",
  "orbit",
  "spark",
  "zenith",
  "prism",
  "lunar",
  "atlas",
  "cipher",
  "flux",
  "ember",
  "quasar",
  "cobalt",
  "velvet",
  "apex",
  "vortex",
  "solis",
  "lyra",
];

export const buildDiceBearUrl = (style: string, seed: string): string => {
  const safeStyle = encodeURIComponent(style);
  const safeSeed = encodeURIComponent(seed.trim() || "syroo");
  return `https://api.dicebear.com/9.x/${safeStyle}/svg?seed=${safeSeed}`;
};

export const getRandomAvatarUrl = (seedHint?: string): string => {
  const randomStyle =
    AVATAR_STYLES[Math.floor(Math.random() * AVATAR_STYLES.length)]?.id || "bottts-neutral";
  const entropy = Math.random().toString(36).slice(2, 8);
  const cleanHint = (seedHint || "syroo").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16) || "syroo";
  return buildDiceBearUrl(randomStyle, `${cleanHint}-${entropy}`);
};

export const getSuggestedAvatarList = (
  styleFilter: string,
  batch: number,
  seedHint?: string
): SuggestedAvatar[] => {
  const baseHint = (seedHint || "syroo").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 12) || "syroo";

  if (styleFilter === "all") {
    // Show 2 distinct icons from every supported DiceBear style (20 total)
    const items: SuggestedAvatar[] = [];
    AVATAR_STYLES.forEach((styleObj, styleIdx) => {
      for (let variant = 0; variant < 2; variant++) {
        const wordIdx = (styleIdx * 2 + variant + batch * 5) % CURATED_SEEDS.length;
        const seed =
          batch === 0 && variant === 0
            ? `${baseHint}-${CURATED_SEEDS[wordIdx]}`
            : `${CURATED_SEEDS[wordIdx]}-${batch}-${styleIdx}-${variant}`;
        items.push({
          url: buildDiceBearUrl(styleObj.id, seed),
          style: styleObj.id,
          label: styleObj.label,
          seed,
        });
      }
    });
    return items;
  }

  const matched = AVATAR_STYLES.find((s) => s.id === styleFilter) || AVATAR_STYLES[0];
  const items: SuggestedAvatar[] = [];
  for (let i = 0; i < 16; i++) {
    const wordIdx = (i + batch * 7) % CURATED_SEEDS.length;
    const seed =
      batch === 0 && i === 0
        ? baseHint
        : `${CURATED_SEEDS[wordIdx]}-${batch}-${i}`;
    items.push({
      url: buildDiceBearUrl(matched.id, seed),
      style: matched.id,
      label: matched.label,
      seed,
    });
  }
  return items;
};
