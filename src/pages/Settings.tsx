import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AVATAR_STYLES, getRandomAvatarUrl, getSuggestedAvatarList } from "@/lib/avatarApi";
import type { UserProfile } from "@/components/chat/types";
import { UserAvatar } from "@/components/chat/UserAvatar";
import BannedPage from "@/components/BannedPage";
import PendingApprovalPage from "@/components/PendingApprovalPage";
import { SettingsSkeleton } from "@/components/ChatSkeleton";
import { getProfileRoleLabel, isApprovedProfile } from "@/lib/chatLogic";
import { PWAInstallCard } from "@/components/pwa/PWAInstallCard";
import { NotificationSettingsCard } from "@/components/notifications/NotificationSettingsCard";
import { AppearanceSettingsCard } from "@/components/settings/AppearanceSettingsCard";
import { PrivacyAndSafetyCard } from "@/components/settings/PrivacyAndSafetyCard";
import {
  createDefaultPreferences,
  loadUserPreferences,
  saveUserPreferences,
  type SyrooUserPreferences,
} from "@/lib/preferences/userPreferences";
import {
  getBlockedIdsByUser,
  loadSafetyStore,
  subscribeSafetyStore,
  toggleUserBlock,
} from "@/lib/safety/safetyStore";
import { loadDemoStore } from "@/lib/demoStore";
import { AppShell } from "@/components/layout/AppShell";
import {
  Camera,
  Check,
  Loader2,
  Trash2,
  LogOut,
  Eye,
  EyeOff,
  Shuffle,
  Sparkles,
  Shield,
} from "lucide-react";

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB

type SettingsSection =
  | "profile"
  | "appearance"
  | "privacy"
  | "email"
  | "security"
  | "notifications"
  | "app";

const NAV_ITEMS: { id: SettingsSection; label: string }[] = [
  { id: "profile", label: "Public Profile" },
  { id: "appearance", label: "Appearance" },
  { id: "privacy", label: "Privacy & Safety" },
  { id: "email", label: "Email Address" },
  { id: "security", label: "Password & Security" },
  { id: "notifications", label: "Notifications" },
  { id: "app", label: "Install App" },
];

