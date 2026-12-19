import {
  Crown,
  Hand,
  Grid3x3,
  LayoutGrid,
  CircleDot,
  Shield,
  Crosshair,
  Type,
  Zap,
  Brain,
  Hash,
  Dices,
  HelpCircle,
  UserX,
  PenTool,
  Ticket,
  Link2,
  Drama,
  Smile,
  Timer,
  EyeOff,
  Scale,
  Heart,
  ArrowLeftRight,
  BookOpen,
} from "lucide-react";
import type { GameDefinition, GameId } from "@/lib/games/types";

const GAME_ICON: Record<GameId, typeof Crown> = {
  chess: Crown,
  rps: Hand,
  ttt: Grid3x3,
  ultimate_ttt: LayoutGrid,
  connect_four: CircleDot,
  checkers: Shield,
  battleship: Crosshair,
  word_battle: Type,
  reaction_race: Zap,
  memory_match: Brain,
  number_duel: Hash,
  ludo: Dices,
  live_quiz: HelpCircle,
  impostor: UserX,
  draw_guess: PenTool,
  bingo: Ticket,
  word_chain: Link2,
  charades: Drama,
  emoji_decode: Smile,
  fastest_finger: Timer,
  mystery_roles: EyeOff,
  two_truths: Scale,
  who_knows_me: Heart,
  this_or_that: ArrowLeftRight,
  complete_story: BookOpen,
};

export function getGameIcon(gameId: GameId) {
  return GAME_ICON[gameId] || Crown;
}

interface GameCardVisualProps {
  game: GameDefinition;
  compact?: boolean;
  hideSubCategory?: boolean;
  className?: string;
}

export const GameCardVisual = ({ game, compact = false, hideSubCategory = false, className = "" }: GameCardVisualProps) => {
  const Icon = getGameIcon(game.id);
  const accent = game.accentHex;

  return (
    <div
      className={`relative overflow-hidden select-none bg-[#0a0a0c] ${compact ? "h-16 w-16 rounded-xl" : "h-28 w-full rounded-xl"} ${className}`}
      style={{
        backgroundImage: `radial-gradient(circle at 80% 15%, ${accent}33 0%, transparent 55%), linear-gradient(135deg, ${accent}16 0%, #09090b 65%)`,
      }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 240 120"
        className="absolute inset-0 w-full h-full opacity-[0.22] pointer-events-none"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern id={`g-grid-${game.id}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke={accent} strokeWidth="0.6" strokeOpacity="0.45" />
          </pattern>
        </defs>
        <rect width="240" height="120" fill={`url(#g-grid-${game.id})`} />
        <circle cx="200" cy="24" r="46" fill="none" stroke={accent} strokeWidth="1" strokeOpacity="0.5" />
        <circle cx="200" cy="24" r="28" fill="none" stroke={accent} strokeWidth="0.8" strokeOpacity="0.35" strokeDasharray="3 4" />
      </svg>

      {!compact && (
        <div className="relative z-10 h-full w-full p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center border border-white/10 backdrop-blur-sm"
              style={{ backgroundColor: `${accent}22`, color: accent }}
            >
              <Icon className="w-[18px] h-[18px]" />
            </div>
            {!hideSubCategory && (
              <span className="text-[10px] font-medium tracking-wide uppercase text-white/55">
                {game.subCategory}
              </span>
            )}
          </div>
          <div className="flex items-end justify-between gap-2">
            <span className="font-syne text-sm font-bold text-white leading-tight truncate">
              {game.shortTitle}
            </span>
            <span className="text-[10px] text-white/50 tabular-nums shrink-0">
              {game.category === "duel" ? "1v1" : `${game.minPlayers}–${game.maxPlayers}P`}
            </span>
          </div>
        </div>
      )}

      {compact && (
        <div className="relative z-10 h-full w-full flex items-center justify-center" style={{ color: accent }}>
          <Icon className="w-7 h-7" />
        </div>
      )}
    </div>
  );
};
