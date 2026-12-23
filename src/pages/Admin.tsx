import { useState, useEffect, useMemo, useCallback } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import {
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  Database,
  Search,
  Check,
  X,
  VolumeX,
  Volume2,
  Ban,
  Trash2,
  Image as ImageIcon,
  Film,
  Gamepad2,
  FileText,
  Sparkles,
  LogOut,
  Clock,
  Clapperboard,
  Flag,
} from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { AdminSkeleton } from "@/components/ChatSkeleton";
import { UserAvatar } from "@/components/chat/UserAvatar";
import { StorageIndicator } from "@/components/chat/MediaComponents";
import { AppShell } from "@/components/layout/AppShell";
import type { ApprovalStatus, UserProfile } from "@/components/chat/types";
import {
  isApprovedProfile,
  isModeratorProfile,
  isPendingProfile,
  isRejectedProfile,
  isStaffProfile,
} from "@/lib/chatLogic";
import {
  loadDemoStore,
  saveDemoStore,
  subscribeDemoStore,
  demoSetApprovalStatus,
  demoSetModeratorStatus,
} from "@/lib/demoStore";
import { appendAuditLog } from "@/lib/safety/safetyStore";
import { toast } from "@/hooks/use-toast";
import { AdminGamesPanel } from "@/components/games/AdminGamesPanel";
import { InstagramFeedAdminPanel } from "@/components/admin/InstagramFeedAdminPanel";
import { CuratedReelsAdminPanel } from "@/components/admin/CuratedReelsAdminPanel";
import { ReportsAndAuditPanel } from "@/components/admin/ReportsAndAuditPanel";

type AdminSection = "approvals" | "members" | "reports" | "instagram" | "games" | "storage";
type ApprovalFilter = "pending" | "approved" | "rejected" | "all";

