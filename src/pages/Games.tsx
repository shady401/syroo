import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  Star,
  Trophy,
  History,
  Swords,
  Users,
  Sparkles,
  Flame,
  Play,
  KeyRound,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useGames } from "@/contexts/GamesContext";
import { GAME_DEFINITIONS, GAME_MAP } from "@/lib/games/catalog";
import { GLOBAL_CONVERSATION_ID } from "@/lib/chatLogic";
import { GameCardVisual } from "@/components/games/GameCardVisual";
import { UserAvatar } from "@/components/chat/UserAvatar";
import { ChatSkeleton } from "@/components/ChatSkeleton";
import type { GameId } from "@/lib/games/types";

type HubTab = "all" | "duel" | "party" | "favorites" | "history" | "leaderboards";

const Games = () => {
  const { profile, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    catalog,
    rooms,
    matches,
    stats,
    challenges,
    profilesById,
    createRoom,
    joinRoom,
    joinRoomByCode,
    toggleFavorite,
  } = useGames();

  const [tab, setTab] = useState<HubTab>("all");
  const [search, setSearch] = useState("");
  const [roomCode, setRoomCode] = useState("");

  useEffect(() => {
    const code = searchParams.get("code");
    if (code && profile) {
      void joinRoomByCode(code);
    }
  }, [searchParams, profile, joinRoomByCode]);

  const myStatsMap = useMemo(() => {
    const map: Record<string, (typeof stats)[number]> = {};
    if (!profile) return map;
    for (const s of stats) {
      if (s.user_id === profile.id) map[s.game_id] = s;
    }
    return map;
  }, [stats, profile]);

  const totals = useMemo(() => {
    let wins = 0;
    let losses = 0;
    let draws = 0;
    let score = 0;
    let bestStreak = 0;
    Object.values(myStatsMap).forEach((s) => {
      wins += s.wins;
      losses += s.losses;
      draws += s.draws;
      score += s.total_score;
      bestStreak = Math.max(bestStreak, s.best_streak);
    });
    return { wins, losses, draws, score, bestStreak };
  }, [myStatsMap]);

  const recentlyPlayed = useMemo(() => {
    return Object.values(myStatsMap)
      .filter((s) => s.last_played_at)
      .sort((a, b) => (b.last_played_at || "").localeCompare(a.last_played_at || ""))
      .slice(0, 4)
      .map((s) => GAME_MAP[s.game_id])
      .filter(Boolean);
  }, [myStatsMap]);

  const activeJoinableRooms = useMemo(
    () => rooms.filter((r) => r.status === "lobby" || r.status === "playing").slice(0, 8),
    [rooms]
  );

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GAME_DEFINITIONS.filter((g) => {
      const cfg = catalog[g.id];
      if (cfg && !cfg.is_enabled) return false;
      if (tab === "duel" && g.category !== "duel") return false;
      if (tab === "party" && g.category !== "party") return false;
      if (tab === "favorites" && !myStatsMap[g.id]?.is_favorite) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.subCategory.toLowerCase().includes(q)
      );
    });
  }, [catalog, tab, search, myStatsMap]);

  const leaderboard = useMemo(() => {
    const agg: Record<string, { userId: string; wins: number; matches: number; score: number }> = {};
    for (const s of stats) {
      if (!agg[s.user_id]) agg[s.user_id] = { userId: s.user_id, wins: 0, matches: 0, score: 0 };
      agg[s.user_id].wins += s.wins;
      agg[s.user_id].matches += s.matches_played;
      agg[s.user_id].score += s.total_score;
    }
    return Object.values(agg).sort((a, b) => b.wins - a.wins || b.score - a.score);
  }, [stats]);

  if (loading) return <ChatSkeleton />;
  if (!profile) return <Navigate to="/auth" replace />;

  const handleQuickPlay = (gameId: GameId) => {
    void createRoom({
      gameId,
      conversationKey: GLOBAL_CONVERSATION_ID,
      conversationDbId: null,
      postChatInvite: true,
    });
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim()) return;
    void joinRoomByCode(roomCode);
    setRoomCode("");
  };

  return (
    <div className="min-h-[100dvh] bg-black text-white flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 h-14 px-3 sm:px-6 bg-[#050507]/95 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate("/chats")}
            className="h-9 px-2.5 sm:px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white flex items-center gap-1.5 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Chats</span>
          </button>
          <span className="font-syne text-base font-bold tracking-tight text-white truncate">
            Games Hub
          </span>
        </div>

        <form onSubmit={handleJoinCode} className="flex items-center gap-1.5 shrink-0">
          <div className="relative">
            <KeyRound className="w-3.5 h-3.5 text-white/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              maxLength={8}
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="Room code"
              className="w-28 sm:w-36 h-9 pl-8 pr-2.5 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white font-mono placeholder:font-sans placeholder:text-white/35 focus:outline-none focus:border-white/30"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-3 rounded-lg bg-white text-black text-xs font-bold hover:bg-white/90"
          >
            Join
          </button>
        </form>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Compact Personal Stats Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#0b0b0f] border border-white/10 p-4">
            <p className="text-[11px] text-white/45">Record (W / L / D)</p>
            <p className="font-syne text-xl font-bold text-white mt-1 tabular-nums">
              {totals.wins} / {totals.losses} / {totals.draws}
            </p>
          </div>
          <div className="rounded-2xl bg-[#0b0b0f] border border-white/10 p-4">
            <p className="text-[11px] text-white/45">Total Points</p>
            <p className="font-syne text-xl font-bold text-white mt-1 tabular-nums">{totals.score}</p>
          </div>
          <div className="rounded-2xl bg-[#0b0b0f] border border-white/10 p-4">
            <p className="text-[11px] text-white/45">Best Streak</p>
            <p className="font-syne text-xl font-bold text-amber-300 mt-1 tabular-nums flex items-center gap-1.5">
              <Flame className="w-4 h-4" /> {totals.bestStreak}
            </p>
          </div>
          <div className="rounded-2xl bg-[#0b0b0f] border border-white/10 p-4">
            <p className="text-[11px] text-white/45">Live Rooms</p>
            <p className="font-syne text-xl font-bold text-emerald-400 mt-1 tabular-nums">{activeJoinableRooms.length}</p>
          </div>
        </section>

        {/* Active Lobbies */}
        {activeJoinableRooms.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-white/50">Live Rooms Now</h2>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {activeJoinableRooms.map((r) => {
                const g = GAME_MAP[r.game_id];
                return (
                  <div
                    key={r.id}
                    className="w-60 shrink-0 rounded-2xl bg-[#0d0d13] border border-white/10 p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white truncate">{g?.title || r.game_id}</span>
                      <span className="font-mono text-[10px] text-white/45">{r.room_code}</span>
                    </div>
                    <p className="text-[11px] text-white/50 tabular-nums">
                      {r.player_ids.length}/{r.max_players} players · {r.status === "lobby" ? "Waiting" : "In progress"}
                    </p>
                    <button
                      type="button"
                      onClick={() => void joinRoom(r.id, r.status === "playing")}
                      className="h-8 rounded-lg bg-white text-black text-xs font-bold hover:bg-white/90"
                    >
                      {r.status === "lobby" ? "Join Lobby" : "Spectate"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Daily Challenges */}
        {challenges.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-white/50">Daily Challenges</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {challenges.filter((c) => c.is_active).slice(0, 4).map((ch) => (
                <div
                  key={ch.id}
                  className="rounded-2xl bg-[#0b0b0f] border border-white/10 p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{ch.title}</p>
                    <p className="text-xs text-white/50 mt-0.5 truncate">{ch.description}</p>
                    <p className="text-[11px] text-amber-300 mt-1 tabular-nums">+{ch.reward_points} pts reward</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickPlay(ch.game_id)}
                    className="h-9 px-3.5 rounded-xl bg-white/[0.08] hover:bg-white text-white hover:text-black text-xs font-semibold transition-colors shrink-0"
                  >
                    Play
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recently Played */}
        {recentlyPlayed.length > 0 && tab === "all" && (
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-white/50">Recently Played</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {recentlyPlayed.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleQuickPlay(g.id)}
                  className="text-left rounded-2xl overflow-hidden border border-white/10 hover:border-white/25 transition-colors bg-[#0b0b0f] p-2 space-y-2"
                >
                  <GameCardVisual game={g} className="h-20" />
                  <p className="text-xs font-semibold text-white truncate px-1">{g.title}</p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Tabs & Search */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0a0a0e] border border-white/10 overflow-x-auto max-w-full">
              {(
                [
                  { id: "all", label: "All (25)", icon: Sparkles },
                  { id: "duel", label: "1v1 Duels", icon: Swords },
                  { id: "party", label: "Group Party", icon: Users },
                  { id: "favorites", label: "Favorites", icon: Star },
                  { id: "history", label: "History", icon: History },
                  { id: "leaderboards", label: "Leaderboards", icon: Trophy },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors ${
                      tab === item.id ? "bg-white text-black font-semibold" : "text-white/60 hover:text-white"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {tab !== "history" && tab !== "leaderboards" && (
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search games…"
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
                />
              </div>
            )}
          </div>

          {/* Game Grid */}
          {(tab === "all" || tab === "duel" || tab === "party" || tab === "favorites") && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredGames.map((g) => {
                const isFav = Boolean(myStatsMap[g.id]?.is_favorite);
                const s = myStatsMap[g.id];
                return (
                  <div
                    key={g.id}
                    className="rounded-2xl bg-[#0c0c11] border border-white/10 hover:border-white/25 transition-colors p-3 flex flex-col gap-3"
                  >
                    <div className="relative">
                      <GameCardVisual game={g} hideSubCategory />
                      <button
                        type="button"
                        onClick={() => void toggleFavorite(g.id)}
                        aria-label={isFav ? `Remove ${g.title} from favorites` : `Favorite ${g.title}`}
                        className="absolute top-2.5 right-2.5 h-7 w-7 rounded-lg bg-black/55 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white/70 hover:text-amber-300"
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? "fill-amber-400 text-amber-400" : ""}`} />
                      </button>
                    </div>
                    <div className="flex-1 space-y-1 px-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-syne text-sm font-bold text-white truncate">{g.title}</h3>
                        <span className="text-[10px] text-white/45 tabular-nums shrink-0">{g.subCategory} · {g.avgMinutes}m</span>
                      </div>
                      <p className="text-xs text-white/50 line-clamp-2">{g.description}</p>
                      {s && s.matches_played > 0 && (
                        <p className="text-[10px] text-white/40 tabular-nums pt-0.5">
                          {s.wins}W · {s.losses}L · {s.matches_played} played
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid={`hub-play-${g.id}`}
                      onClick={() => handleQuickPlay(g.id)}
                      className="h-9 w-full rounded-xl bg-white text-black text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/90 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{g.category === "duel" ? "Start 1v1 Room" : "Create Party Lobby"}</span>
                    </button>
                  </div>
                );
              })}
              {filteredGames.length === 0 && (
                <div className="col-span-full py-12 text-center text-sm text-white/45">
                  {tab === "favorites" ? "Star any game to pin it to your Favorites." : "No matching games found."}
                </div>
              )}
            </div>
          )}

          {/* Match History */}
          {tab === "history" && (
            <div className="rounded-2xl bg-[#0c0c11] border border-white/10 divide-y divide-white/[0.08] overflow-hidden">
              {matches.length === 0 ? (
                <p className="p-10 text-center text-xs text-white/45">No completed matches yet. Start a duel or party game!</p>
              ) : (
                matches.map((m) => {
                  const won = m.winner_ids.includes(profile.id);
                  const draw = m.winner_ids.length === 0;
                  return (
                    <div key={m.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{GAME_MAP[m.game_id]?.title || m.game_id}</p>
                        <p className="text-xs text-white/45 mt-0.5 tabular-nums">
                          {new Date(m.created_at).toLocaleString()} · {m.duration_seconds}s · {m.player_ids.length} players
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          draw ? "text-white/55" : won ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {draw ? "Draw" : won ? "Victory" : "Defeat"}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Leaderboards */}
          {tab === "leaderboards" && (
            <div className="rounded-2xl bg-[#0c0c11] border border-white/10 divide-y divide-white/[0.08] overflow-hidden">
              {leaderboard.length === 0 ? (
                <p className="p-10 text-center text-xs text-white/45">Leaderboard will fill up as players finish matches.</p>
              ) : (
                leaderboard.map((row, idx) => {
                  const p = profilesById[row.userId];
                  return (
                    <div key={row.userId} className="p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-bold text-white/45 w-5 tabular-nums">#{idx + 1}</span>
                        <UserAvatar name={p?.full_name || "Player"} avatarUrl={p?.avatar_url} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{p?.full_name || p?.username || "Player"}</p>
                          <p className="text-[11px] text-white/45 tabular-nums">{row.matches} matches played</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="text-sm font-bold text-white">{row.wins} W</p>
                        <p className="text-[11px] text-white/50">{row.score} pts</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default Games;
