import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BadgeCheck,
  Ban,
  Bookmark,
  Clapperboard,
  ExternalLink,
  Flag,
  Grid3X3,
  Heart,
  Layers,
  MessageCircle,
  Pencil,
  Plus,
  QrCode,
  Settings,
  Shield,
  Tag,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";
import { formatCompactCount, getFilterCss } from "@/lib/social/helpers";
import { isAllowedEmbedUrl } from "@/lib/social/curatedReelsHelpers";
import {
  computeMutualUserIds,
  loadSafetyStore,
  subscribeSafetyStore,
  toggleUserBlock,
} from "@/lib/safety/safetyStore";
import { toast } from "@/hooks/use-toast";
import type { SocialPost } from "@/lib/social/types";
import type { UserProfile } from "@/components/chat/types";
import { SocialAvatar } from "./SocialAvatar";
import { ProfileQrModal } from "./ProfileQrModal";
import { ReportUserModal } from "./ReportUserModal";

type ProfileSubTab = "posts" | "reels" | "saved" | "tagged";

interface ProfileViewProps {
  targetProfile: UserProfile;
  onOpenDetail: (post: SocialPost) => void;
  onOpenStoryGroup: (authorId: string) => void;
  onOpenProfile: (username: string) => void;
}

export function ProfileView({
  targetProfile,
  onOpenDetail,
  onOpenStoryGroup,
  onOpenProfile,
}: ProfileViewProps) {
  const navigate = useNavigate();
  const { profile: me } = useAuth();
  const {
    posts,
    follows,
    savedPostIds,
    highlights,
    storyGroups,
    profileExtrasById,
    profilesById,
    isFollowing,
    toggleFollow,
    getPostLikeCount,
    getPostComments,
    updateMyProfile,
    openComposer,
  } = useSocial();

  const [subTab, setSubTab] = useState<ProfileSubTab>("posts");
  const [editOpen, setEditOpen] = useState(false);
  const [listModal, setListModal] = useState<"followers" | "following" | null>(null);

  const isOwn = Boolean(me && me.id === targetProfile.id);
  const extras = profileExtrasById[targetProfile.id];
  const storyGroup = storyGroups.find((g) => g.author_id === targetProfile.id);
  const followingMe = isFollowing(targetProfile.id);

  const [qrOpen, setQrOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);

  useEffect(() => {
    const syncBlocks = () => {
      if (!me) {
        setBlockedIds([]);
        return;
      }
      const store = loadSafetyStore();
      setBlockedIds(store.blocks.filter((b) => b.blocker_id === me.id).map((b) => b.blocked_id));
    };
    syncBlocks();
    return subscribeSafetyStore(syncBlocks);
  }, [me]);

  const isBlocked = blockedIds.includes(targetProfile.id);
  const mutualIds = useMemo(
    () => (me && !isOwn ? computeMutualUserIds(follows, me.id, targetProfile.id) : []),
    [follows, me, isOwn, targetProfile.id]
  );

  const [bioDraft, setBioDraft] = useState(extras?.bio || "");
  const [websiteDraft, setWebsiteDraft] = useState(extras?.website || "");
  const [nameDraft, setNameDraft] = useState(targetProfile.full_name || "");

  const userPosts = useMemo(
    () => posts.filter((p) => p.author_id === targetProfile.id && p.post_type === "post"),
    [posts, targetProfile.id]
  );
  const userReels = useMemo(
    () => posts.filter((p) => p.author_id === targetProfile.id && p.post_type === "reel"),
    [posts, targetProfile.id]
  );
  const savedList = useMemo(
    () => (isOwn ? posts.filter((p) => savedPostIds.has(p.id)) : []),
    [isOwn, posts, savedPostIds]
  );
  const taggedList = useMemo(
    () =>
      posts.filter(
        (p) =>
          p.tagged_user_ids.includes(targetProfile.id) ||
          p.mentions.includes(targetProfile.username.toLowerCase())
      ),
    [posts, targetProfile.id, targetProfile.username]
  );
  const userHighlights = useMemo(
    () => highlights.filter((h) => h.author_id === targetProfile.id),
    [highlights, targetProfile.id]
  );

  const followerIds = useMemo(
    () => follows.filter((f) => f.following_id === targetProfile.id).map((f) => f.follower_id),
    [follows, targetProfile.id]
  );
  const followingIds = useMemo(
    () => follows.filter((f) => f.follower_id === targetProfile.id).map((f) => f.following_id),
    [follows, targetProfile.id]
  );

  const activeGrid =
    subTab === "posts"
      ? userPosts
      : subTab === "reels"
      ? userReels
      : subTab === "saved"
      ? savedList
      : taggedList;

  const openEditModal = () => {
    setBioDraft(extras?.bio || "");
    setWebsiteDraft(extras?.website || "");
    setNameDraft(targetProfile.full_name || "");
    setEditOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateMyProfile({
      full_name: nameDraft.trim() || targetProfile.full_name,
      bio: bioDraft,
      website: websiteDraft,
    });
    setEditOpen(false);
  };

  const modalUsers =
    listModal === "followers" ? followerIds : listModal === "following" ? followingIds : [];

  return (
    <div className="w-full max-w-4xl mx-auto px-4 md:px-6 py-6 flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 md:gap-10">
        <button
          type="button"
          onClick={() => (storyGroup ? onOpenStoryGroup(targetProfile.id) : undefined)}
          aria-label={storyGroup ? "View story" : targetProfile.username}
          className="shrink-0"
        >
          <SocialAvatar
            profile={targetProfile}
            size="xl"
            storyState={storyGroup ? (storyGroup.hasUnseen ? "unseen" : "seen") : "none"}
          />
        </button>

        <div className="flex-1 min-w-0 flex flex-col gap-3.5 w-full">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <h1 className="font-syne text-xl md:text-2xl font-bold text-white truncate">
                {targetProfile.username}
              </h1>
              {extras?.is_verified && <BadgeCheck className="w-5 h-5 text-sky-400 shrink-0" />}
            </div>

            {isOwn ? (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={openEditModal}
                  className="h-9 px-3.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit profile
                </button>
                <button
                  type="button"
                  onClick={() => openComposer("post")}
                  className="h-9 px-3.5 rounded-lg bg-white text-black hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New post
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  aria-label="Share profile QR code"
                  title="Share QR code"
                  className="h-9 w-9 rounded-lg bg-white/[0.07] hover:bg-white/15 text-white/85 flex items-center justify-center transition-colors"
                >
                  <QrCode className="w-4 h-4" />
                </button>
                {(me?.is_admin || me?.is_moderator) && (
                  <button
                    type="button"
                    onClick={() => navigate("/admin")}
                    aria-label={me.is_admin ? "Admin Console" : "Moderator Console"}
                    title={me.is_admin ? "Admin Console" : "Moderator Console"}
                    className="h-9 w-9 rounded-lg bg-white/[0.07] hover:bg-white/15 text-white/85 flex items-center justify-center transition-colors md:hidden"
                  >
                    <Shield className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate("/settings")}
                  aria-label="Settings"
                  title="Settings"
                  className="h-9 w-9 rounded-lg bg-white/[0.07] hover:bg-white/15 text-white/85 flex items-center justify-center transition-colors md:hidden"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => void toggleFollow(targetProfile.id)}
                  className={`h-9 px-5 rounded-lg text-xs font-semibold transition-colors ${
                    followingMe
                      ? "bg-white/10 text-white hover:bg-white/15"
                      : "bg-white text-black hover:bg-zinc-200"
                  }`}
                >
                  {followingMe ? "Following" : "Follow"}
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/chats?dm=${targetProfile.id}`)}
                  className="h-9 px-4 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors"
                >
                  Message
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  aria-label={`Share @${targetProfile.username} QR code`}
                  title="Share QR code"
                  className="h-9 w-9 rounded-lg bg-white/[0.07] hover:bg-white/15 text-white/85 flex items-center justify-center transition-colors"
                >
                  <QrCode className="w-4 h-4" />
                </button>
                {me && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const nowBlocked = toggleUserBlock(me.id, targetProfile.id);
                        toast({
                          title: nowBlocked ? `Blocked @${targetProfile.username}` : `Unblocked @${targetProfile.username}`,
                          description: nowBlocked
                            ? "You can unblock them anytime in Settings → Privacy."
                            : "They are no longer blocked.",
                        });
                      }}
                      aria-label={isBlocked ? `Unblock @${targetProfile.username}` : `Block @${targetProfile.username}`}
                      title={isBlocked ? "Unblock user" : "Block user"}
                      className={`h-9 w-9 rounded-lg flex items-center justify-center transition-colors ${
                        isBlocked
                          ? "bg-red-500/20 text-red-400 border border-red-500/35"
                          : "bg-white/[0.07] hover:bg-white/15 text-white/75"
                      }`}
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportOpen(true)}
                      aria-label={`Report @${targetProfile.username}`}
                      title="Report user"
                      className="h-9 w-9 rounded-lg bg-white/[0.07] hover:bg-red-500/15 hover:text-red-400 text-white/75 flex items-center justify-center transition-colors"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Counts */}
          <div className="flex items-center gap-6 text-sm tabular-nums">
            <div>
              <span className="font-semibold text-white">
                {formatCompactCount(userPosts.length + userReels.length)}
              </span>{" "}
              <span className="text-white/50">posts</span>
            </div>
            <button
              type="button"
              onClick={() => setListModal("followers")}
              className="hover:opacity-80 transition-opacity"
            >
              <span className="font-semibold text-white">
                {formatCompactCount(followerIds.length)}
              </span>{" "}
              <span className="text-white/50">followers</span>
            </button>
            <button
              type="button"
              onClick={() => setListModal("following")}
              className="hover:opacity-80 transition-opacity"
            >
              <span className="font-semibold text-white">
                {formatCompactCount(followingIds.length)}
              </span>{" "}
              <span className="text-white/50">following</span>
            </button>
          </div>

          {/* Bio */}
          <div className="text-sm flex flex-col gap-1">
            <div className="font-semibold text-white">{targetProfile.full_name}</div>
            {extras?.bio && (
              <p className="text-white/75 whitespace-pre-line max-w-lg leading-relaxed">
                {extras.bio}
              </p>
            )}
            {extras?.website && (
              <a
                href={extras.website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-sky-400 hover:underline flex items-center gap-1 w-fit mt-0.5"
              >
                <ExternalLink className="w-3 h-3" />
                {extras.website.replace(/^https?:\/\//, "")}
              </a>
            )}
            {!isOwn && mutualIds.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-white/55 mt-1">
                <Users className="w-3.5 h-3.5 text-white/45" />
                <span>
                  {mutualIds.length} mutual connection{mutualIds.length === 1 ? "" : "s"}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Story Highlights */}
      {(userHighlights.length > 0 || isOwn) && (
        <div className="flex items-center gap-4 overflow-x-auto pb-2 scrollbar-none">
          {userHighlights.map((hl) => (
            <div key={hl.id} className="flex flex-col items-center gap-1.5 shrink-0 w-16">
              <div className="w-16 h-16 rounded-full p-[2px] border border-white/25 overflow-hidden">
                <img
                  src={hl.cover_url}
                  alt={hl.title}
                  className="w-full h-full rounded-full object-cover"
                />
              </div>
              <span className="text-[11px] text-white/70 truncate max-w-full">{hl.title}</span>
            </div>
          ))}
          {isOwn && (
            <button
              type="button"
              onClick={() => openComposer("story")}
              className="flex flex-col items-center gap-1.5 shrink-0 w-16"
            >
              <div className="w-16 h-16 rounded-full border border-dashed border-white/25 flex items-center justify-center text-white/50 hover:text-white hover:border-white/50 transition-colors">
                <Plus className="w-5 h-5" />
              </div>
              <span className="text-[11px] text-white/50">New</span>
            </button>
          )}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="border-t border-white/10 flex items-center justify-center gap-8 md:gap-12">
        {[
          { id: "posts" as ProfileSubTab, label: "Posts", icon: Grid3X3 },
          { id: "reels" as ProfileSubTab, label: "Reels", icon: Clapperboard },
          ...(isOwn ? [{ id: "saved" as ProfileSubTab, label: "Saved", icon: Bookmark }] : []),
          { id: "tagged" as ProfileSubTab, label: "Tagged", icon: Tag },
        ].map(({ id, label, icon: Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`flex items-center gap-1.5 py-3 text-xs font-semibold border-t-2 -mt-[1px] transition-colors whitespace-nowrap shrink-0 ${
                active ? "border-white text-white" : "border-transparent text-white/45 hover:text-white/75"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Posts Grid */}
      {activeGrid.length === 0 ? (
        <div className="py-16 text-center text-sm text-white/40">
          {subTab === "saved"
            ? "Posts you bookmark appear privately here."
            : subTab === "tagged"
            ? "No tagged posts yet."
            : subTab === "reels"
            ? "No reels published yet."
            : "No posts yet."}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1 md:gap-2">
          {activeGrid.map((post) => {
            const cover = post.media_items[0];
            const isEmbed = Boolean(cover && isAllowedEmbedUrl(cover.url));
            return (
              <button
                key={post.id}
                type="button"
                onClick={() => onOpenDetail(post)}
                className="group relative aspect-square overflow-hidden bg-zinc-950 rounded-sm md:rounded-md"
              >
                {cover && !isEmbed ? (
                  <img
                    src={cover.url}
                    alt={cover.alt || post.caption || "Post"}
                    style={{ filter: getFilterCss(post.filter_id) }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : isEmbed ? (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-3 bg-gradient-to-br from-zinc-900 to-[#0a0a0e] text-center">
                    <div className="h-10 w-10 rounded-full bg-white/[0.08] border border-white/10 flex items-center justify-center text-white/85">
                      <Clapperboard className="w-5 h-5" />
                    </div>
                    <p className="text-[11px] font-medium text-white/80 line-clamp-2 leading-snug">
                      {post.caption || "Syroo Reel"}
                    </p>
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-3 bg-gradient-to-br from-zinc-900 to-[#0a0a0e] text-center">
                    <p className="text-xs text-white/85 line-clamp-5 leading-relaxed">
                      {post.caption}
                    </p>
                  </div>
                )}
                {post.post_type === "reel" ? (
                  <Clapperboard className="w-4 h-4 text-white absolute top-2 right-2 drop-shadow" />
                ) : post.media_items.length > 1 ? (
                  <Layers className="w-4 h-4 text-white absolute top-2 right-2 drop-shadow" />
                ) : null}
                <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white text-xs font-semibold tabular-nums">
                  <span className="flex items-center gap-1">
                    <Heart className="w-4 h-4 fill-white" />
                    {formatCompactCount(getPostLikeCount(post.id))}
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageCircle className="w-4 h-4 fill-white" />
                    {formatCompactCount(getPostComments(post.id).length)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Edit Profile Modal */}
      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
          onClick={() => setEditOpen(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveProfile}
            className="w-full max-w-md bg-[#0c0c10] border border-white/10 rounded-2xl p-5 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Edit profile</h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label="Close edit profile"
                className="text-white/60 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label htmlFor="edit-name" className="text-xs text-white/55 block mb-1.5">
                Display name
              </label>
              <input
                id="edit-name"
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-white/[0.05] border border-white/10 text-sm text-white focus:outline-none focus:border-white/40"
              />
            </div>
            <div>
              <label htmlFor="edit-bio" className="text-xs text-white/55 block mb-1.5">
                Bio
              </label>
              <textarea
                id="edit-bio"
                rows={3}
                maxLength={180}
                value={bioDraft}
                onChange={(e) => setBioDraft(e.target.value)}
                className="w-full p-3 rounded-lg bg-white/[0.05] border border-white/10 text-sm text-white resize-none focus:outline-none focus:border-white/40"
              />
            </div>
            <div>
              <label htmlFor="edit-website" className="text-xs text-white/55 block mb-1.5">
                Website
              </label>
              <input
                id="edit-website"
                type="text"
                value={websiteDraft}
                onChange={(e) => setWebsiteDraft(e.target.value)}
                placeholder="https://syroo.app"
                className="w-full h-10 px-3 rounded-lg bg-white/[0.05] border border-white/10 text-sm text-white focus:outline-none focus:border-white/40"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="h-9 px-4 rounded-lg text-xs text-white/70 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200"
              >
                Save changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Followers / Following Modal */}
      {listModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={listModal}
          onClick={() => setListModal(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#0c0c10] border border-white/10 rounded-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <h3 className="text-sm font-semibold text-white capitalize">{listModal}</h3>
              <button
                type="button"
                onClick={() => setListModal(null)}
                aria-label="Close list"
                className="text-white/60 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 max-h-80 overflow-y-auto flex flex-col gap-1">
              {modalUsers.length === 0 ? (
                <p className="text-xs text-white/45 text-center py-8">No users yet.</p>
              ) : (
                modalUsers.map((uid) => {
                  const u = profilesById[uid];
                  if (!u) return null;
                  const f = isFollowing(u.id);
                  const isMe = me?.id === u.id;
                  return (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-white/[0.05]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setListModal(null);
                          onOpenProfile(u.username);
                        }}
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                      >
                        <SocialAvatar profile={u} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {u.username}
                          </div>
                          <div className="text-[11px] text-white/45 truncate">{u.full_name}</div>
                        </div>
                      </button>
                      {!isMe && (
                        <button
                          type="button"
                          onClick={() => void toggleFollow(u.id)}
                          className={`h-8 px-3.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                            f
                              ? "bg-white/10 text-white hover:bg-white/15"
                              : "bg-white text-black hover:bg-zinc-200"
                          }`}
                        >
                          {f ? "Following" : "Follow"}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {qrOpen && <ProfileQrModal profile={targetProfile} onClose={() => setQrOpen(false)} />}

      {reportOpen && me && (
        <ReportUserModal
          reporterId={me.id}
          target={targetProfile}
          onClose={() => setReportOpen(false)}
          onSubmitted={() => {
            toast({
              title: "Report submitted",
              description: `Moderators can review your report for @${targetProfile.username}.`,
            });
          }}
        />
      )}
    </div>
  );
}
