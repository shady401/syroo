import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { getRandomAvatarUrl } from "@/lib/avatarApi";
import {
  loadDemoStore,
  getDemoSessionUserId,
  setDemoSessionUserId,
  subscribeDemoStore,
} from "@/lib/demoStore";
import type { UserProfile } from "@/components/chat/types";
import type { User } from "@supabase/supabase-js";

const buildFallbackProfile = (u: User): UserProfile => {
  const email = (u.email || "").toLowerCase();
  const metaUsername =
    typeof u.user_metadata?.username === "string" && u.user_metadata.username.trim()
      ? u.user_metadata.username.trim().toLowerCase()
      : (email.split("@")[0] || `user_${u.id.slice(0, 6)}`).replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase();
  const metaFullName =
    typeof u.user_metadata?.full_name === "string" && u.user_metadata.full_name.trim()
      ? u.user_metadata.full_name.trim()
      : metaUsername;
  const metaAvatar =
    typeof u.user_metadata?.avatar_url === "string" && u.user_metadata.avatar_url.trim()
      ? u.user_metadata.avatar_url.trim()
      : getRandomAvatarUrl(metaUsername);

  return {
    id: u.id,
    username: metaUsername,
    full_name: metaFullName,
    email,
    avatar_url: metaAvatar,
    is_admin: false,
    approval_status: "pending",
  };
};

