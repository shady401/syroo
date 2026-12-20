import tokyoNightImg from "@/assets/images/social_tokyo_night_1797784899571.jpg";
import studioDeskImg from "@/assets/images/social_studio_desk_1797784900182.jpg";
import coastalDuskImg from "@/assets/images/social_coastal_dusk_1797784898401.jpg";
import reelArchImg from "@/assets/images/social_reel_architecture_1797784900387.jpg";
import storyCoffeeImg from "@/assets/images/social_story_coffee_1797784900885.jpg";
import type { SocialStoreState } from "./types";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

const ALEX_ID = "00000000-0000-4000-8000-000000000001";
const MAYA_ID = "00000000-0000-4000-8000-000000000002";
const KIRAN_ID = "00000000-0000-4000-8000-000000000003";

export const DEMO_PHOTO_PRESETS = [
  { label: "Tokyo Rain", url: tokyoNightImg, type: "image" as const },
  { label: "Studio Desk", url: studioDeskImg, type: "image" as const },
  { label: "Coastal Dusk", url: coastalDuskImg, type: "image" as const },
  { label: "Atrium Light", url: reelArchImg, type: "image" as const },
  { label: "Espresso Pour", url: storyCoffeeImg, type: "image" as const },
];

export function createSeededSocialStore(): SocialStoreState {
  const post1 = "40000000-0000-4000-8000-000000000001";
  const post2 = "40000000-0000-4000-8000-000000000002";
  const post3 = "40000000-0000-4000-8000-000000000003";
  const reel1 = "40000000-0000-4000-8000-000000000004";
  const reel2 = "40000000-0000-4000-8000-000000000005";

  const story1 = "50000000-0000-4000-8000-000000000001";
  const story2 = "50000000-0000-4000-8000-000000000002";
  const story3 = "50000000-0000-4000-8000-000000000003";

  return {
    posts: [
      {
        id: post1,
        author_id: ALEX_ID,
        post_type: "post",
        caption:
          "Rain-slicked lanterns after midnight in Shinjuku. Shot on 35mm with zero flash. #tokyo #streetphotography #syroo",
        location: "Shinjuku, Tokyo",
        media_items: [
          { url: tokyoNightImg, type: "image", alt: "Rain-slicked alley in Tokyo reflecting lanterns" },
          { url: studioDeskImg, type: "image", alt: "Late night editing setup with film camera" },
        ],
        filter_id: "normal",
        hashtags: ["tokyo", "streetphotography", "syroo"],
        mentions: [],
        tagged_user_ids: [MAYA_ID],
        created_at: hoursAgo(2),
        updated_at: hoursAgo(2),
      },
      {
        id: post2,
        author_id: MAYA_ID,
        post_type: "post",
        caption:
          "Quiet desk mornings before standup with @alex_founder and @dev_kiran. Analog notes first, code second. #workspace #design",
        location: "San Francisco, CA",
        media_items: [
          { url: studioDeskImg, type: "image", alt: "Minimalist walnut studio desk with camera and espresso" },
        ],
        filter_id: "warm",
        hashtags: ["workspace", "design"],
        mentions: ["alex_founder", "dev_kiran"],
        tagged_user_ids: [ALEX_ID, KIRAN_ID],
        created_at: hoursAgo(6),
        updated_at: hoursAgo(6),
      },
      {
        id: post3,
        author_id: KIRAN_ID,
        post_type: "post",
        caption:
          "Last light over the basalt cliffs. Long exposure smoothed the entire Pacific into obsidian glass. #coastal #twilight #minimal",
        location: "Big Sur, California",
        media_items: [
          { url: coastalDuskImg, type: "image", alt: "Coastal cliff overlooking calm ocean at twilight" },
        ],
        filter_id: "normal",
        hashtags: ["coastal", "twilight", "minimal"],
        mentions: [],
        tagged_user_ids: [],
        created_at: hoursAgo(14),
        updated_at: hoursAgo(14),
      },
      {
        id: reel1,
        author_id: MAYA_ID,
        post_type: "reel",
        caption:
          "One shaft of golden hour sweeping down a brutalist concrete spiral. Wait for the geometry. #architecture #reels #light",
        location: "Zurich, Switzerland",
        media_items: [
          { url: reelArchImg, type: "image", alt: "Curving concrete atrium illuminated by golden sunlight" },
        ],
        filter_id: "clarendon",
        hashtags: ["architecture", "reels", "light"],
        mentions: [],
        tagged_user_ids: [],
        created_at: hoursAgo(4),
        updated_at: hoursAgo(4),
      },
      {
        id: reel2,
        author_id: ALEX_ID,
        post_type: "reel",
        caption:
          "Morning pour ritual before shipping the next release. Slow steam, dark roast, clean focus. #coffee #ritual #syroo",
        location: "Kyoto, Japan",
        media_items: [
          { url: storyCoffeeImg, type: "image", alt: "Barista pouring milk into dark ceramic cup" },
        ],
        filter_id: "normal",
        hashtags: ["coffee", "ritual", "syroo"],
        mentions: [],
        tagged_user_ids: [],
        created_at: hoursAgo(9),
        updated_at: hoursAgo(9),
      },
    ],
    likes: [
      { post_id: post1, user_id: MAYA_ID, created_at: hoursAgo(1.5) },
      { post_id: post1, user_id: KIRAN_ID, created_at: hoursAgo(1.2) },
      { post_id: post2, user_id: ALEX_ID, created_at: hoursAgo(5) },
      { post_id: post2, user_id: KIRAN_ID, created_at: hoursAgo(4.5) },
      { post_id: post3, user_id: ALEX_ID, created_at: hoursAgo(10) },
      { post_id: reel1, user_id: ALEX_ID, created_at: hoursAgo(3) },
      { post_id: reel1, user_id: KIRAN_ID, created_at: hoursAgo(2.5) },
      { post_id: reel2, user_id: MAYA_ID, created_at: hoursAgo(7) },
    ],
    comments: [
      {
        id: "60000000-0000-4000-8000-000000000001",
        post_id: post1,
        author_id: MAYA_ID,
        parent_id: null,
        content: "The lantern reflections on the asphalt look straight out of a film still.",
        created_at: hoursAgo(1.4),
      },
      {
        id: "60000000-0000-4000-8000-000000000002",
        post_id: post1,
        author_id: ALEX_ID,
        parent_id: "60000000-0000-4000-8000-000000000001",
        content: "Appreciate you @maya_lin! Caught it right after a heavy downpour.",
        created_at: hoursAgo(1.1),
      },
      {
        id: "60000000-0000-4000-8000-000000000003",
        post_id: post2,
        author_id: KIRAN_ID,
        parent_id: null,
        content: "That walnut grain and coiled cable setup is immaculate.",
        created_at: hoursAgo(4),
      },
      {
        id: "60000000-0000-4000-8000-000000000004",
        post_id: reel1,
        author_id: ALEX_ID,
        parent_id: null,
        content: "Brutalist light study perfection.",
        created_at: hoursAgo(2.8),
      },
    ],
    follows: [
      { follower_id: ALEX_ID, following_id: MAYA_ID, created_at: hoursAgo(72) },
      { follower_id: ALEX_ID, following_id: KIRAN_ID, created_at: hoursAgo(48) },
      { follower_id: MAYA_ID, following_id: ALEX_ID, created_at: hoursAgo(70) },
      { follower_id: MAYA_ID, following_id: KIRAN_ID, created_at: hoursAgo(40) },
      { follower_id: KIRAN_ID, following_id: ALEX_ID, created_at: hoursAgo(36) },
    ],
    savedPosts: [
      { user_id: ALEX_ID, post_id: post3, created_at: hoursAgo(8) },
      { user_id: ALEX_ID, post_id: reel1, created_at: hoursAgo(3) },
    ],
    stories: [
      {
        id: story1,
        author_id: ALEX_ID,
        media_url: storyCoffeeImg,
        media_type: "image",
        caption: "Morning pour before standup",
        filter_id: "normal",
        created_at: hoursAgo(3),
        expires_at: hoursFromNow(21),
      },
      {
        id: story2,
        author_id: MAYA_ID,
        media_url: reelArchImg,
        media_type: "image",
        caption: "Golden light inside the atrium",
        filter_id: "clarendon",
        created_at: hoursAgo(2),
        expires_at: hoursFromNow(22),
      },
      {
        id: story3,
        author_id: KIRAN_ID,
        media_url: coastalDuskImg,
        media_type: "image",
        caption: "Ocean glass at dusk",
        filter_id: "cool",
        created_at: hoursAgo(1),
        expires_at: hoursFromNow(23),
      },
    ],
    storyViews: [
      {
        story_id: story1,
        viewer_id: MAYA_ID,
        reaction: "❤️",
        viewed_at: hoursAgo(2.2),
      },
      {
        story_id: story1,
        viewer_id: KIRAN_ID,
        reaction: null,
        viewed_at: hoursAgo(1.5),
      },
    ],
    highlights: [
      {
        id: "70000000-0000-4000-8000-000000000001",
        author_id: ALEX_ID,
        title: "Tokyo",
        cover_url: tokyoNightImg,
        story_ids: [story1],
        created_at: hoursAgo(24),
      },
      {
        id: "70000000-0000-4000-8000-000000000002",
        author_id: ALEX_ID,
        title: "Mornings",
        cover_url: storyCoffeeImg,
        story_ids: [story1],
        created_at: hoursAgo(18),
      },
      {
        id: "70000000-0000-4000-8000-000000000003",
        author_id: MAYA_ID,
        title: "Spaces",
        cover_url: reelArchImg,
        story_ids: [story2],
        created_at: hoursAgo(12),
      },
    ],
    notifications: [
      {
        id: "80000000-0000-4000-8000-000000000001",
        recipient_id: ALEX_ID,
        actor_id: MAYA_ID,
        kind: "comment",
        post_id: post1,
        story_id: null,
        message: "The lantern reflections on the asphalt look straight out of a film still.",
        is_read: false,
        created_at: hoursAgo(1.4),
      },
      {
        id: "80000000-0000-4000-8000-000000000002",
        recipient_id: ALEX_ID,
        actor_id: KIRAN_ID,
        kind: "like",
        post_id: post1,
        story_id: null,
        message: "",
        is_read: false,
        created_at: hoursAgo(1.2),
      },
      {
        id: "80000000-0000-4000-8000-000000000003",
        recipient_id: ALEX_ID,
        actor_id: MAYA_ID,
        kind: "story_reaction",
        post_id: null,
        story_id: story1,
        message: "❤️",
        is_read: true,
        created_at: hoursAgo(2.2),
      },
      {
        id: "80000000-0000-4000-8000-000000000004",
        recipient_id: ALEX_ID,
        actor_id: MAYA_ID,
        kind: "mention",
        post_id: post2,
        story_id: null,
        message: "mentioned you in a post",
        is_read: false,
        created_at: hoursAgo(6),
      },
    ],
    profileExtras: [
      {
        user_id: ALEX_ID,
        bio: "Founder at Syroo. Shooting 35mm nights, building fast real-time apps.",
        website: "https://syroo.app",
        is_verified: true,
        updated_at: hoursAgo(24),
      },
      {
        user_id: MAYA_ID,
        bio: "Product designer & light chaser. Coffee first, grids second.",
        website: "https://syroo.app",
        is_verified: true,
        updated_at: hoursAgo(24),
      },
      {
        user_id: KIRAN_ID,
        bio: "Systems engineer exploring coasts, keyboards, and long exposures.",
        website: "",
        is_verified: false,
        updated_at: hoursAgo(24),
      },
    ],
  };
}
