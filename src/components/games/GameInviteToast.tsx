import { Gamepad2, X } from "lucide-react";
import { useGames } from "@/contexts/GamesContext";
import { GAME_MAP } from "@/lib/games/catalog";

export const GameInviteToast = () => {
  const { pendingInvite, acceptPendingInvite, declinePendingInvite } = useGames();
  if (!pendingInvite) return null;

  const game = GAME_MAP[pendingInvite.gameId];
  const accent = game?.accentHex || "#38bdf8";

  return (
    <div
      data-testid="game-invite-toast"
      className="fixed top-4 right-4 z-[60] w-[min(340px,calc(100vw-2rem))] rounded-2xl bg-[#0d0d12]/95 backdrop-blur-xl border border-white/15 p-3.5 shadow-2xl space-y-3"
    >
      <div className="flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/10"
          style={{ backgroundColor: `${accent}22`, color: accent }}
        >
          <Gamepad2 className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-white truncate">
            {pendingInvite.hostName} invited you
          </p>
          <p className="text-[11px] text-white/60 truncate mt-0.5">
            {pendingInvite.gameTitle} · {pendingInvite.mode === "duel" ? "1v1 Duel" : `Lobby (${pendingInvite.maxPlayers}P)`}
          </p>
        </div>
        <button
          type="button"
          onClick={declinePendingInvite}
          aria-label="Dismiss invite"
          className="h-7 w-7 rounded-lg flex items-center justify-center text-white/45 hover:text-white hover:bg-white/10"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="accept-game-invite-btn"
          onClick={() => void acceptPendingInvite()}
          className="flex-1 h-9 rounded-xl bg-white text-black text-xs font-bold hover:bg-white/90 transition-colors"
        >
          {pendingInvite.mode === "duel" ? "Accept Duel" : "Join Lobby"}
        </button>
        <button
          type="button"
          onClick={declinePendingInvite}
          className="h-9 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white/75"
        >
          Decline
        </button>
      </div>
    </div>
  );
};
