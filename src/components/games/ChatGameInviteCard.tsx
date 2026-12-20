import { Gamepad2, Users, Eye, Play } from "lucide-react";
import { useGames } from "@/contexts/GamesContext";
import { GAME_MAP } from "@/lib/games/catalog";
import type { GameInviteMessageMeta } from "@/lib/games/types";

interface ChatGameInviteCardProps {
  meta: GameInviteMessageMeta;
  isMine: boolean;
}

export const ChatGameInviteCard = ({ meta, isMine }: ChatGameInviteCardProps) => {
  const { rooms, joinRoom, openRoom } = useGames();
  const game = GAME_MAP[meta.gameId];
  const liveRoom = rooms.find((r) => r.id === meta.roomId);
  const accent = game?.accentHex || "#38bdf8";

  const status = liveRoom?.status ?? "lobby";
  const count = liveRoom?.player_ids.length ?? 1;
  const maxP = liveRoom?.max_players ?? meta.maxPlayers;

  const handleAction = (asSpectator = false) => {
    if (status === "finished" && liveRoom) {
      openRoom(liveRoom.id);
      return;
    }
    void joinRoom(meta.roomId, asSpectator, meta);
  };

  return (
    <div
      data-testid={`chat-game-invite-${meta.roomCode}`}
      className={`w-[260px] sm:w-[290px] rounded-2xl border overflow-hidden ${
        isMine ? "bg-[#111217] border-white/15" : "bg-[#0e0f14] border-white/15"
      }`}
    >
      <div
        className="px-3.5 py-2.5 flex items-center gap-2.5 border-b border-white/[0.08]"
        style={{ backgroundImage: `linear-gradient(120deg, ${accent}25 0%, transparent 75%)` }}
      >
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border border-white/10"
          style={{ backgroundColor: `${accent}22`, color: accent }}
        >
          <Gamepad2 className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="font-syne text-xs font-bold text-white truncate">{meta.gameTitle}</p>
          <p className="text-[10px] text-white/55 truncate">
            {meta.mode === "duel" ? "1v1 Duel" : "Group Party"} · #{meta.roomCode}
          </p>
        </div>
      </div>

      <div className="p-3 space-y-2.5">
        <div className="flex items-center justify-between text-[11px] text-white/60">
          <span className="truncate">Host: <strong className="text-white/90">{meta.hostName}</strong></span>
          <span className="flex items-center gap-1 tabular-nums shrink-0">
            <Users className="w-3 h-3" /> {count}/{maxP}
          </span>
        </div>

        {status === "cancelled" ? (
          <div className="h-8 rounded-lg bg-white/[0.05] text-white/40 text-xs font-medium flex items-center justify-center">
            Session ended
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleAction(false)}
              className="flex-1 h-8 rounded-lg bg-white text-black text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/90 transition-colors"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>
                {status === "finished"
                  ? "View Results"
                  : status === "playing"
                    ? "Open Match"
                    : meta.mode === "duel"
                      ? isMine
                        ? "Open Lobby"
                        : "Accept"
                      : "Join Lobby"}
              </span>
            </button>
            {status === "playing" && liveRoom?.allow_spectators && (
              <button
                type="button"
                onClick={() => handleAction(true)}
                aria-label="Spectate match"
                className="h-8 w-8 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-white/80 flex items-center justify-center"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
