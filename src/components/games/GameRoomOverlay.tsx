import { useEffect, useMemo, useState } from "react";
import {
  X,
  Copy,
  Check,
  Volume2,
  VolumeX,
  Trophy,
  RotateCcw,
  LogOut,
  Users,
  Eye,
  Play,
  Minimize2,
  Timer,
  Crown,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useGames } from "@/contexts/GamesContext";
import { GAME_MAP } from "@/lib/games/catalog";
import { sanitizeGameStateForViewer } from "@/lib/games/engines";
import { UserAvatar } from "@/components/chat/UserAvatar";
import { toast } from "@/hooks/use-toast";
import { GameCardVisual } from "./GameCardVisual";
import { DuelBoards } from "./boards/DuelBoards";
import { PartyBoards } from "./boards/PartyBoards";

export const GameRoomOverlay = () => {
  const { profile } = useAuth();
  const {
    activeRoom,
    isRoomOpen,
    profilesById,
    isSoundMuted,
    toggleSoundMute,
    closeRoomOverlay,
    leaveRoom,
    toggleReady,
    startActiveRoom,
    dispatchAction,
    broadcastDrawStroke,
    lastRemoteStroke,
    rematchActiveRoom,
  } = useGames();

  const [copiedCode, setCopiedCode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(30);

  const game = activeRoom ? GAME_MAP[activeRoom.game_id] : null;
  const viewerId = profile?.id ?? "";
  const isSpectator = activeRoom ? !activeRoom.player_ids.includes(viewerId) : false;
  const isHost = activeRoom?.host_id === viewerId;

  const sanitizedState = useMemo(() => {
    if (!activeRoom) return {};
    return sanitizeGameStateForViewer(activeRoom.game_id, activeRoom.state || {}, viewerId);
  }, [activeRoom, viewerId]);

  useEffect(() => {
    if (!activeRoom || !game || activeRoom.status !== "playing") return;
    setSecondsLeft(game.turnSeconds);
    const t = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [activeRoom?.updated_at, activeRoom?.status, game]);

  if (!isRoomOpen || !activeRoom || !game || !profile) return null;

  const handleCopyCode = async () => {
    const shareUrl = `${window.location.origin}/games?code=${activeRoom.room_code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedCode(true);
      toast({ title: "Invite link copied!", description: `Room code: ${activeRoom.room_code}` });
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      toast({ title: `Room code: ${activeRoom.room_code}` });
    }
  };

  const nameOf = (id: string) => profilesById[id]?.full_name || profilesById[id]?.username || "Player";

  const sortedLeaderboard = [...activeRoom.player_ids].sort(
    (a, b) => (activeRoom.scores[b] || 0) - (activeRoom.scores[a] || 0)
  );

  const canStart = activeRoom.player_ids.length >= activeRoom.min_players;
  const amReady = activeRoom.ready_ids.includes(viewerId);

  return (
    <div
      data-testid="game-room-overlay"
      className="fixed inset-0 z-50 bg-[#050507]/95 backdrop-blur-xl flex flex-col overflow-hidden"
    >
      {/* Top Bar */}
      <header className="h-14 px-3 sm:px-5 border-b border-white/10 bg-[#07070a] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0">
            <GameCardVisual game={game} compact className="h-8 w-8 rounded-lg" />
          </div>
          <div className="min-w-0">
            <p className="font-syne text-sm font-bold text-white truncate leading-tight">{game.title}</p>
            <p className="text-[11px] text-white/45 truncate tabular-nums">
              {activeRoom.room_code} · {activeRoom.status === "lobby" ? "Lobby" : activeRoom.status === "playing" ? "Live Match" : "Finished"}
              {isSpectator ? " · Spectating" : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeRoom.status === "playing" && (
            <span className="hidden sm:flex items-center gap-1 px-2.5 h-8 rounded-lg bg-white/[0.05] border border-white/10 text-xs text-white/75 tabular-nums">
              <Timer className="w-3.5 h-3.5" style={{ color: game.accentHex }} />
              {secondsLeft}s
            </span>
          )}
          <button
            type="button"
            onClick={toggleSoundMute}
            aria-label={isSoundMuted ? "Unmute game sound" : "Mute game sound"}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors"
          >
            {isSoundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={closeRoomOverlay}
            title="Minimize to chat"
            aria-label="Minimize to chat"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void leaveRoom()}
            title="Leave game room"
            aria-label="Leave game room"
            className="h-8 px-2.5 rounded-lg flex items-center gap-1 text-xs font-medium text-rose-400 hover:bg-rose-500/15 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </header>

      {/* Main Stage */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 sm:py-8">
        <div className="max-w-3xl mx-auto">
          {/* ── LOBBY PHASE ── */}
          {activeRoom.status === "lobby" && (
            <div className="space-y-6">
              <div className="rounded-3xl overflow-hidden border border-white/10 bg-[#0b0b0f] p-4 sm:p-6 space-y-5">
                <GameCardVisual game={game} className="h-36 sm:h-44" />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-syne text-xl sm:text-2xl font-bold text-white">{game.title}</h2>
                    <p className="text-xs text-white/55 mt-1">{game.rulesSummary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="h-10 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-2 shrink-0"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span className="font-mono tracking-wider">{activeRoom.room_code}</span>
                  </button>
                </div>

                {/* Player Slots */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-white/55">
                    <span className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" /> Players ({activeRoom.player_ids.length}/{activeRoom.max_players})
                    </span>
                    <span>Min {activeRoom.min_players} to start</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {Array.from({ length: Math.min(activeRoom.max_players, 8) }, (_, idx) => {
                      const pid = activeRoom.player_ids[idx];
                      const p = pid ? profilesById[pid] : null;
                      const ready = pid ? activeRoom.ready_ids.includes(pid) : false;
                      const slotHost = pid === activeRoom.host_id;
                      return (
                        <div
                          key={idx}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                            pid ? "bg-white/[0.04] border-white/15" : "bg-black/30 border-dashed border-white/10"
                          }`}
                        >
                          {pid ? (
                            <>
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar name={p?.full_name || "Player"} avatarUrl={p?.avatar_url} size="sm" />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-white truncate flex items-center gap-1">
                                    <span>{p?.full_name || p?.username || "Player"}</span>
                                    {slotHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                  </p>
                                  <p className="text-[11px] text-white/45 truncate">
                                    {pid === viewerId ? "You" : `@${p?.username || "player"}`}
                                  </p>
                                </div>
                              </div>
                              <span className={`text-[11px] font-semibold shrink-0 ${ready ? "text-emerald-400" : "text-white/40"}`}>
                                {ready ? "Ready" : "Waiting"}
                              </span>
                            </>
                          ) : (
                            <span className="text-xs text-white/30 py-1.5">Waiting for player…</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {activeRoom.spectator_ids.length > 0 && (
                  <p className="text-xs text-white/50 flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" /> {activeRoom.spectator_ids.length} spectating
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  {!isSpectator && !isHost && (
                    <button
                      type="button"
                      onClick={() => void toggleReady()}
                      className={`h-11 flex-1 rounded-xl text-sm font-semibold border transition-colors ${
                        amReady
                          ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                          : "bg-white/[0.06] border-white/15 text-white hover:bg-white/[0.12]"
                      }`}
                    >
                      {amReady ? "Ready ✓" : "Mark Ready"}
                    </button>
                  )}
                  {isHost && (
                    <button
                      type="button"
                      data-testid="start-game-btn"
                      disabled={!canStart}
                      onClick={() => void startActiveRoom()}
                      className="h-11 flex-1 rounded-xl bg-white text-black text-sm font-bold flex items-center justify-center gap-2 hover:bg-white/90 disabled:opacity-40 transition-colors"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>{canStart ? "Start Game" : `Waiting (${activeRoom.player_ids.length}/${activeRoom.min_players})`}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={closeRoomOverlay}
                    className="h-11 px-5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-white/75"
                  >
                    Return to Chat
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── PLAYING PHASE ── */}
          {activeRoom.status === "playing" && (
            <div className="space-y-5">
              {/* Compact player scoreboard strip */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {sortedLeaderboard.map((pid) => {
                  const p = profilesById[pid];
                  return (
                    <div
                      key={pid}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0c0c10] border border-white/10 shrink-0"
                    >
                      <UserAvatar name={p?.full_name || "Player"} avatarUrl={p?.avatar_url} size="xs" />
                      <div className="leading-tight">
                        <p className="text-xs font-semibold text-white truncate max-w-[100px]">
                          {pid === viewerId ? "You" : p?.full_name || p?.username || "Player"}
                        </p>
                        <p className="text-[10px] text-white/50 tabular-nums">{activeRoom.scores[pid] || 0} pts</p>
                      </div>
                    </div>
                  );
                })}
                {activeRoom.spectator_ids.length > 0 && (
                  <span className="text-[11px] text-white/45 flex items-center gap-1 px-2 shrink-0">
                    <Eye className="w-3.5 h-3.5" /> {activeRoom.spectator_ids.length}
                  </span>
                )}
              </div>

              {/* Game Surface */}
              <div className="rounded-3xl bg-[#0a0a0e] border border-white/10 p-4 sm:p-6">
                {activeRoom.mode === "duel" ? (
                  <DuelBoards
                    room={activeRoom}
                    viewerId={viewerId}
                    profilesById={profilesById}
                    state={sanitizedState}
                    onAction={dispatchAction}
                    isSpectator={isSpectator}
                  />
                ) : (
                  <PartyBoards
                    room={activeRoom}
                    viewerId={viewerId}
                    profilesById={profilesById}
                    state={sanitizedState}
                    onAction={dispatchAction}
                    isSpectator={isSpectator}
                    broadcastDrawStroke={broadcastDrawStroke}
                    lastRemoteStroke={lastRemoteStroke}
                  />
                )}
              </div>
            </div>
          )}

          {/* ── FINISHED PHASE ── */}
          {activeRoom.status === "finished" && (
            <div className="rounded-3xl bg-[#0b0b0f] border border-white/10 p-6 sm:p-8 text-center space-y-6">
              <div
                className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center border border-white/15"
                style={{ backgroundColor: `${game.accentHex}22`, color: game.accentHex }}
              >
                <Trophy className="w-8 h-8" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-widest text-white/45">Match Complete</p>
                <h2 className="font-syne text-2xl sm:text-3xl font-bold text-white mt-1">
                  {activeRoom.winner_ids.length === 0
                    ? "It's a Draw!"
                    : activeRoom.winner_ids.includes(viewerId)
                      ? "Victory!"
                      : `${nameOf(activeRoom.winner_ids[0])} Wins!`}
                </h2>
              </div>

              <div className="max-w-sm mx-auto space-y-2 text-left">
                {sortedLeaderboard.map((pid, idx) => (
                  <div
                    key={pid}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border ${
                      activeRoom.winner_ids.includes(pid)
                        ? "bg-amber-500/10 border-amber-400/35"
                        : "bg-white/[0.03] border-white/10"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 text-sm text-white">
                      <span className="text-xs font-bold text-white/45 tabular-nums w-4">#{idx + 1}</span>
                      <UserAvatar name={nameOf(pid)} avatarUrl={profilesById[pid]?.avatar_url} size="xs" />
                      <span className="truncate">{nameOf(pid)}{pid === viewerId ? " (You)" : ""}</span>
                    </span>
                    <span className="text-xs font-bold text-white tabular-nums">{activeRoom.scores[pid] || 0} pts</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row justify-center gap-2.5">
                {!isSpectator && (
                  <button
                    type="button"
                    data-testid="rematch-btn"
                    onClick={() => void rematchActiveRoom()}
                    className="h-11 px-6 rounded-xl bg-white text-black text-sm font-bold flex items-center justify-center gap-2 hover:bg-white/90"
                  >
                    <RotateCcw className="w-4 h-4" /> Rematch
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeRoomOverlay}
                  className="h-11 px-6 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-sm font-medium text-white"
                >
                  Return to Chat
                </button>
              </div>
            </div>
          )}

          {/* ── CANCELLED ── */}
          {activeRoom.status === "cancelled" && (
            <div className="rounded-3xl bg-[#0b0b0f] border border-white/10 p-8 text-center space-y-4">
              <X className="w-8 h-8 text-white/35 mx-auto" />
              <p className="font-syne text-lg font-bold text-white">This session has ended</p>
              <button
                type="button"
                onClick={() => void leaveRoom()}
                className="h-10 px-5 rounded-xl bg-white text-black text-xs font-semibold"
              >
                Back to Chat
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