const Settings = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile, setProfile, refreshProfile, loading, isBanned, banInfo, handleLogout } = useAuth();

  const [activeSection, setActiveSection] = useState<SettingsSection>(() => {
    const param = searchParams.get("section") as SettingsSection | null;
    return param && NAV_ITEMS.some((i) => i.id === param) ? param : "profile";
  });
  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [username, setUsername] = useState(profile?.username || "");
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || "");
  const [email, setEmail] = useState(profile?.email || "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [isDraggingAvatar, setIsDraggingAvatar] = useState(false);
  const [avatarStyleFilter, setAvatarStyleFilter] = useState<string>("all");
  const [avatarBatch, setAvatarBatch] = useState(0);
  const [selectingSuggestedUrl, setSelectingSuggestedUrl] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [profileStatus, setProfileStatus] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [emailStatus, setEmailStatus] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [passwordStatus, setPasswordStatus] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [userPrefs, setUserPrefs] = useState<SyrooUserPreferences>(() => createDefaultPreferences());
  const [blockedProfiles, setBlockedProfiles] = useState<UserProfile[]>([]);

  useEffect(() => {
    if (!profile?.id) return;
    setUserPrefs(loadUserPreferences(profile.id));
  }, [profile?.id]);

  useEffect(() => {
    if (!profile?.id) return;
    const syncBlocked = () => {
      const store = loadSafetyStore();
      const ids = getBlockedIdsByUser(store.blocks, profile.id);
      if (ids.length === 0) {
        setBlockedProfiles([]);
        return;
      }
      const demo = loadDemoStore();
      const matched = demo.profiles.filter((p) => ids.includes(p.id));
      setBlockedProfiles(matched);
    };
    syncBlocked();
    return subscribeSafetyStore(syncBlocked);
  }, [profile?.id]);

  useEffect(() => {
    const param = searchParams.get("section") as SettingsSection | null;
    if (!param || !NAV_ITEMS.some((i) => i.id === param)) return;
    setActiveSection(param);
    const id = `settings-${param}`;
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "auto", block: "start" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [searchParams]);

  const updateUserPrefs = useCallback(
    (updater: (prev: SyrooUserPreferences) => SyrooUserPreferences) => {
      setUserPrefs((prev) => saveUserPreferences(updater(prev), profile?.id));
    },
    [profile?.id]
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  const suggestedAvatars = useMemo(
    () => getSuggestedAvatarList(avatarStyleFilter, avatarBatch, profile?.username),
    [avatarStyleFilter, avatarBatch, profile?.username]
  );

  const applySuggestedAvatar = useCallback(
    async (nextUrl: string) => {
      if (!profile || uploadingAvatar || selectingSuggestedUrl) return;
      setSelectingSuggestedUrl(nextUrl);
      setProfileStatus(null);
      try {
        const { data: updated, error } = await supabase
          .from("profiles")
          .update({ avatar_url: nextUrl })
          .eq("id", profile.id)
          .select("*")
          .single();

        if (error) throw error;

        supabase.auth
          .updateUser({ data: { avatar_url: nextUrl, avatar_removed: false } })
          .catch(() => {});

        setAvatarUrl(nextUrl);
        setProfile(updated as UserProfile);
        setProfileStatus({ type: "ok", msg: "Profile icon updated." });
      } catch (err: unknown) {
        setProfileStatus({
          type: "err",
          msg: err instanceof Error ? err.message : "Failed to update profile icon.",
        });
      } finally {
        setSelectingSuggestedUrl(null);
      }
    },
    [profile, uploadingAvatar, selectingSuggestedUrl, setProfile]
  );

  const handlePickRandomAvatar = useCallback(() => {
    const randomUrl = getRandomAvatarUrl(profile?.username);
    void applySuggestedAvatar(randomUrl);
  }, [profile?.username, applySuggestedAvatar]);

  // Sync form fields when profile finishes loading
  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || "");
    setUsername(profile.username || "");
    setAvatarUrl(profile.avatar_url || "");
    setEmail(profile.email || "");
  }, [profile]);

  const uploadAvatarFile = useCallback(
    async (file: File) => {
      if (!profile) return;
      if (!file.type.startsWith("image/")) {
        setProfileStatus({ type: "err", msg: "Please select or drop a valid image file (PNG, JPG, WebP, GIF)." });
        return;
      }
      if (file.size > MAX_AVATAR_BYTES) {
        setProfileStatus({ type: "err", msg: "Profile image must be 5 MB or smaller." });
        return;
      }

      setUploadingAvatar(true);
      setProfileStatus(null);

      try {
        const mimeExt = file.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
        const nameExt = file.name?.includes(".") ? file.name.split(".").pop() : "";
        const ext = (nameExt || mimeExt || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
        const filePath = `${profile.id}/${Date.now()}.${ext}`;

        let publicUrl = "";
        const { error: avatarBucketErr } = await supabase.storage
          .from("avatars")
          .upload(filePath, file, { upsert: true, contentType: file.type });

        if (!avatarBucketErr) {
          const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);
          publicUrl = data.publicUrl;
        } else {
          const fallbackPath = `avatars/${filePath}`;
          const { error: fallbackErr } = await supabase.storage
            .from("chat-images")
            .upload(fallbackPath, file, { upsert: true, contentType: file.type });
          if (fallbackErr) throw fallbackErr;
          const { data } = supabase.storage.from("chat-images").getPublicUrl(fallbackPath);
          publicUrl = data.publicUrl;
        }

        setAvatarUrl(publicUrl);

        const { data: updated, error: updateErr } = await supabase
          .from("profiles")
          .update({ avatar_url: publicUrl })
          .eq("id", profile.id)
          .select("*")
          .single();

        if (updateErr) throw updateErr;
        supabase.auth
          .updateUser({ data: { avatar_url: publicUrl, avatar_removed: false } })
          .catch(() => {});
        setProfile(updated as UserProfile);
        setProfileStatus({ type: "ok", msg: "Profile picture updated." });
      } catch (err: unknown) {
        setProfileStatus({
          type: "err",
          msg: err instanceof Error ? err.message : "Failed to upload avatar.",
        });
      } finally {
        setUploadingAvatar(false);
      }
    },
    [profile, setProfile]
  );

  // Support Ctrl+V / Cmd+V pasting an image anywhere on Settings to update profile DP
  useEffect(() => {
    if (!profile || isBanned) return;
    const handlePaste = (e: ClipboardEvent) => {
      if (uploadingAvatar) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void uploadAvatarFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [profile, isBanned, uploadingAvatar, uploadAvatarFile]);

  if (loading) {
    return <SettingsSkeleton />;
  }

  if (!user || !profile) {
    return <Navigate to="/auth" replace />;
  }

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

  const jumpToSection = (section: SettingsSection) => {
    setActiveSection(section);
    const el = document.getElementById(`settings-${section}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file) return;
    await uploadAvatarFile(file);
  };

  const handleAvatarDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingAvatar) setIsDraggingAvatar(true);
  };

  const handleAvatarDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDraggingAvatar(false);
    }
  };

  const handleAvatarDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingAvatar(false);
    if (uploadingAvatar) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      await uploadAvatarFile(file);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    setProfileStatus(null);
    try {
      const { data: updated, error } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", profile.id)
        .select("*")
        .single();
      if (error) throw error;
      supabase.auth
        .updateUser({ data: { avatar_url: null, avatar_removed: true } })
        .catch(() => {});
      setAvatarUrl("");
      setProfile(updated as UserProfile);
      setProfileStatus({ type: "ok", msg: "Profile picture removed." });
    } catch (err: unknown) {
      setProfileStatus({
        type: "err",
        msg: err instanceof Error ? err.message : "Failed to remove avatar.",
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanUsername = username.trim().replace(/^@+/, "").toLowerCase();
    const cleanAvatarUrl = avatarUrl.trim();

    if (cleanName.length < 2) {
      setProfileStatus({ type: "err", msg: "Display name must be at least 2 characters." });
      return;
    }
    if (!USERNAME_REGEX.test(cleanUsername)) {
      setProfileStatus({
        type: "err",
        msg: "Username must be 3–24 characters (letters, numbers, underscores).",
      });
      return;
    }
    if (cleanAvatarUrl && !/^https?:\/\//i.test(cleanAvatarUrl)) {
      setProfileStatus({ type: "err", msg: "Avatar URL must start with https:// or http://." });
      return;
    }

    setSavingProfile(true);
    setProfileStatus(null);

    try {
      const { data: updated, error } = await supabase
        .from("profiles")
        .update({
          full_name: cleanName,
          username: cleanUsername,
          avatar_url: cleanAvatarUrl || null,
        })
        .eq("id", profile.id)
        .select("*")
        .single();

      if (error) {
        if (error.code === "23505") {
          setProfileStatus({ type: "err", msg: "That username is already taken." });
        } else {
          setProfileStatus({ type: "err", msg: error.message });
        }
        setSavingProfile(false);
        return;
      }

      supabase.auth
        .updateUser({
          data: {
            username: cleanUsername,
            full_name: cleanName,
            avatar_url: cleanAvatarUrl || null,
            avatar_removed: !cleanAvatarUrl,
          },
        })
        .catch(() => {});

      setProfile(updated as UserProfile);
      setProfileStatus({ type: "ok", msg: "Profile details saved." });
    } catch (err: unknown) {
      setProfileStatus({
        type: "err",
        msg: err instanceof Error ? err.message : "Failed to save profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setEmailStatus({ type: "err", msg: "Enter a valid email address." });
      return;
    }
    if (cleanEmail === profile.email.toLowerCase()) {
      setEmailStatus({ type: "err", msg: "That is already your current email." });
      return;
    }

    setSavingEmail(true);
    setEmailStatus(null);

    try {
      const { data, error } = await supabase.auth.updateUser({ email: cleanEmail });
      if (error) throw error;

      if (data.user?.email?.toLowerCase() === cleanEmail) {
        const { data: updated } = await supabase
          .from("profiles")
          .update({ email: cleanEmail })
          .eq("id", profile.id)
          .select("*")
          .single();
        if (updated) setProfile(updated as UserProfile);
        setEmailStatus({ type: "ok", msg: "Email address updated." });
      } else {
        setEmailStatus({
          type: "ok",
          msg: "Confirmation link sent to your new email. Confirm it to complete the change.",
        });
      }
    } catch (err: unknown) {
      setEmailStatus({
        type: "err",
        msg: err instanceof Error ? err.message : "Failed to update email.",
      });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setPasswordStatus({ type: "err", msg: "Password must be at least 6 characters." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ type: "err", msg: "Passwords do not match." });
      return;
    }

    setSavingPassword(true);
    setPasswordStatus(null);

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      setConfirmPassword("");
      setPasswordStatus({ type: "ok", msg: "Password updated successfully." });
    } catch (err: unknown) {
      setPasswordStatus({
        type: "err",
        msg: err instanceof Error ? err.message : "Failed to update password.",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const onSignOutClick = async () => {
    await handleLogout();
    navigate("/auth", { replace: true });
  };

  return (
    <AppShell activeNav="settings" fullHeight>
      {/* Top Navbar */}
      <header className="shrink-0 h-14 border-b border-white/[0.08] bg-[#050505]/95 backdrop-blur-md z-30">
        <div className="w-full h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <span className="font-syne text-base font-bold tracking-tight text-white truncate">
            Settings
          </span>

          <div className="flex items-center gap-2 shrink-0">
            {(profile.is_admin || profile.is_moderator) && (
              <button
                type="button"
                onClick={() => navigate("/admin")}
                className="md:hidden inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{profile.is_admin ? "Admin" : "Mod"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSignOutClick}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-white/15 text-xs font-medium text-neutral-300 hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Section Tabs */}
      <div className="md:hidden shrink-0 border-b border-white/10 bg-[#050505] px-3 py-2 z-20">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10 overflow-x-auto scrollbar-none">
          {([
            { id: "profile", label: "Profile" },
            { id: "appearance", label: "Theme" },
            { id: "privacy", label: "Privacy" },
            { id: "email", label: "Email" },
            { id: "security", label: "Security" },
            { id: "notifications", label: "Alerts" },
            { id: "app", label: "App" },
          ] as const).map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpToSection(item.id)}
                className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? "bg-white text-black font-semibold" : "text-white/60 hover:text-white"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body Wrapper (Desktop Sidebar + Scrollable Content) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar Panel (PC / Desktop) */}
        <aside className="hidden md:flex w-52 lg:w-56 shrink-0 border-r border-white/[0.08] bg-[#050505] flex-col justify-between p-4 overflow-y-auto">
          <div className="space-y-6">
            {/* Compact User Identity */}
            <div className="flex items-center gap-3 pb-5 border-b border-white/10">
              <UserAvatar name={fullName || username} avatarUrl={avatarUrl} size="md" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{profile.full_name}</p>
                <p className="text-xs text-neutral-400 truncate mt-0.5">
                  @{profile.username}
                  <span className="mx-1.5 text-neutral-600" aria-hidden="true">·</span>
                  <span>{profile.is_admin ? "Admin" : profile.is_moderator ? "Mod" : "Member"}</span>
                </p>
              </div>
            </div>

            {/* Navigation Links */}
            <nav aria-label="Settings navigation" className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => jumpToSection(item.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    activeSection === item.id
                      ? "bg-white/10 text-white"
                      : "text-neutral-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="pt-4 border-t border-white/10 text-xs text-neutral-500 space-y-1">
            <p>Role: {getProfileRoleLabel(profile)}</p>
          </div>
        </aside>

        {/* Scrollable Main Content */}
        <div className="flex-1 overflow-y-auto min-w-0">
          <main className="w-full max-w-3xl mx-auto px-4 sm:px-8 py-6 sm:py-10 pb-24 md:pb-10">
          {/* Page Heading */}
          <div className="pb-8 border-b border-white/10">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Account Settings
            </h1>
            <p className="text-sm text-neutral-400 mt-1.5">
              Manage your public profile, sign-in email, and password for Syroo.
            </p>
          </div>

          {/* Form Sections */}
          <div className="pt-8 space-y-12">
            {/* Section 1: Public Profile */}
            <section id="settings-profile" className="scroll-mt-20 space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-white">Public Profile</h2>
                <p className="text-sm text-neutral-400 mt-1">
                  This information is visible to other members in Syroo.
                </p>
              </div>

              {/* Avatar Row — supports click, drag & drop, and Ctrl+V paste */}
              <div
                onDragOver={handleAvatarDragOver}
                onDragLeave={handleAvatarDragLeave}
                onDrop={handleAvatarDrop}
                className={`flex flex-col sm:flex-row sm:items-center gap-5 p-4 rounded-2xl border transition-colors ${
                  isDraggingAvatar
                    ? "border-white bg-white/10 border-dashed"
                    : "border-white/10 bg-[#0a0a0a]"
                }`}
              >
                <div className="relative shrink-0 w-fit">
                  <UserAvatar name={fullName || username} avatarUrl={avatarUrl} size="xl" />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-white text-black flex items-center justify-center border-2 border-black hover:bg-neutral-200 transition-colors disabled:opacity-50"
                    title="Upload profile picture"
                    aria-label="Upload profile picture"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarUpload}
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{profile.full_name}</p>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    @{profile.username}
                    <span className="mx-1.5 text-neutral-600" aria-hidden="true">·</span>
                    <span>{getProfileRoleLabel(profile)}</span>
                  </p>
                  <div className="flex items-center gap-2.5 mt-3.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingAvatar}
                      className="px-3.5 py-2 rounded-lg bg-white/10 border border-white/15 text-xs font-medium text-white hover:bg-white/15 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {uploadingAvatar ? "Uploading..." : "Upload photo"}
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        disabled={uploadingAvatar}
                        className="px-3.5 py-2 rounded-lg border border-white/10 text-xs font-medium text-neutral-400 hover:text-white hover:border-white/25 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-2.5">
                    {isDraggingAvatar
                      ? "Drop image here to update your profile picture"
                      : "Drag & drop an image here, or press Ctrl+V to paste from clipboard."}
                  </p>
                </div>
              </div>

              {/* Suggested API Icons Gallery (DiceBear v9) */}
              <div className="p-4 rounded-2xl border border-white/10 bg-[#0a0a0a] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Suggested Icons</h3>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Choose any icon from all available styles or pick a random one.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handlePickRandomAvatar}
                      disabled={uploadingAvatar || Boolean(selectingSuggestedUrl)}
                      className="px-3 py-1.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-40 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Random</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAvatarBatch((b) => b + 1)}
                      disabled={uploadingAvatar || Boolean(selectingSuggestedUrl)}
                      className="px-3 py-1.5 rounded-lg border border-white/15 text-xs font-medium text-neutral-300 hover:text-white hover:border-white/30 hover:bg-white/5 disabled:opacity-40 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Shuffle</span>
                    </button>
                  </div>
                </div>

                {/* Style Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setAvatarStyleFilter("all")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 border ${
                      avatarStyleFilter === "all"
                        ? "bg-white text-black border-white"
                        : "bg-black text-neutral-400 border-white/10 hover:text-white hover:border-white/25"
                    }`}
                  >
                    All ({AVATAR_STYLES.length})
                  </button>
                  {AVATAR_STYLES.map((style) => (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => setAvatarStyleFilter(style.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 border ${
                        avatarStyleFilter === style.id
                          ? "bg-white text-black border-white"
                          : "bg-black text-neutral-400 border-white/10 hover:text-white hover:border-white/25"
                      }`}
                    >
                      {style.label}
                    </button>
                  ))}
                </div>

                {/* Icons Grid */}
                <div className="grid grid-cols-5 sm:grid-cols-8 gap-2.5">
                  {suggestedAvatars.map((item) => {
                    const isSelected = avatarUrl === item.url;
                    const isApplying = selectingSuggestedUrl === item.url;
                    return (
                      <button
                        key={item.url}
                        type="button"
                        onClick={() => void applySuggestedAvatar(item.url)}
                        disabled={uploadingAvatar || Boolean(selectingSuggestedUrl)}
                        title={`${item.label} icon`}
                        aria-label={`Use ${item.label} icon`}
                        aria-pressed={isSelected}
                        className={`group relative aspect-square rounded-full overflow-hidden bg-neutral-900 border transition-all focus:outline-none focus:ring-2 focus:ring-white ${
                          isSelected
                            ? "border-white ring-2 ring-white ring-offset-2 ring-offset-[#0a0a0a]"
                            : "border-white/15 hover:border-white/60 hover:scale-105"
                        }`}
                      >
                        <img
                          src={item.url}
                          alt={`${item.label} avatar`}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {isApplying && (
                          <span className="absolute inset-0 bg-black/70 flex items-center justify-center">
                            <Loader2 className="w-4 h-4 text-white animate-spin" />
                          </span>
                        )}
                        {isSelected && !isApplying && (
                          <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-white text-black flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Profile Details Form */}
              <form onSubmit={handleSaveProfile} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="settings-full-name" className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Display Name
                    </label>
                    <input
                      id="settings-full-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      maxLength={40}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0a0a] border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="settings-username" className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Username
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 text-sm">
                        @
                      </span>
                      <input
                        id="settings-username"
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ""))}
                        maxLength={24}
                        className="w-full pl-8 pr-3.5 py-2.5 rounded-xl bg-[#0a0a0a] border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="settings-avatar-url" className="block text-xs font-medium text-neutral-300 mb-1.5">
                    Profile Picture URL (optional)
                  </label>
                  <input
                    id="settings-avatar-url"
                    type="url"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0a0a] border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                  />
                </div>

                {profileStatus && (
                  <p
                    className={`text-xs ${
                      profileStatus.type === "ok" ? "text-white" : "text-red-400"
                    }`}
                  >
                    {profileStatus.msg}
                  </p>
                )}

                <div>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-40 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {savingProfile ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>Save Profile</span>
                  </button>
                </div>
              </form>
            </section>

            {/* Appearance & Chat Customization */}
            <section id="settings-appearance" className="scroll-mt-20 pt-10 border-t border-white/10 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Appearance & Chat Themes</h2>
                <p className="text-sm text-neutral-400 mt-1">
                  Customize themes, bubble styles, wallpapers, accent colors, fonts, and sounds.
                </p>
              </div>
              <AppearanceSettingsCard
                appearance={userPrefs.appearance}
                onPatch={(patch) =>
                  updateUserPrefs((prev) => ({
                    ...prev,
                    appearance: { ...prev.appearance, ...patch },
                  }))
                }
              />
            </section>

            {/* Privacy & Safety */}
            <section id="settings-privacy" className="scroll-mt-20 pt-10 border-t border-white/10 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Privacy & Safety</h2>
                <p className="text-sm text-neutral-400 mt-1">
                  Control profile visibility, who can contact you, receipts, and blocked accounts.
                </p>
              </div>
              <PrivacyAndSafetyCard
                privacy={userPrefs.privacy}
                blockedProfiles={blockedProfiles}
                onChange={(privacy) => updateUserPrefs((prev) => ({ ...prev, privacy }))}
                onUnblock={(targetId) => toggleUserBlock(profile.id, targetId)}
              />
            </section>

            {/* Section 2: Email Address */}
            <section id="settings-email" className="scroll-mt-20 pt-10 border-t border-white/10 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Email Address</h2>
                <p className="text-sm text-neutral-400 mt-1">
                  Used to sign in to your account and receive account notifications.
                </p>
              </div>

              <form onSubmit={handleSaveEmail} className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#0a0a0a] border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                    required
                  />
                  <button
                    type="submit"
                    disabled={savingEmail}
                    className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/20 text-white text-xs font-semibold hover:bg-white hover:text-black disabled:opacity-40 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    {savingEmail && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Update Email</span>
                  </button>
                </div>

                {emailStatus && (
                  <p className={`text-xs ${emailStatus.type === "ok" ? "text-white" : "text-red-400"}`}>
                    {emailStatus.msg}
                  </p>
                )}
              </form>
            </section>

            {/* Section 3: Password & Security */}
            <section id="settings-security" className="scroll-mt-20 pt-10 border-t border-white/10 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-white">Password & Security</h2>
                  <p className="text-sm text-neutral-400 mt-1">
                    Update your password anytime. Use at least 6 characters.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="text-xs text-neutral-400 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1"
                >
                  {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showPasswords ? "Hide" : "Show"}</span>
                </button>
              </div>

              <form onSubmit={handleSavePassword} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="settings-new-password" className="block text-xs font-medium text-neutral-300 mb-1.5">
                      New Password
                    </label>
                    <input
                      id="settings-new-password"
                      type={showPasswords ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0a0a] border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-confirm-password" className="block text-xs font-medium text-neutral-300 mb-1.5">
                      Confirm New Password
                    </label>
                    <input
                      id="settings-confirm-password"
                      type={showPasswords ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      autoComplete="new-password"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a0a0a] border border-white/15 text-sm text-white placeholder:text-neutral-600 focus:border-white outline-none transition-colors"
                    />
                  </div>
                </div>

                {passwordStatus && (
                  <p
                    className={`text-xs ${
                      passwordStatus.type === "ok" ? "text-white" : "text-red-400"
                    }`}
                  >
                    {passwordStatus.msg}
                  </p>
                )}

                <div>
                  <button
                    type="submit"
                    disabled={savingPassword || !newPassword}
                    className="px-4 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-xs font-semibold hover:bg-white hover:text-black disabled:opacity-40 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Update Password</span>
                  </button>
                </div>
              </form>
            </section>

            {/* Section 4: Notifications */}
            <section id="settings-notifications" className="scroll-mt-20 pt-10 border-t border-white/10 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Notifications</h2>
                <p className="text-sm text-neutral-400 mt-1">
                  Get alerts for incoming voice/video calls and new messages when Syroo is in the background.
                </p>
              </div>
              <NotificationSettingsCard />
            </section>

            {/* Section 5: Install App (PWA) */}
            <section id="settings-app" className="scroll-mt-20 pt-10 border-t border-white/10 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Install App</h2>
                <p className="text-sm text-neutral-400 mt-1">
                  Download Syroo to your phone or desktop as a standalone app.
                </p>
              </div>
              <PWAInstallCard testId="settings-pwa-install-btn" showDownloadPageLink />
            </section>

            {/* Session / Sign Out Row */}
            <section className="pt-10 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6">
              <div>
                <h2 className="text-sm font-semibold text-white">Session</h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Signed in as {profile.email} · {getProfileRoleLabel(profile)}
                </p>
              </div>
              <button
                type="button"
                onClick={onSignOutClick}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-red-500/35 text-red-400 hover:bg-red-500/15 text-xs font-medium transition-colors whitespace-nowrap shrink-0 w-fit"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </section>
          </div>
        </main>
        </div>
      </div>
    </AppShell>
  );
};

export default Settings;
