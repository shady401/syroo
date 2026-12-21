import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Compass, Heart, PlusSquare } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";
import { isApprovedProfile } from "@/lib/chatLogic";
import type { SocialPost, SocialTab } from "@/lib/social/types";
import { AppShell } from "@/components/layout/AppShell";
import { StoriesTray } from "@/components/social/StoriesTray";
import { StoryViewerModal } from "@/components/social/StoryViewerModal";
import { PostCard } from "@/components/social/PostCard";
import { PostDetailModal } from "@/components/social/PostDetailModal";
import { ShareToChatModal } from "@/components/social/ShareToChatModal";
import { ReelsView } from "@/components/social/ReelsView";
import { ExploreView } from "@/components/social/ExploreView";
import { ActivityView } from "@/components/social/ActivityView";
import { ProfileView } from "@/components/social/ProfileView";
import { SocialAvatar } from "@/components/social/SocialAvatar";
import { ChatSkeleton } from "@/components/ChatSkeleton";
import BannedPage from "@/components/BannedPage";
import PendingApprovalPage from "@/components/PendingApprovalPage";

export default function Social() {
  const navigate = useNavigate();
  const { username: paramUsername } = useParams<{ username?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile, loading: authLoading, isBanned, banInfo, handleLogout, refreshProfile } = useAuth();
  const {
    posts,
    storyGroups,
    unreadNotifCount,
    profilesList,
    isFollowing,
    toggleFollow,
    openComposer,
  } = useSocial();

  const tabParam = searchParams.get("tab") as SocialTab | null;
  const activeTab: SocialTab = paramUsername
    ? "profile"
    : tabParam && ["feed", "explore", "reels", "activity", "profile"].includes(tabParam)
    ? tabParam
    : "feed";

  const [exploreQuery, setExploreQuery] = useState("");
  const [detailPostId, setDetailPostId] = useState<string | null>(searchParams.get("post"));
  const [sharePost, setSharePost] = useState<SocialPost | null>(null);
  const [storyAuthorId, setStoryAuthorId] = useState<string | null>(null);

  useEffect(() => {
    const p = searchParams.get("post");
    if (p) setDetailPostId(p);
  }, [searchParams]);

  const detailPost = useMemo(
    () => (detailPostId ? posts.find((p) => p.id === detailPostId) ?? null : null),
    [detailPostId, posts]
  );

  const feedPosts = useMemo(
    () => posts.filter((p) => p.post_type === "post" || p.post_type === "reel"),
    [posts]
  );

  const targetProfile = useMemo(() => {
    if (paramUsername) {
      return (
        profilesList.find((p) => p.username.toLowerCase() === paramUsername.toLowerCase()) ||
        (profile && profile.username.toLowerCase() === paramUsername.toLowerCase()
          ? profile
          : null)
      );
    }
    return profile;
  }, [paramUsername, profilesList, profile]);

  const suggestedUsers = useMemo(
    () => profilesList.filter((p) => p.id !== profile?.id).slice(0, 5),
    [profilesList, profile?.id]
  );

  if (authLoading) return <ChatSkeleton />;
  if (!user || !profile) return <Navigate to="/auth" replace />;
  if (isBanned) {
    return (
      <BannedPage
        userDisplayName={`${profile.full_name} (@${profile.username})`}
        reason={banInfo.reason}
        bannedBy={banInfo.banned_by}
        onLogout={handleLogout}
      />
    );
  }
  if (!isApprovedProfile(profile)) {
    return (
      <PendingApprovalPage
        profile={profile}
        onRefresh={refreshProfile}
        onLogout={handleLogout}
      />
    );
  }
  if (searchParams.get("dm")) {
    return <Navigate to={`/chats?dm=${encodeURIComponent(searchParams.get("dm")!)}`} replace />;
  }
  if (searchParams.get("tab") === "people") {
    return <Navigate to="/chats?tab=people" replace />;
  }

  const goTab = (tab: SocialTab) => {
    if (paramUsername) {
      navigate(tab === "feed" ? "/" : `/social?tab=${tab}`);
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete("post");
    if (tab === "feed") next.delete("tab");
    else next.set("tab", tab);
    setSearchParams(next);
  };

  const openProfile = (username: string) => {
    if (username.toLowerCase() === profile.username.toLowerCase()) {
      navigate("/social?tab=profile");
    } else {
      navigate(`/profile/${encodeURIComponent(username)}`);
    }
  };

  const handleTagClick = (tag: string) => {
    setExploreQuery(`#${tag}`);
    goTab("explore");
  };

  const mobileTitle =
    activeTab === "feed"
      ? "Syroo"
      : activeTab === "explore"
      ? "Explore"
      : activeTab === "reels"
      ? "Reels"
      : activeTab === "activity"
      ? "Activity"
      : targetProfile?.username || "Profile";

  return (
    <AppShell activeNav={activeTab}>
      {/* Clean Mobile Top Header (contextual secondary actions only: Explore, Create, Activity) */}
      <header className="md:hidden sticky top-0 z-30 h-12 bg-[#050505]/95 backdrop-blur-md border-b border-white/[0.08] px-3 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <img src="/syroo-logo.svg" alt="Syroo" className="w-6 h-6 rounded-md shrink-0" />
          <span className="font-syne text-base font-bold text-white tracking-tight truncate">
            {mobileTitle}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => goTab("explore")}
            aria-label="Explore"
            className={`h-10 w-10 rounded-lg flex items-center justify-center transition-colors ${
              activeTab === "explore" ? "text-white bg-white/10" : "text-white/75 hover:bg-white/10"
            }`}
          >
            <Compass className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => openComposer(activeTab === "reels" ? "reel" : "post")}
            aria-label="Create post"
            className="h-10 w-10 rounded-lg flex items-center justify-center text-white/80 hover:bg-white/10 transition-colors"
          >
            <PlusSquare className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => goTab("activity")}
            aria-label="Activity"
            className={`relative h-10 w-10 rounded-lg flex items-center justify-center transition-colors ${
              activeTab === "activity" ? "text-white bg-white/10" : "text-white/80 hover:bg-white/10"
            }`}
          >
            <Heart className="w-5 h-5" />
            {unreadNotifCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 pb-20 md:pb-8">
        {activeTab === "feed" && (
          <div className="w-full max-w-5xl mx-auto px-2 sm:px-4 md:px-6 pt-3 md:pt-6 grid grid-cols-1 xl:grid-cols-[minmax(0,560px)_280px] gap-10 justify-center">
            <div className="w-full max-w-[560px] mx-auto flex flex-col gap-4">
              <StoriesTray onOpenStoryGroup={(uid) => setStoryAuthorId(uid)} />

              {feedPosts.length === 0 ? (
                <div className="py-20 text-center flex flex-col items-center gap-3">
                  <p className="text-sm text-white/50">No posts in the feed yet.</p>
                  <button
                    type="button"
                    onClick={() => openComposer("post")}
                    className="h-9 px-4 rounded-lg bg-white text-black text-xs font-semibold hover:bg-zinc-200"
                  >
                    Share the first post
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {feedPosts.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      onOpenDetail={(p) => setDetailPostId(p.id)}
                      onOpenShare={(p) => setSharePost(p)}
                      onOpenProfile={openProfile}
                      onTagClick={handleTagClick}
                      onOpenStoryAuthor={(uid) => setStoryAuthorId(uid)}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Desktop Right Suggestions Column */}
            <aside className="hidden xl:flex flex-col gap-5 pt-2 sticky top-6 self-start">
              <button
                type="button"
                onClick={() => openProfile(profile.username)}
                className="flex items-center gap-3 text-left"
              >
                <SocialAvatar profile={profile} size="md" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {profile.username}
                  </div>
                  <div className="text-xs text-white/45 truncate">{profile.full_name}</div>
                </div>
              </button>

              {suggestedUsers.length > 0 && (
                <div className="border-t border-white/[0.08] pt-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white/55">People you may know</span>
                    <button
                      type="button"
                      onClick={() => goTab("explore")}
                      className="text-white/75 hover:text-white font-medium"
                    >
                      See all
                    </button>
                  </div>
                  {suggestedUsers.map((person) => {
                    const following = isFollowing(person.id);
                    return (
                      <div key={person.id} className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => openProfile(person.username)}
                          className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                        >
                          <SocialAvatar profile={person} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {person.username}
                            </div>
                            <div className="text-[11px] text-white/45 truncate">
                              {person.full_name}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleFollow(person.id)}
                          className={`text-xs font-semibold shrink-0 transition-colors ${
                            following
                              ? "text-white/50 hover:text-white"
                              : "text-sky-400 hover:text-sky-300"
                          }`}
                        >
                          {following ? "Following" : "Follow"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>
          </div>
        )}

        {activeTab === "explore" && (
          <ExploreView
            query={exploreQuery}
            onQueryChange={setExploreQuery}
            onOpenDetail={(p) => setDetailPostId(p.id)}
            onOpenProfile={openProfile}
          />
        )}

        {activeTab === "reels" && (
          <ReelsView
            onOpenDetail={(p) => setDetailPostId(p.id)}
            onOpenShare={(p) => setSharePost(p)}
            onOpenProfile={openProfile}
            onTagClick={handleTagClick}
          />
        )}

        {activeTab === "activity" && (
          <ActivityView
            onOpenPost={(p) => setDetailPostId(p.id)}
            onOpenProfile={openProfile}
          />
        )}

        {activeTab === "profile" &&
          (targetProfile ? (
            <ProfileView
              targetProfile={targetProfile}
              onOpenDetail={(p) => setDetailPostId(p.id)}
              onOpenStoryGroup={(uid) => setStoryAuthorId(uid)}
              onOpenProfile={openProfile}
            />
          ) : (
            <div className="py-24 text-center flex flex-col items-center gap-3">
              <p className="text-sm text-white/50">User not found.</p>
              <button
                type="button"
                onClick={() => goTab("feed")}
                className="h-9 px-4 rounded-lg bg-white/10 text-xs text-white hover:bg-white/15"
              >
                Back to Feed
              </button>
            </div>
          ))}
      </main>

      {/* Overlays */}
      {storyAuthorId && storyGroups.length > 0 && (
        <StoryViewerModal
          groups={storyGroups}
          initialAuthorId={storyAuthorId}
          onClose={() => setStoryAuthorId(null)}
          onOpenProfile={openProfile}
        />
      )}

      {detailPost && (
        <PostDetailModal
          post={detailPost}
          onClose={() => {
            setDetailPostId(null);
            if (searchParams.has("post")) {
              const next = new URLSearchParams(searchParams);
              next.delete("post");
              setSearchParams(next);
            }
          }}
          onOpenShare={(p) => setSharePost(p)}
          onOpenProfile={openProfile}
          onTagClick={handleTagClick}
        />
      )}

      {sharePost && (
        <ShareToChatModal post={sharePost} onClose={() => setSharePost(null)} />
      )}
    </AppShell>
  );
}