const Admin = () => {
  const { profile, loading, handleLogout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isAdmin = Boolean(profile?.is_admin);
  const isStaff = isStaffProfile(profile);
  const isModViewer = isModeratorProfile(profile);

  const sectionParam = searchParams.get("section") as AdminSection | null;
  const resolveInitialSection = (): AdminSection => {
    if (
      sectionParam === "approvals" ||
      sectionParam === "members" ||
      sectionParam === "reports" ||
      sectionParam === "instagram"
    ) {
      return sectionParam;
    }
    if ((sectionParam === "games" || sectionParam === "storage") && isAdmin) {
      return sectionParam;
    }
    return "approvals";
  };

  const [activeSection, setActiveSection] = useState<AdminSection>(resolveInitialSection);
  const [approvalFilter, setApprovalFilter] = useState<ApprovalFilter>("pending");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!sectionParam) return;
    if (
      sectionParam === "approvals" ||
      sectionParam === "members" ||
      sectionParam === "reports" ||
      sectionParam === "instagram"
    ) {
      setActiveSection(sectionParam);
    } else if ((sectionParam === "games" || sectionParam === "storage") && isAdmin) {
      setActiveSection(sectionParam);
    }
  }, [sectionParam, isAdmin]);

  const selectSection = (section: AdminSection) => {
    setActiveSection(section);
    setSearchParams({ section }, { replace: true });
  };

  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [lastActiveMap, setLastActiveMap] = useState<Record<string, string>>({});
  const [mutedUsers, setMutedUsers] = useState<Set<string>>(new Set());
  const [bannedUsers, setBannedUsers] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<string | null>(null);
  const [cleanupBusy, setCleanupBusy] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      const store = loadDemoStore();
      setProfiles(store.profiles);
      setOnlineUserIds(new Set(store.onlineUserIds));
      setLastActiveMap(store.lastActiveMap);
      setMutedUsers(new Set(store.mutedUsernames.map((u) => u.toLowerCase())));
      setBannedUsers(new Set(Object.keys(store.bannedUsers).map((u) => u.toLowerCase())));
      return;
    }

    const [
      { data: profileRows },
      { data: mutes },
      { data: bans },
      { data: presenceRows },
    ] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("mute_status").select("*"),
      supabase.from("banned_users").select("*"),
      supabase.from("user_presence").select("user_name, is_online, last_seen_at"),
    ]);

    if (profileRows) setProfiles(profileRows as UserProfile[]);
    if (mutes) {
      const set = new Set<string>();
      for (const r of mutes as Array<{ muted_user?: string; is_muted?: boolean }>) {
        if (r.is_muted && r.muted_user) set.add(r.muted_user.toLowerCase());
      }
      setMutedUsers(set);
    }
    if (bans) {
      const set = new Set<string>();
      for (const r of bans as Array<{ banned_user?: string; is_banned?: boolean }>) {
        if (r.is_banned && r.banned_user) set.add(r.banned_user.toLowerCase());
      }
      setBannedUsers(set);
    }
    if (presenceRows) {
      const activeMap: Record<string, string> = {};
      const onlineUsernames = new Set<string>();
      for (const r of presenceRows as Array<{ user_name?: string; is_online?: boolean; last_seen_at?: string }>) {
        if (!r.user_name) continue;
        const key = r.user_name.toLowerCase();
        if (r.last_seen_at) activeMap[key] = r.last_seen_at;
        if (r.is_online) onlineUsernames.add(key);
      }
      setLastActiveMap(activeMap);
      if (profileRows) {
        const onlineIds = new Set<string>();
        for (const p of profileRows as UserProfile[]) {
          if (onlineUsernames.has(p.username.toLowerCase())) onlineIds.add(p.id);
        }
        if (profile?.id) onlineIds.add(profile.id);
        setOnlineUserIds(onlineIds);
      }
    }
  }, [profile?.id]);

  useEffect(() => {
    if (!isStaff) return;
    void loadData();

    if (!isSupabaseConfigured) {
      return subscribeDemoStore(() => {
        void loadData();
      });
    }

    const channel = supabase
      .channel("syroo-admin-console-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => {
        void loadData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "mute_status" }, () => {
        void loadData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "banned_users" }, () => {
        void loadData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "user_presence" }, () => {
        void loadData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isStaff, loadData]);

  const pendingAccounts = useMemo(
    () => profiles.filter((p) => isPendingProfile(p)),
    [profiles]
  );
  const approvedAccounts = useMemo(
    () => profiles.filter((p) => isApprovedProfile(p)),
    [profiles]
  );
  const rejectedAccounts = useMemo(
    () => profiles.filter((p) => isRejectedProfile(p)),
    [profiles]
  );

  const filteredApprovals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@+/, "");
    const base =
      approvalFilter === "pending"
        ? pendingAccounts
        : approvalFilter === "approved"
        ? approvedAccounts.filter((p) => !p.is_admin && !p.is_moderator)
        : approvalFilter === "rejected"
        ? rejectedAccounts
        : profiles.filter((p) => !p.is_admin && !p.is_moderator);
    if (!q) return base;
    return base.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q)
    );
  }, [profiles, pendingAccounts, approvedAccounts, rejectedAccounts, approvalFilter, searchQuery]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@+/, "");
    const matched = q
      ? approvedAccounts.filter(
          (p) =>
            p.full_name.toLowerCase().includes(q) ||
            p.username.toLowerCase().includes(q) ||
            p.email.toLowerCase().includes(q)
        )
      : approvedAccounts;
    return [...matched].sort((a, b) => {
      if (a.is_admin !== b.is_admin) return a.is_admin ? -1 : 1;
      const aMod = Boolean(a.is_moderator);
      const bMod = Boolean(b.is_moderator);
      if (aMod !== bMod) return aMod ? -1 : 1;
      const aOnline = onlineUserIds.has(a.id) ? 1 : 0;
      const bOnline = onlineUserIds.has(b.id) ? 1 : 0;
      if (aOnline !== bOnline) return bOnline - aOnline;
      return a.full_name.localeCompare(b.full_name);
    });
  }, [approvedAccounts, searchQuery, onlineUserIds]);

  const handleSetApproval = async (target: UserProfile, status: ApprovalStatus) => {
    setBusyId(target.id);
    try {
      if (!isSupabaseConfigured) {
        demoSetApprovalStatus(target.id, status);
        if (profile) {
          appendAuditLog({
            actorId: profile.id,
            actorUsername: profile.username,
            action: `account_${status}`,
            target: `@${target.username}`,
            details: `Changed approval status to ${status}`,
          });
        }
        void loadData();
        toast({
          title: status === "approved" ? "Account approved" : "Account rejected",
          description: `@${target.username} has been ${status}.`,
        });
        return;
      }

      const { error } = await (supabase.from("profiles") as any)
        .update({ approval_status: status, updated_at: new Date().toISOString() })
        .eq("id", target.id);

      if (error) {
        toast({ title: "Update failed", description: error.message, variant: "destructive" });
        return;
      }

      setProfiles((prev) =>
        prev.map((p) => (p.id === target.id ? { ...p, approval_status: status } : p))
      );
      toast({
        title: status === "approved" ? "Account approved" : "Account rejected",
        description: `@${target.username} is now ${status}.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleModerator = async (target: UserProfile) => {
    if (!isAdmin || target.is_admin) return;
    const next = !target.is_moderator;
    setBusyId(target.id);
    try {
      if (!isSupabaseConfigured) {
        demoSetModeratorStatus(target.id, next);
        if (profile) {
          appendAuditLog({
            actorId: profile.id,
            actorUsername: profile.username,
            action: next ? "moderator_promoted" : "moderator_removed",
            target: `@${target.username}`,
            details: next ? "Granted moderator permissions" : "Removed moderator permissions",
          });
        }
        void loadData();
        toast({
          title: next ? `Promoted @${target.username}` : `Removed moderator role`,
          description: next
            ? `@${target.username} can now manage approvals, members, and the Instagram Reels feed.`
            : `@${target.username} is now a regular member.`,
        });
        return;
      }

      const { error } = await (supabase.from("profiles") as any)
        .update({ is_moderator: next, updated_at: new Date().toISOString() })
        .eq("id", target.id);

      if (error) {
        toast({ title: "Role update failed", description: error.message, variant: "destructive" });
        return;
      }

      setProfiles((prev) =>
        prev.map((p) => (p.id === target.id ? { ...p, is_moderator: next } : p))
      );
      toast({
        title: next ? `Promoted @${target.username}` : `Removed moderator role`,
        description: next
          ? `@${target.username} is now a Moderator.`
          : `@${target.username} is now a regular member.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleMute = async (target: UserProfile) => {
    if (!profile || target.is_admin || (isModViewer && target.is_moderator)) return;
    const key = target.username.toLowerCase();
    const shouldMute = !mutedUsers.has(key);
    setBusyId(target.id);

    try {
      if (!isSupabaseConfigured) {
        const store = loadDemoStore();
        store.mutedUsernames = shouldMute
          ? Array.from(new Set([...store.mutedUsernames, key]))
          : store.mutedUsernames.filter((u) => u.toLowerCase() !== key);
        saveDemoStore(store);
        appendAuditLog({
          actorId: profile.id,
          actorUsername: profile.username,
          action: shouldMute ? "member_muted" : "member_unmuted",
          target: `@${target.username}`,
          details: shouldMute ? "Muted member in chat" : "Unmuted member in chat",
        });
        void loadData();
        toast({ title: shouldMute ? `Muted @${target.username}` : `Unmuted @${target.username}` });
        return;
      }

      if (shouldMute) {
        await (supabase.from("mute_status") as any).upsert(
          {
            muted_by: profile.username.toLowerCase(),
            muted_user: key,
            is_muted: true,
            muted_at: new Date().toISOString(),
            unmuted_at: null,
          },
          { onConflict: "muted_user" }
        );
      } else {
        await (supabase.from("mute_status") as any)
          .update({ is_muted: false, unmuted_at: new Date().toISOString() })
          .ilike("muted_user", target.username);
      }

      const next = new Set(mutedUsers);
      if (shouldMute) next.add(key);
      else next.delete(key);
      setMutedUsers(next);
      toast({ title: shouldMute ? `Muted @${target.username}` : `Unmuted @${target.username}` });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBan = async (target: UserProfile) => {
    if (!profile || target.is_admin || (isModViewer && target.is_moderator)) return;
    const key = target.username.toLowerCase();
    const shouldBan = !bannedUsers.has(key);
    setBusyId(target.id);

    try {
      if (!isSupabaseConfigured) {
        const store = loadDemoStore();
        if (shouldBan) {
          store.bannedUsers[key] = {
            reason: isAdmin ? "Banned by admin" : "Banned by moderator",
            banned_by: profile.username,
          };
        } else {
          delete store.bannedUsers[key];
        }
        saveDemoStore(store);
        appendAuditLog({
          actorId: profile.id,
          actorUsername: profile.username,
          action: shouldBan ? "member_banned" : "member_unbanned",
          target: `@${target.username}`,
          details: shouldBan ? (isAdmin ? "Banned by admin" : "Banned by moderator") : "Restored account access",
        });
        void loadData();
        toast({ title: shouldBan ? `Banned @${target.username}` : `Unbanned @${target.username}` });
        return;
      }

      if (shouldBan) {
        await (supabase.from("banned_users") as any).upsert(
          {
            banned_by: profile.username.toLowerCase(),
            banned_user: key,
            is_banned: true,
            reason: isAdmin ? "Banned by admin" : "Banned by moderator",
            banned_at: new Date().toISOString(),
            unbanned_at: null,
          },
          { onConflict: "banned_user" }
        );
      } else {
        await (supabase.from("banned_users") as any)
          .update({ is_banned: false, unbanned_at: new Date().toISOString() })
          .ilike("banned_user", target.username);
      }

      const next = new Set(bannedUsers);
      if (shouldBan) next.add(key);
      else next.delete(key);
      setBannedUsers(next);
      toast({ title: shouldBan ? `Banned @${target.username}` : `Unbanned @${target.username}` });
    } finally {
      setBusyId(null);
    }
  };

  const runCleanup = async (
    actionKey: "all" | "global" | "images" | "videos" | "media" | "games" | "files" | "ai"
  ) => {
    setCleanupBusy(actionKey);
    try {
      if (!isSupabaseConfigured) {
        const store = loadDemoStore();
        if (actionKey === "all") store.messages = [];
        else if (actionKey === "global") store.messages = store.messages.filter((m) => m.conversation_id != null);
        else if (actionKey === "images") store.messages = store.messages.filter((m) => m.file_type !== "image");
        else if (actionKey === "videos") store.messages = store.messages.filter((m) => m.file_type !== "video");
        else if (actionKey === "media") store.messages = store.messages.filter((m) => !m.image_url);
        else if (actionKey === "games") store.messages = store.messages.filter((m) => !m.content?.startsWith("__GAME__:"));
        else if (actionKey === "files") store.messages = store.messages.filter((m) => !["pdf", "doc", "xls", "ppt", "zip", "html", "txt", "code", "file"].includes(m.file_type || ""));
        else if (actionKey === "ai") store.messages = store.messages.filter((m) => m.file_type !== "ai" && m.file_type !== "ai-image");
        saveDemoStore(store);
        toast({ title: "Cleanup complete" });
        setConfirmAction(null);
        return;
      }

      if (actionKey === "all") {
        await supabase.from("messages").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      } else if (actionKey === "global") {
        await supabase.from("messages").delete().is("conversation_id", null);
      } else if (actionKey === "images") {
        await supabase.from("messages").delete().eq("file_type", "image");
      } else if (actionKey === "videos") {
        await supabase.from("messages").delete().eq("file_type", "video");
      } else if (actionKey === "media") {
        await supabase.from("messages").delete().not("image_url", "is", null);
      } else if (actionKey === "games") {
        await supabase.from("messages").delete().like("content", "__GAME__:%");
      } else if (actionKey === "files") {
        await supabase
          .from("messages")
          .delete()
          .in("file_type", ["pdf", "doc", "xls", "ppt", "zip", "html", "txt", "code", "file"]);
      } else if (actionKey === "ai") {
        await supabase.from("messages").delete().in("file_type", ["ai", "ai-image"]);
      }
      toast({ title: "Cleanup complete" });
      setConfirmAction(null);
    } catch (err) {
      toast({
        title: "Cleanup failed",
        description: err instanceof Error ? err.message : "Could not complete cleanup.",
        variant: "destructive",
      });
    } finally {
      setCleanupBusy(null);
    }
  };

  if (loading) return <AdminSkeleton />;
  if (!profile) return <Navigate to="/auth" replace />;
  if (!isStaff) return <Navigate to="/" replace />;

  const navItems: Array<{ id: AdminSection; label: string; icon: typeof UserCheck; count?: number }> = [
    { id: "approvals", label: "Approvals", icon: UserCheck, count: pendingAccounts.length },
    { id: "members", label: "Members", icon: Users, count: approvedAccounts.length },
    { id: "reports", label: "Reports & Logs", icon: Flag },
    { id: "instagram", label: "Reels Feed", icon: Clapperboard },
    ...(isAdmin
      ? [
          { id: "games" as const, label: "Games Hub", icon: Gamepad2 },
          { id: "storage" as const, label: "Chat & Storage", icon: Database },
        ]
      : []),
  ];

  const cleanupItems: Array<{
    key: "global" | "all" | "images" | "videos" | "media" | "games" | "files" | "ai";
    label: string;
    description: string;
    icon: typeof Trash2;
    danger?: boolean;
  }> = [
    { key: "global", label: "Clear Global Chat", description: "Remove all messages in Global Chat", icon: Trash2, danger: true },
    { key: "all", label: "Clear All Messages", description: "Remove messages across Global, DMs, and Groups", icon: Trash2, danger: true },
    { key: "images", label: "Clear Images", description: "Delete image attachments", icon: ImageIcon },
    { key: "videos", label: "Clear Videos", description: "Delete video attachments", icon: Film },
    { key: "media", label: "Clear All Media", description: "Delete all media & file attachments", icon: Film },
    { key: "games", label: "Clear Games", description: "Remove game messages from chat", icon: Gamepad2 },
    { key: "files", label: "Clear Documents", description: "Remove uploaded files and archives", icon: FileText },
    { key: "ai", label: "Clear AI History", description: "Remove legacy AI messages", icon: Sparkles },
  ];

  return (
    <AppShell activeNav="admin">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#050505]/95 backdrop-blur-md border-b border-white/[0.08] px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-syne text-base font-bold tracking-tight text-white truncate">
            {isAdmin ? "Admin Console" : "Moderator Console"}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-2 text-xs text-white/60 pr-1">
            <UserAvatar name={profile.full_name} avatarUrl={profile.avatar_url} size="xs" />
            <span>@{profile.username}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void handleLogout();
              navigate("/auth");
            }}
            aria-label="Sign out"
            className="h-9 px-3 rounded-lg text-xs font-medium text-white/70 hover:text-white hover:bg-white/10 flex items-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Tabs */}
      <div className="md:hidden sticky top-14 z-20 bg-[#050505] border-b border-white/10 px-3 py-2">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10 overflow-x-auto scrollbar-none">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSection(item.id)}
                className={`h-9 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 flex-1 ${
                  active ? "bg-white text-black font-semibold" : "text-white/60 hover:text-white"
                }`}
              >
                <span>{item.id === "instagram" ? "Reels" : item.id === "storage" ? "Storage" : item.id === "games" ? "Games" : item.id === "reports" ? "Reports" : item.label}</span>
                {item.id === "approvals" && (item.count ?? 0) > 0 && (
                  <span
                    className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                      active ? "bg-black text-white" : "bg-white text-black"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-52 shrink-0 bg-[#050505] border-r border-white/[0.08] p-3 gap-1">
          <div className="px-3 py-2.5 mb-1 flex items-center gap-2 text-xs text-white/50">
            <Shield className="w-4 h-4 text-white" />
            <span className="font-medium text-white/80">Controls</span>
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSection(item.id)}
                className={`w-full h-10 px-3 rounded-xl flex items-center justify-between text-sm font-medium transition-colors ${
                  active
                    ? "bg-white text-black font-semibold"
                    : "text-white/70 hover:text-white hover:bg-white/[0.06]"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === "number" && (
                  <span
                    className={`text-xs tabular-nums ${
                      active ? "text-black/70" : "text-white/45"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 py-6 pb-20 md:pb-8">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Summary Metrics Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Workspace metrics">
              <div className="rounded-xl bg-[#0a0a0a] border border-white/10 p-4">
                <p className="text-xs text-white/50">Pending Approvals</p>
                <p className="text-2xl font-syne font-bold text-white mt-1 tabular-nums">
                  {pendingAccounts.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#0a0a0a] border border-white/10 p-4">
                <p className="text-xs text-white/50">Approved Members</p>
                <p className="text-2xl font-syne font-bold text-white mt-1 tabular-nums">
                  {approvedAccounts.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#0a0a0a] border border-white/10 p-4">
                <p className="text-xs text-white/50">Online Now</p>
                <p className="text-2xl font-syne font-bold text-white mt-1 tabular-nums flex items-center gap-2">
                  <span>{onlineUserIds.size}</span>
                  <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
                </p>
              </div>
              <div className="rounded-xl bg-[#0a0a0a] border border-white/10 p-4">
                <p className="text-xs text-white/50">Muted / Banned</p>
                <p className="text-2xl font-syne font-bold text-white mt-1 tabular-nums">
                  {mutedUsers.size} / {bannedUsers.size}
                </p>
              </div>
            </section>

            {/* SECTION 1: Account Approvals */}
            {activeSection === "approvals" && (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h1 className="font-syne text-xl font-bold text-white">Account Approvals</h1>
                    <p className="text-xs text-white/50 mt-0.5">
                      New signups wait here until you approve or reject their access to Syroo.
                    </p>
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by name or @username"
                      className="w-full h-9 pl-9 pr-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
                    />
                  </div>
                </div>

                {/* Filter Segmented Bar */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0a0a0a] border border-white/10 max-w-full w-fit overflow-x-auto scrollbar-none">
                  {(
                    [
                      { id: "pending", label: `Pending (${pendingAccounts.length})` },
                      {
                        id: "approved",
                        label: `Approved (${approvedAccounts.filter((p) => !p.is_admin && !p.is_moderator).length})`,
                      },
                      { id: "rejected", label: `Rejected (${rejectedAccounts.length})` },
                      { id: "all", label: "All" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setApprovalFilter(tab.id)}
                      className={`h-8 px-3 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                        approvalFilter === tab.id
                          ? "bg-white text-black font-semibold"
                          : "text-white/60 hover:text-white hover:bg-white/[0.06]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Accounts List */}
                <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 overflow-hidden divide-y divide-white/[0.08]">
                  {filteredApprovals.length === 0 ? (
                    <div className="px-6 py-12 text-center space-y-2">
                      <Clock className="w-6 h-6 text-white/30 mx-auto" />
                      <p className="text-sm font-medium text-white/75">
                        {approvalFilter === "pending"
                          ? "No accounts waiting for approval"
                          : "No accounts match this filter"}
                      </p>
                      <p className="text-xs text-white/45">
                        Newly created accounts will appear here automatically.
                      </p>
                    </div>
                  ) : (
                    filteredApprovals.map((account) => {
                      const status = account.approval_status ?? "approved";
                      const isBusy = busyId === account.id;
                      return (
                        <div
                          key={account.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar
                              name={account.full_name}
                              avatarUrl={account.avatar_url}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-semibold text-white truncate">
                                  {account.full_name}
                                </span>
                                <span className="text-xs text-white/45">
                                  @{account.username}
                                </span>
                              </div>
                              <p className="text-xs text-white/45 truncate mt-0.5">
                                {account.email}
                                {account.created_at
                                  ? ` · Joined ${format(new Date(account.created_at), "MMM d, h:mm a")}`
                                  : ""}
                              </p>
                              <p
                                className={`text-[11px] font-medium mt-1 ${
                                  status === "pending"
                                    ? "text-white"
                                    : status === "rejected"
                                    ? "text-red-400"
                                    : "text-white/50"
                                }`}
                              >
                                Status: {status === "pending" ? "Pending approval" : status === "approved" ? "Approved" : "Rejected"}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {status !== "approved" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSetApproval(account, "approved")}
                                className="h-9 px-3.5 rounded-xl bg-white text-black text-xs font-semibold hover:bg-white/90 disabled:opacity-50 transition-colors flex items-center gap-1.5"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{isBusy ? "Saving..." : "Approve"}</span>
                              </button>
                            )}
                            {status !== "rejected" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSetApproval(account, "rejected")}
                                className="h-9 px-3.5 rounded-xl bg-white/[0.06] hover:bg-red-500/15 text-red-400 border border-white/10 hover:border-red-500/30 text-xs font-medium disabled:opacity-50 transition-colors flex items-center gap-1.5"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            )}

            {/* SECTION 2: Approved Members & Moderation */}
            {activeSection === "members" && (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h1 className="font-syne text-xl font-bold text-white">Members</h1>
                    <p className="text-xs text-white/50 mt-0.5">
                      Manage approved Syroo members, online presence, mute, and ban controls.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search members..."
                      className="w-full h-9 pl-9 pr-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 overflow-hidden divide-y divide-white/[0.08]">
                  {filteredMembers.map((member) => {
                    const online = onlineUserIds.has(member.id);
                    const isMuted = mutedUsers.has(member.username.toLowerCase());
                    const isBanned = bannedUsers.has(member.username.toLowerCase());
                    const lastSeen = lastActiveMap[member.username.toLowerCase()];
                    const isBusy = busyId === member.id;

                    return (
                      <div
                        key={member.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <UserAvatar
                              name={member.full_name}
                              avatarUrl={member.avatar_url}
                              size="md"
                            />
                            <span
                              className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-[#0a0a0a] ${
                                online ? "bg-[#22c55e]" : "bg-neutral-700"
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">
                              {member.full_name}
                              {member.is_admin ? " · Admin" : member.is_moderator ? " · Mod" : ""}
                            </p>
                            <p className="text-xs text-white/45 truncate mt-0.5">
                              @{member.username} · {online ? "Online now" : lastSeen ? `Last active ${format(new Date(lastSeen), "MMM d, h:mm a")}` : "Offline"}
                              {isMuted ? " · Muted" : ""}
                              {isBanned ? " · Banned" : ""}
                            </p>
                          </div>
                        </div>

                        {member.is_admin ? (
                          <span className="text-xs text-white/40 shrink-0">Founder account</span>
                        ) : isModViewer && member.is_moderator ? (
                          <span className="text-xs text-white/40 shrink-0">Moderator account</span>
                        ) : (
                          <div className="flex items-center gap-2 flex-wrap shrink-0">
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleModerator(member)}
                                className={`h-9 px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 disabled:opacity-50 transition-colors ${
                                  member.is_moderator
                                    ? "bg-white text-black border-white hover:bg-white/90"
                                    : "bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-white"
                                }`}
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>{member.is_moderator ? "Remove Mod" : "Make Mod"}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleMute(member)}
                              className="h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                            >
                              {isMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                              <span>{isMuted ? "Unmute" : "Mute"}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleBan(member)}
                              className={`h-9 px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 disabled:opacity-50 transition-colors ${
                                isBanned
                                  ? "bg-white text-black border-white hover:bg-white/90"
                                  : "bg-white/[0.06] hover:bg-red-500/15 text-red-400 border-white/10 hover:border-red-500/30"
                              }`}
                            >
                              {isBanned ? <UserCheck className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                              <span>{isBanned ? "Unban" : "Ban"}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* SECTION: Reels Feed (Curated Links + Optional Behold Auto-Sync) */}
            {activeSection === "instagram" && (
              <div className="space-y-8">
                <CuratedReelsAdminPanel
                  currentUserId={profile.id}
                  currentUsername={profile.username}
                />

                <details className="rounded-2xl bg-[#0a0a0a]/60 border border-white/10 group">
                  <summary className="px-4 sm:px-5 py-3.5 cursor-pointer list-none flex items-center justify-between gap-2 text-xs font-medium text-white/70 hover:text-white transition-colors">
                    <span>Optional: Behold.so auto-sync (own Instagram account)</span>
                    <span className="text-[11px] text-white/40 group-open:hidden">Show</span>
                    <span className="text-[11px] text-white/40 hidden group-open:inline">Hide</span>
                  </summary>
                  <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-white/[0.08]">
                    <InstagramFeedAdminPanel currentUserId={profile.id} />
                  </div>
                </details>
              </div>
            )}

            {/* SECTION: Games Hub Management (Admin only) */}
            {isAdmin && activeSection === "games" && <AdminGamesPanel />}

            {/* SECTION 3: Chat & Storage Cleanup (Admin only) */}
            {isAdmin && activeSection === "storage" && (
              <section className="space-y-5">
                <div>
                  <h1 className="font-syne text-xl font-bold text-white">Chat & Storage</h1>
                  <p className="text-xs text-white/50 mt-0.5">
                    Monitor storage usage and clean up chat messages or attachments.
                  </p>
                </div>

                <StorageIndicator inline={true} />

                <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 overflow-hidden divide-y divide-white/[0.08]">
                  {cleanupItems.map((item) => {
                    const Icon = item.icon;
                    const confirming = confirmAction === item.key;
                    const busy = cleanupBusy === item.key;
                    return (
                      <div
                        key={item.key}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0 text-white/75">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">{item.label}</p>
                            <p className="text-xs text-white/45">{item.description}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {confirming ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => runCleanup(item.key)}
                                className="h-9 px-3.5 rounded-xl bg-red-500 text-white text-xs font-semibold hover:bg-red-600 disabled:opacity-50 transition-colors"
                              >
                                {busy ? "Clearing..." : "Confirm"}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmAction(null)}
                                className="h-9 px-3 rounded-xl bg-white/[0.06] text-xs font-medium text-white/75 hover:text-white"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmAction(item.key)}
                              className={`h-9 px-3.5 rounded-xl border text-xs font-medium transition-colors ${
                                item.danger
                                  ? "bg-white/[0.05] border-white/10 text-red-400 hover:bg-red-500/15 hover:border-red-500/30"
                                  : "bg-white/[0.05] border-white/10 text-white/80 hover:bg-white/[0.12] hover:text-white"
                              }`}
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {activeSection === "reports" && (
              <ReportsAndAuditPanel
                actorId={profile.id}
                actorUsername={profile.username}
                totalMembers={profiles.length}
                onlineMembers={onlineUserIds.size}
                pendingCount={pendingAccounts.length}
                bannedCount={bannedUsers.size}
              />
            )}
          </div>
        </main>
      </div>
    </AppShell>
  );
};

export default Admin;
