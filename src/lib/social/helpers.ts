import type {
  SocialFilterId,
  SocialPost,
  SocialStory,
  SocialStoryGroup,
} from "./types";

export const SOCIAL_FILTERS: ReadonlyArray<{
  id: SocialFilterId;
  label: string;
  cssFilter: string;
}> = [
  { id: "normal", label: "Normal", cssFilter: "none" },
  { id: "clarendon", label: "Clarendon", cssFilter: "contrast(1.18) saturate(1.22)" },
  { id: "bw", label: "Noir", cssFilter: "grayscale(1) contrast(1.15)" },
  { id: "warm", label: "Golden", cssFilter: "sepia(0.24) saturate(1.18) brightness(1.03)" },
  { id: "cool", label: "Slate", cssFilter: "contrast(1.06) saturate(0.88) hue-rotate(-10deg) brightness(0.98)" },
  { id: "fade", label: "Fade", cssFilter: "contrast(0.88) brightness(1.08) saturate(0.82)" },
];

export function getFilterCss(filterId: SocialFilterId | string | undefined): string {
  const found = SOCIAL_FILTERS.find((f) => f.id === filterId);
  return found ? found.cssFilter : "none";
}

export function extractHashtags(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/#[a-zA-Z0-9_]+/g) || [];
  const unique = new Set<string>();
  for (const m of matches) {
    const clean = m.slice(1).toLowerCase();
    if (clean) unique.add(clean);
  }
  return Array.from(unique);
}

export function extractMentions(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/@[a-zA-Z0-9_]+/g) || [];
  const unique = new Set<string>();
  for (const m of matches) {
    const clean = m.slice(1).toLowerCase();
    if (clean) unique.add(clean);
  }
  return Array.from(unique);
}

export function isStoryActive(story: Pick<SocialStory, "expires_at">, nowMs = Date.now()): boolean {
  const exp = new Date(story.expires_at).getTime();
  return Number.isFinite(exp) && exp > nowMs;
}

export function groupStoriesByAuthor(
  stories: SocialStory[],
  viewerId: string,
  viewedStoryIds: ReadonlySet<string>,
  nowMs = Date.now()
): SocialStoryGroup[] {
  const byAuthor = new Map<string, SocialStory[]>();
  for (const s of stories) {
    if (!isStoryActive(s, nowMs)) continue;
    const list = byAuthor.get(s.author_id) || [];
    list.push(s);
    byAuthor.set(s.author_id, list);
  }

  const groups: SocialStoryGroup[] = [];
  for (const [author_id, list] of byAuthor.entries()) {
    list.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    const hasUnseen = list.some((s) => !viewedStoryIds.has(s.id));
    const latestAt = list[list.length - 1].created_at;
    groups.push({ author_id, stories: list, hasUnseen, latestAt });
  }

  groups.sort((a, b) => {
    if (a.author_id === viewerId) return -1;
    if (b.author_id === viewerId) return 1;
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    return new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime();
  });

  return groups;
}

export function formatCompactCount(count: number): string {
  if (!Number.isFinite(count) || count < 0) return "0";
  if (count >= 1_000_000) {
    const val = (count / 1_000_000).toFixed(count >= 10_000_000 ? 0 : 1);
    return `${val.replace(/\.0$/, "")}M`;
  }
  if (count >= 1_000) {
    const val = (count / 1_000).toFixed(count >= 10_000 ? 0 : 1);
    return `${val.replace(/\.0$/, "")}K`;
  }
  return String(Math.floor(count));
}

export function formatTimeAgo(iso: string, nowMs = Date.now()): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  const diffWeek = Math.floor(diffDay / 7);
  return `${diffWeek}w`;
}

export interface SearchableProfile {
  id: string;
  username: string;
  full_name: string;
}

export function filterExplorePosts(
  posts: SocialPost[],
  rawQuery: string,
  profilesById: Record<string, SearchableProfile>
): SocialPost[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return posts;
  const cleanTag = query.startsWith("#") ? query.slice(1) : query;
  const cleanUser = query.startsWith("@") ? query.slice(1) : query;

  return posts.filter((post) => {
    if (query.startsWith("#")) {
      return post.hashtags.some((t) => t.toLowerCase().includes(cleanTag));
    }
    if (query.startsWith("@")) {
      const author = profilesById[post.author_id];
      return (
        Boolean(author && author.username.toLowerCase().includes(cleanUser)) ||
        post.mentions.some((m) => m.toLowerCase().includes(cleanUser))
      );
    }
    const author = profilesById[post.author_id];
    const authorMatch =
      author &&
      (author.username.toLowerCase().includes(query) ||
        author.full_name.toLowerCase().includes(query));
    return (
      post.caption.toLowerCase().includes(query) ||
      post.location.toLowerCase().includes(query) ||
      post.hashtags.some((t) => t.toLowerCase().includes(cleanTag)) ||
      post.mentions.some((m) => m.toLowerCase().includes(cleanUser)) ||
      Boolean(authorMatch)
    );
  });
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

export function sanitizeWebsiteUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return "";
}

export function extractTrendingHashtags(posts: SocialPost[], limit = 8): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const raw of post.hashtags) {
      const tag = raw.toLowerCase();
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, limit);
}

