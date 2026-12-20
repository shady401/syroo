export type DuelGameId =
  | "chess"
  | "rps"
  | "ttt"
  | "ultimate_ttt"
  | "connect_four"
  | "checkers"
  | "battleship"
  | "word_battle"
  | "reaction_race"
  | "memory_match"
  | "number_duel";

export type PartyGameId =
  | "ludo"
  | "live_quiz"
  | "impostor"
  | "draw_guess"
  | "bingo"
  | "word_chain"
  | "charades"
  | "emoji_decode"
  | "fastest_finger"
  | "mystery_roles"
  | "two_truths"
  | "who_knows_me"
  | "this_or_that"
  | "complete_story";

export type GameId = DuelGameId | PartyGameId;

export type GameCategory = "duel" | "party";

export type GameRoomStatus = "lobby" | "playing" | "finished" | "cancelled";

export interface GameDefinition {
  id: GameId;
  title: string;
  shortTitle: string;
  category: GameCategory;
  description: string;
  rulesSummary: string;
  minPlayers: number;
  maxPlayers: number;
  defaultPlayers: number;
  avgMinutes: number;
  turnSeconds: number;
  supportsSpectators: boolean;
  accentHex: string;
  accentBgClass: string;
  accentTextClass: string;
  subCategory: string;
}

export interface GameCatalogConfig {
  game_id: GameId;
  title: string;
  category: GameCategory;
  is_enabled: boolean;
  min_players: number;
  max_players: number;
  updated_at?: string;
}

export interface GameRoomRow {
  id: string;
  room_code: string;
  game_id: GameId;
  mode: GameCategory;
  conversation_key: string;
  conversation_id: string | null;
  host_id: string;
  status: GameRoomStatus;
  min_players: number;
  max_players: number;
  allow_spectators: boolean;
  player_ids: string[];
  spectator_ids: string[];
  ready_ids: string[];
  winner_ids: string[];
  scores: Record<string, number>;
  state: Record<string, unknown>;
  settings: Record<string, unknown>;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  updated_at: string;
}

export interface GameMatchRecord {
  id: string;
  room_id: string | null;
  game_id: GameId;
  mode: GameCategory;
  conversation_key: string;
  player_ids: string[];
  winner_ids: string[];
  scores: Record<string, number>;
  summary: Record<string, unknown>;
  duration_seconds: number;
  created_at: string;
}

export interface GamePlayerStats {
  user_id: string;
  game_id: GameId;
  wins: number;
  losses: number;
  draws: number;
  matches_played: number;
  total_score: number;
  current_streak: number;
  best_streak: number;
  is_favorite: boolean;
  last_played_at: string | null;
}

export interface GameDailyChallenge {
  id: string;
  challenge_date: string;
  game_id: GameId;
  title: string;
  description: string;
  target_count: number;
  reward_points: number;
  is_active: boolean;
  created_at: string;
}

export interface GameErrorLog {
  id: string;
  room_id: string | null;
  game_id: GameId | null;
  user_id: string | null;
  error_message: string;
  created_at: string;
}

export interface GameActionPayload {
  type: string;
  [key: string]: unknown;
}

export interface GameActionOutcome {
  ok: boolean;
  error?: string;
  nextState: Record<string, unknown>;
  finished?: boolean;
  winnerIds?: string[];
  scores?: Record<string, number>;
  summary?: Record<string, unknown>;
}

export interface GameInviteMessageMeta {
  roomId: string;
  roomCode: string;
  gameId: GameId;
  gameTitle: string;
  mode: GameCategory;
  hostId: string;
  hostName: string;
  maxPlayers: number;
  conversationKey: string;
  targetUserId?: string;
}

export type GameSignalKind =
  | "room_updated"
  | "room_request"
  | "game_invite"
  | "invite_declined"
  | "draw_stroke"
  | "room_closed"
  | "catalog_updated";

export interface GameSignalPayload {
  kind: GameSignalKind;
  roomId?: string;
  conversationKey?: string;
  gameId?: GameId;
  fromUserId: string;
  toUserId?: string;
  room?: GameRoomRow;
  invite?: GameInviteMessageMeta;
  stroke?: {
    points: Array<{ x: number; y: number }>;
    color: string;
    size: number;
    clear?: boolean;
  };
  sentAt: string;
}
