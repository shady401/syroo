import { useMemo, useState } from "react";
import { X, Search, Users, Swords, Sparkles } from "lucide-react";
import { useGames } from "@/contexts/GamesContext";
import { DUEL_GAMES, PARTY_GAMES } from "@/lib/games/catalog";
import type { GameCategory, GameId } from "@/lib/games/types";
import { GameCardVisual } from "./GameCardVisual";

interface GamePickerModalProps {
  open: boolean;
  onClose: () => void;
  mode: GameCategory;
  conversationKey: string;
  conversationDbId?: string | null;
  conversationTitle: string;
  targetUserId?: string;
}

export const GamePickerModal = ({
  open,
  onClose,
  mode,
  conversationKey,
  conversationDbId,
  conversationTitle,
  targetUserId,
}: GamePickerModalProps) => {
  const { catalog, createRoom } = useGames();
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<GameId | null>(null);
  const [playerLimits, setPlayerLimits] = useState<Record<string, number>>({});

  const games = useMemo(() => {
    const base = mode === "duel" ? DUEL_GAMES : PARTY_GAMES;
    const q = search.trim().toLowerCase();
    return base.filter((g) => {
      const cfg = catalog[g.id];
      if (cfg && !cfg.is_enabled) return false;
      if (!q) return true;
      return g.title.toLowerCase().includes(q) || g.subCategory.toLowerCase().includes(q);
    });
  }, [catalog, mode, search]);

  if (!open) return null;

  const handleLaunch = async (gameId: GameId, maxP: number) => {
    setBusyId(gameId);
    try {
      const room = await createRoom({
        gameId,
        conversationKey,
        conversationDbId,
        maxPlayers: maxP,
        targetUserId,
        postChatInvite: true,
      });
      if (room) onClose();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={mode === "duel" ? "Start a 1v1 game" : "Create a group game lobby"}
        className="w-full sm:max-w-2xl max-h-[86dvh] bg-[#09090c] border border-white/10 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-syne text-base sm:text-lg font-bold text-white flex items-center gap-2">
              {mode === "duel" ? <Swords className="w-4 h-4 text-sky-400" /> : <Sparkles className="w-4 h-4 text-violet-400" />}
              <span>{mode === "duel" ? "Challenge to a 1v1 Duel" : "Launch Group Party Game"}</span>
            </h2>
            <p className="text-xs text-white/50 truncate mt-0.5">
              {mode === "duel" ? `Send an interactive invite to ${conversationTitle}` : `Create a live lobby inside ${conversationTitle}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close game picker"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 sm:px-5 py-3 border-b border-white/[0.06]">
          <div className="relative">
            <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${mode === "duel" ? "1v1 duels" : "party games"}…`}
              className="w-full h-9 pl-9 pr-3 rounded-xl bg-white/[0.05] border border-white/10 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {games.map((g) => {
            const cfg = catalog[g.id];
            const minP = cfg?.min_players ?? g.minPlayers;
            const maxAllowed = cfg?.max_players ?? g.maxPlayers;
            const selectedLimit = playerLimits[g.id] ?? Math.min(g.defaultPlayers, maxAllowed);
            const isBusy = busyId === g.id;
            return (
              <div
                key={g.id}
                className="rounded-2xl bg-[#0f0f14] border border-white/10 hover:border-white/25 transition-colors p-2.5 flex flex-col gap-2.5"
              >
                <GameCardVisual game={g} />
                <div className="px-1 space-y-1 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{g.title}</p>
                  <p className="text-[11px] text-white/50 line-clamp-2">{g.description}</p>
                </div>
                <div className="flex items-center gap-2 px-1 pt-1">
                  {mode === "party" && maxAllowed > minP && (
                    <label className="flex items-center gap-1 text-[11px] text-white/60 bg-white/[0.05] border border-white/10 rounded-lg px-2 h-9 shrink-0">
                      <Users className="w-3 h-3" />
                      <select
                        value={selectedLimit}
                        onChange={(e) => setPlayerLimits((prev) => ({ ...prev, [g.id]: Number(e.target.value) }))}
                        className="bg-transparent text-white text-[11px] focus:outline-none"
                      >
                        {Array.from({ length: maxAllowed - minP + 1 }, (_, i) => minP + i).map((n) => (
                          <option key={n} value={n} className="bg-[#0e0e11] text-white">{n}P</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button
                    type="button"
                    data-testid={`pick-game-${g.id}`}
                    disabled={isBusy}
                    onClick={() => void handleLaunch(g.id, mode === "duel" ? 2 : selectedLimit)}
                    className="flex-1 h-9 rounded-xl bg-white text-black text-xs font-semibold hover:bg-white/90 disabled:opacity-50 transition-colors"
                  >
                    {isBusy ? "Sending…" : mode === "duel" ? "Send Invite" : "Create Lobby"}
                  </button>
                </div>
              </div>
            );
          })}
          {games.length === 0 && (
            <div className="col-span-full py-12 text-center text-xs text-white/45">
              No games match your search.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
