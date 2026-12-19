import { useMemo, useState } from "react";
import { Plus, Trash2, Power, StopCircle, AlertTriangle, Trophy } from "lucide-react";
import { useGames } from "@/contexts/GamesContext";
import { GAME_DEFINITIONS, GAME_MAP } from "@/lib/games/catalog";
import type { GameId } from "@/lib/games/types";

export const AdminGamesPanel = () => {
  const {
    catalog,
    rooms,
    matches,
    challenges,
    errorLogs,
    profilesById,
    adminUpdateCatalog,
    adminEndRoom,
    adminSaveChallenge,
    adminDeleteChallenge,
    adminClearErrors,
  } = useGames();

  const [subTab, setSubTab] = useState<"overview" | "catalog" | "rooms" | "challenges" | "errors">("overview");
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newGameId, setNewGameId] = useState<GameId>("connect_four");
  const [newPoints, setNewPoints] = useState(150);

  const activeRooms = useMemo(
    () => rooms.filter((r) => r.status === "lobby" || r.status === "playing"),
    [rooms]
  );

  const activePlayers = useMemo(() => {
    const ids = new Set<string>();
    activeRooms.forEach((r) => r.player_ids.forEach((id) => ids.add(id)));
    return ids.size;
  }, [activeRooms]);

  const popularity = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of matches) counts[m.game_id] = (counts[m.game_id] || 0) + 1;
    for (const r of rooms) counts[r.game_id] = (counts[r.game_id] || 0) + 1;
    return Object.entries(counts)
      .map(([id, count]) => ({ id: id as GameId, title: GAME_MAP[id as GameId]?.title || id, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [matches, rooms]);

  const handleAddChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await adminSaveChallenge({
      id: crypto.randomUUID(),
      challenge_date: new Date().toISOString().slice(0, 10),
      game_id: newGameId,
      title: newTitle.trim(),
      description: newDesc.trim() || `Complete a live ${GAME_MAP[newGameId].title} match today.`,
      target_count: 1,
      reward_points: Math.max(50, Number(newPoints) || 100),
      is_active: true,
      created_at: new Date().toISOString(),
    });
    setNewTitle("");
    setNewDesc("");
  };

  const maxPop = popularity[0]?.count || 1;

  return (
    <section className="space-y-5">
      <div>
        <h1 className="font-syne text-xl font-bold text-white">Games Hub Management</h1>
        <p className="text-xs text-white/50 mt-0.5">
          Control all 25 games, monitor live multiplayer rooms, daily challenges, and validation errors.
        </p>
      </div>

      {/* Sub Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0a0a0a] border border-white/10 overflow-x-auto w-fit max-w-full">
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "catalog", label: `Catalog (${GAME_DEFINITIONS.length})` },
            { id: "rooms", label: `Active (${activeRooms.length})` },
            { id: "challenges", label: `Challenges (${challenges.length})` },
            { id: "errors", label: `Errors (${errorLogs.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`h-8 px-3 rounded-lg text-xs font-medium shrink-0 transition-colors ${
              subTab === tab.id ? "bg-white text-black font-semibold" : "text-white/60 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview */}
      {subTab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#0a0a0a] border border-white/10 p-4">
              <p className="text-xs text-white/50">Total Matches</p>
              <p className="text-2xl font-syne font-bold text-white mt-1 tabular-nums">{matches.length}</p>
            </div>
            <div className="rounded-xl bg-[#0a0a0a] border border-white/10 p-4">
              <p className="text-xs text-white/50">Active Rooms</p>
              <p className="text-2xl font-syne font-bold text-white mt-1 tabular-nums">{activeRooms.length}</p>
            </div>
            <div className="rounded-xl bg-[#0a0a0a] border border-white/10 p-4">
              <p className="text-xs text-white/50">Active Players</p>
              <p className="text-2xl font-syne font-bold text-white mt-1 tabular-nums">{activePlayers}</p>
            </div>
            <div className="rounded-xl bg-[#0a0a0a] border border-white/10 p-4">
              <p className="text-xs text-white/50">Top Game</p>
              <p className="text-base font-syne font-bold text-white mt-1.5 truncate">
                {popularity[0]?.title || "—"}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" /> Most Popular Games
            </h2>
            {popularity.length === 0 ? (
              <p className="text-xs text-white/45 py-4">No games played yet.</p>
            ) : (
              <div className="space-y-2.5">
                {popularity.map((item) => (
                  <div key={item.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-white/85">{item.title}</span>
                      <span className="text-white/50 tabular-nums">{item.count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(8, (item.count / maxPop) * 100)}%`,
                          backgroundColor: GAME_MAP[item.id]?.accentHex || "#38bdf8",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Catalog */}
      {subTab === "catalog" && (
        <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 overflow-hidden divide-y divide-white/[0.08]">
          {GAME_DEFINITIONS.map((def) => {
            const cfg = catalog[def.id] || {
              game_id: def.id,
              title: def.title,
              category: def.category,
              is_enabled: true,
              min_players: def.minPlayers,
              max_players: def.maxPlayers,
            };
            return (
              <div key={def.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{def.title}</p>
                  <p className="text-[11px] text-white/45">
                    {def.category === "duel" ? "1v1 Duel" : "Group Party"} · {def.subCategory}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <label className="flex items-center gap-1 text-[11px] text-white/55">
                    Min
                    <input
                      type="number"
                      min={2}
                      max={cfg.max_players}
                      value={cfg.min_players}
                      onChange={(e) =>
                        void adminUpdateCatalog({ ...cfg, min_players: Math.max(2, Number(e.target.value) || 2) })
                      }
                      className="w-12 h-8 px-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-white text-center tabular-nums"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[11px] text-white/55">
                    Max
                    <input
                      type="number"
                      min={cfg.min_players}
                      max={20}
                      value={cfg.max_players}
                      onChange={(e) =>
                        void adminUpdateCatalog({ ...cfg, max_players: Math.max(cfg.min_players, Math.min(20, Number(e.target.value) || cfg.min_players)) })
                      }
                      className="w-12 h-8 px-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-white text-center tabular-nums"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void adminUpdateCatalog({ ...cfg, is_enabled: !cfg.is_enabled })}
                    className={`h-8 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      cfg.is_enabled
                        ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                        : "bg-white/[0.05] border-white/10 text-white/45"
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {cfg.is_enabled ? "Enabled" : "Disabled"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Active Rooms */}
      {subTab === "rooms" && (
        <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 overflow-hidden divide-y divide-white/[0.08]">
          {activeRooms.length === 0 ? (
            <p className="p-8 text-center text-xs text-white/45">No active multiplayer rooms right now.</p>
          ) : (
            activeRooms.map((r) => (
              <div key={r.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {GAME_MAP[r.game_id]?.title || r.game_id} · <span className="font-mono text-white/60">{r.room_code}</span>
                  </p>
                  <p className="text-xs text-white/45 truncate mt-0.5">
                    Host: {profilesById[r.host_id]?.full_name || "Player"} · {r.player_ids.length}/{r.max_players} players · {r.status}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void adminEndRoom(r.id)}
                  className="h-8 px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <StopCircle className="w-3.5 h-3.5" /> End
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Challenges */}
      {subTab === "challenges" && (
        <div className="space-y-4">
          <form onSubmit={handleAddChallenge} className="rounded-2xl bg-[#0a0a0a] border border-white/10 p-4 space-y-3">
            <p className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> New Daily Challenge
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Challenge title"
                className="h-9 px-3 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white"
              />
              <select
                value={newGameId}
                onChange={(e) => setNewGameId(e.target.value as GameId)}
                className="h-9 px-3 rounded-lg bg-[#111116] border border-white/10 text-xs text-white"
              >
                {GAME_DEFINITIONS.map((g) => (
                  <option key={g.id} value={g.id}>{g.title}</option>
                ))}
              </select>
              <input
                type="number"
                value={newPoints}
                onChange={(e) => setNewPoints(Number(e.target.value))}
                placeholder="Reward pts"
                className="h-9 px-3 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="flex-1 h-9 px-3 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white"
              />
              <button type="submit" className="h-9 px-4 rounded-lg bg-white text-black text-xs font-semibold">
                Add
              </button>
            </div>
          </form>

          <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 overflow-hidden divide-y divide-white/[0.08]">
            {challenges.map((ch) => (
              <div key={ch.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{ch.title}</p>
                  <p className="text-xs text-white/45 truncate">{ch.description} · +{ch.reward_points} pts</p>
                </div>
                <button
                  type="button"
                  onClick={() => void adminDeleteChallenge(ch.id)}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-white/45 hover:text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error Logs */}
      {subTab === "errors" && (
        <div className="space-y-3">
          {errorLogs.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void adminClearErrors()}
                className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-white/80"
              >
                Clear Logs
              </button>
            </div>
          )}
          <div className="rounded-2xl bg-[#0a0a0a] border border-white/10 overflow-hidden divide-y divide-white/[0.08]">
            {errorLogs.length === 0 ? (
              <p className="p-8 text-center text-xs text-white/45">No game validation or session errors recorded.</p>
            ) : (
              errorLogs.map((log) => (
                <div key={log.id} className="p-3.5 flex items-start gap-2.5 text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-white/90">{log.error_message}</p>
                    <p className="text-white/40 mt-0.5">
                      {log.game_id || "system"} · {new Date(log.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
};