interface BanInfo {
  reason?: string;
  banned_by?: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  setProfile: (profile: UserProfile) => void;
  refreshProfile: () => Promise<void>;
  loading: boolean;
  isBanned: boolean;
  banInfo: BanInfo;
  handleLogout: () => Promise<void>;
  handleBanned: (info: BanInfo) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfileState] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [isBanned, setIsBanned] = useState(false);
  const [banInfo, setBanInfo] = useState<BanInfo>({});

  // Sync preview session when Supabase env vars are not configured
  const syncDemoAuth = useCallback(() => {
    const store = loadDemoStore();
    const params = new URLSearchParams(window.location.search);
    let uid = getDemoSessionUserId();

    if (!uid && params.get("autostart") === "1") {
      const adminProfile = store.profiles.find((p) => p.is_admin) || store.profiles[0];
      if (adminProfile) {
        uid = adminProfile.id;
        setDemoSessionUserId(uid);
      }
    }

    if (!uid) {
      setUser(null);
      setProfileState(null);
      setIsBanned(false);
      setBanInfo({});
      setAuthLoading(false);
      setProfileLoading(false);
      return;
    }

    const found = store.profiles.find((p) => p.id === uid) || null;
    if (!found) {
      setDemoSessionUserId(null);
      setUser(null);
      setProfileState(null);
      setAuthLoading(false);
      return;
    }

    setUser((prev) =>
      prev && prev.id === found.id && prev.email === found.email
        ? prev
        : ({ id: found.id, email: found.email } as User)
    );
    setProfileState((prev) => {
      if (
        prev &&
        prev.id === found.id &&
        prev.username === found.username &&
        prev.full_name === found.full_name &&
        prev.email === found.email &&
        prev.avatar_url === found.avatar_url &&
        prev.is_admin === found.is_admin &&
        prev.is_moderator === found.is_moderator &&
        prev.approval_status === found.approval_status &&
        prev.updated_at === found.updated_at
      ) {
        return prev;
      }
      return found;
    });
    if (!found.is_admin) {
      const ban = store.bannedUsers[found.username.toLowerCase()];
      if (ban) {
        setIsBanned(true);
        setBanInfo({ reason: ban.reason, banned_by: ban.banned_by });
      } else {
        setIsBanned(false);
        setBanInfo({});
      }
    } else {
      setIsBanned(false);
      setBanInfo({});
    }
    setAuthLoading(false);
    setProfileLoading(false);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      syncDemoAuth();
      return subscribeDemoStore(syncDemoAuth);
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (!session?.user) {
        setProfileState(null);
        setIsBanned(false);
      }
      setAuthLoading(false);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [syncDemoAuth]);

  const fetchSupabaseProfile = useCallback(async (u: User): Promise<UserProfile | null> => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", u.id)
        .maybeSingle();

      if (data) {
        let loadedProfile = data as UserProfile;
        const explicitlyRemoved = u.user_metadata?.avatar_removed === true;
        if (!loadedProfile.avatar_url && !explicitlyRemoved) {
          const metaUrl =
            typeof u.user_metadata?.avatar_url === "string" &&
            u.user_metadata.avatar_url.trim()
              ? u.user_metadata.avatar_url.trim()
              : "";
          const assignedAvatar = metaUrl || getRandomAvatarUrl(loadedProfile.username);
          const { data: updatedProfile } = await supabase
            .from("profiles")
            .update({ avatar_url: assignedAvatar })
            .eq("id", u.id)
            .select("*")
            .maybeSingle();
          if (updatedProfile) {
            loadedProfile = updatedProfile as UserProfile;
          } else {
            loadedProfile = { ...loadedProfile, avatar_url: assignedAvatar };
          }
          if (!metaUrl) {
            supabase.auth
              .updateUser({ data: { avatar_url: assignedAvatar } })
              .catch(() => {});
          }
        }
        return loadedProfile;
      }

      const fallback = buildFallbackProfile(u);
      if (!error) {
        const { data: inserted } = await supabase
          .from("profiles")
          .insert({
            id: fallback.id,
            username: fallback.username,
            full_name: fallback.full_name,
            email: fallback.email,
            avatar_url: fallback.avatar_url,
            is_admin: false,
            approval_status: "pending",
          })
          .select("*")
          .maybeSingle();

        return (inserted as UserProfile) || fallback;
      }
      return fallback;
    } catch {
      return buildFallbackProfile(u);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    if (!user) {
      setProfileState(null);
      setProfileLoading(false);
      return;
    }

    let cancelled = false;
    setProfileLoading(true);

    fetchSupabaseProfile(user).then((loaded) => {
      if (!cancelled && loaded) {
        setProfileState(loaded);
        setProfileLoading(false);
      }
    });

    const channel = supabase
      .channel(`my-profile-${user.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${user.id}` },
        (payload) => {
          if (payload.new && !cancelled) {
            setProfileState(payload.new as UserProfile);
          }
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [user, fetchSupabaseProfile]);

  useEffect(() => {
    if (!isSupabaseConfigured || !profile) return;
    if (profile.is_admin) {
      setIsBanned(false);
      setBanInfo({});
      return;
    }

    const matchKeys = new Set(
      [profile.id.toLowerCase(), profile.username.toLowerCase(), profile.full_name.toLowerCase()].filter(Boolean)
    );

    const checkBanStatus = async () => {
      const { data: rows } = await supabase
        .from("banned_users")
        .select("*")
        .eq("is_banned", true);

      const match = (rows || []).find((r) =>
        matchKeys.has((r.banned_user || "").toLowerCase())
      );

      if (match) {
        setIsBanned(true);
        setBanInfo({
          reason: match.reason || "No reason provided",
          banned_by: match.banned_by,
        });
      } else {
        setIsBanned(false);
        setBanInfo({});
      }
    };

    checkBanStatus();

    const channel = supabase
      .channel("syroo-index-ban-rt")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "banned_users" },
        (payload) => {
          const row = payload.new as
            | { banned_user?: string; is_banned?: boolean; reason?: string; banned_by?: string }
            | undefined;
          if (row && row.banned_user && matchKeys.has(row.banned_user.toLowerCase())) {
            if (row.is_banned) {
              setIsBanned(true);
              setBanInfo({
                reason: row.reason || "No reason provided",
                banned_by: row.banned_by,
              });
            } else {
              setIsBanned(false);
              setBanInfo({});
            }
          }
        }
      )
      .subscribe();

    const modChannel = supabase
      .channel("syroo-moderation-rt")
      .on("broadcast", { event: "moderation" }, (payload) => {
        const evt = payload.payload as
          | { action?: string; targetUsername?: string; targetUserId?: string; reason?: string; actor?: string }
          | undefined;
        if (!evt) return;
        const isMe =
          (evt.targetUserId && evt.targetUserId.toLowerCase() === profile.id.toLowerCase()) ||
          (evt.targetUsername && matchKeys.has(evt.targetUsername.toLowerCase()));
        if (!isMe) return;
        if (evt.action === "ban") {
          setIsBanned(true);
          setBanInfo({
            reason: evt.reason || "Banned by admin",
            banned_by: evt.actor,
          });
        } else if (evt.action === "unban") {
          setIsBanned(false);
          setBanInfo({});
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(modChannel);
    };
  }, [profile]);

  const refreshProfile = useCallback(async () => {
    if (!isSupabaseConfigured) {
      syncDemoAuth();
      return;
    }
    if (!user) return;
    const loaded = await fetchSupabaseProfile(user);
    if (loaded) setProfileState(loaded);
  }, [user, fetchSupabaseProfile, syncDemoAuth]);

  const handleLogout = useCallback(async () => {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith("login_recorded_"))
      .forEach((k) => sessionStorage.removeItem(k));
    if (!isSupabaseConfigured) {
      setDemoSessionUserId(null);
      setUser(null);
      setProfileState(null);
      setIsBanned(false);
      return;
    }
    await supabase.auth.signOut();
    setUser(null);
    setProfileState(null);
    setIsBanned(false);
  }, []);

  const handleBanned = useCallback((info: BanInfo) => {
    setIsBanned(true);
    setBanInfo(info);
  }, []);

  const setProfile = useCallback((next: UserProfile) => {
    setProfileState(next);
  }, []);

  const loading = authLoading || (Boolean(user) && profileLoading && !profile);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        setProfile,
        refreshProfile,
        loading,
        isBanned,
        banInfo,
        handleLogout,
        handleBanned,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
};
