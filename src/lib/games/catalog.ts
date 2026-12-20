import type { GameCatalogConfig, GameDailyChallenge, GameDefinition, GameId } from "./types";

export const GAME_DEFINITIONS: GameDefinition[] = [
  // ── A. 1v1 Duel Games (11) ─────────────────────────────────────────────────
  {
    id: "chess",
    title: "Chess",
    shortTitle: "Chess",
    category: "duel",
    subCategory: "Strategy",
    description: "Classic full-rules chess with check, checkmate, castling, and promotion.",
    rulesSummary: "Play White vs Black. Illegal moves are blocked automatically. Checkmate the king to win.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 12,
    turnSeconds: 90,
    supportsSpectators: true,
    accentHex: "#38bdf8",
    accentBgClass: "from-sky-500/20 via-sky-500/5 to-transparent",
    accentTextClass: "text-sky-400",
  },
  {
    id: "rps",
    title: "Rock Paper Scissors",
    shortTitle: "RPS",
    category: "duel",
    subCategory: "Quick Duel",
    description: "Simultaneous hidden picks revealed together. First to 3 wins.",
    rulesSummary: "Rock beats Scissors, Scissors beats Paper, Paper beats Rock. Opponent pick stays hidden until both lock in.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 2,
    turnSeconds: 20,
    supportsSpectators: true,
    accentHex: "#a78bfa",
    accentBgClass: "from-violet-500/20 via-violet-500/5 to-transparent",
    accentTextClass: "text-violet-400",
  },
  {
    id: "ttt",
    title: "Tic Tac Toe",
    shortTitle: "TTT",
    category: "duel",
    subCategory: "Classic",
    description: "Fast 3×3 X vs O showdown with instant turn sync.",
    rulesSummary: "Line up three of your marks horizontally, vertically, or diagonally before your opponent.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 2,
    turnSeconds: 25,
    supportsSpectators: true,
    accentHex: "#22d3ee",
    accentBgClass: "from-cyan-500/20 via-cyan-500/5 to-transparent",
    accentTextClass: "text-cyan-400",
  },
  {
    id: "ultimate_ttt",
    title: "Ultimate Tic Tac Toe",
    shortTitle: "Ultimate TTT",
    category: "duel",
    subCategory: "Strategy",
    description: "9 nested boards where your move sends your rival to the next grid.",
    rulesSummary: "Win 3 mini-boards in a row. Playing cell index i forces your opponent into mini-board i.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 8,
    turnSeconds: 40,
    supportsSpectators: true,
    accentHex: "#818cf8",
    accentBgClass: "from-indigo-500/20 via-indigo-500/5 to-transparent",
    accentTextClass: "text-indigo-400",
  },
  {
    id: "connect_four",
    title: "Connect Four",
    shortTitle: "Connect 4",
    category: "duel",
    subCategory: "Classic",
    description: "Drop glowing discs into a 7×6 gravity rack and chain 4 in a row.",
    rulesSummary: "Take turns dropping tokens into any column. First to align 4 horizontally, vertically, or diagonally wins.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 4,
    turnSeconds: 30,
    supportsSpectators: true,
    accentHex: "#f472b6",
    accentBgClass: "from-pink-500/20 via-pink-500/5 to-transparent",
    accentTextClass: "text-pink-400",
  },
  {
    id: "checkers",
    title: "Checkers",
    shortTitle: "Checkers",
    category: "duel",
    subCategory: "Strategy",
    description: "8×8 diagonal captures, king promotions, and mandatory jump chains.",
    rulesSummary: "Move diagonally forward, jump enemy pieces to capture them, and reach the back row to crown a King.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 8,
    turnSeconds: 45,
    supportsSpectators: true,
    accentHex: "#fb7185",
    accentBgClass: "from-rose-500/20 via-rose-500/5 to-transparent",
    accentTextClass: "text-rose-400",
  },
  {
    id: "battleship",
    title: "Battleship",
    shortTitle: "Battleship",
    category: "duel",
    subCategory: "Tactics",
    description: "Hide your naval fleet on an 8×8 grid and sink the enemy armada.",
    rulesSummary: "Place or auto-randomize your ships, then take turns firing torpedoes. Enemy ships stay hidden.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 7,
    turnSeconds: 35,
    supportsSpectators: false,
    accentHex: "#2dd4bf",
    accentBgClass: "from-teal-500/20 via-teal-500/5 to-transparent",
    accentTextClass: "text-teal-400",
  },
  {
    id: "word_battle",
    title: "Word Battle",
    shortTitle: "Word Battle",
    category: "duel",
    subCategory: "Word",
    description: "Unscramble words faster than your opponent across 5 live rounds.",
    rulesSummary: "Both players receive the same scrambled word each round. First exact answer claims the point.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 3,
    turnSeconds: 30,
    supportsSpectators: true,
    accentHex: "#fbbf24",
    accentBgClass: "from-amber-500/20 via-amber-500/5 to-transparent",
    accentTextClass: "text-amber-400",
  },
  {
    id: "reaction_race",
    title: "Reaction Race",
    shortTitle: "Reaction",
    category: "duel",
    subCategory: "Speed",
    description: "Hit the trigger the instant the signal flips green. Best of 5.",
    rulesSummary: "Wait for GO! Tapping early forfeits the round. Lowest reaction time wins each round.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 2,
    turnSeconds: 15,
    supportsSpectators: true,
    accentHex: "#34d399",
    accentBgClass: "from-emerald-500/20 via-emerald-500/5 to-transparent",
    accentTextClass: "text-emerald-400",
  },
  {
    id: "memory_match",
    title: "Memory Match",
    shortTitle: "Memory",
    category: "duel",
    subCategory: "Puzzle",
    description: "Flip pairs across a 4×4 symbol grid and keep your turn on matches.",
    rulesSummary: "Flip two cards each turn. Match identical symbols to score +1 and go again.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 4,
    turnSeconds: 25,
    supportsSpectators: true,
    accentHex: "#c084fc",
    accentBgClass: "from-purple-500/20 via-purple-500/5 to-transparent",
    accentTextClass: "text-purple-400",
  },
  {
    id: "number_duel",
    title: "Number Duel",
    shortTitle: "Number Duel",
    category: "duel",
    subCategory: "Deduction",
    description: "Crack your rival's secret 3-digit code using exact & partial clues.",
    rulesSummary: "Each player hides a 3-digit code (no repeats). Guess to see Exact and Misplaced digit hints.",
    minPlayers: 2,
    maxPlayers: 2,
    defaultPlayers: 2,
    avgMinutes: 5,
    turnSeconds: 35,
    supportsSpectators: false,
    accentHex: "#60a5fa",
    accentBgClass: "from-blue-500/20 via-blue-500/5 to-transparent",
    accentTextClass: "text-blue-400",
  },

  // ── B. Group Party Games (14) ──────────────────────────────────────────────
  {
    id: "ludo",
    title: "Ludo Party",
    shortTitle: "Ludo",
    category: "party",
    subCategory: "Board",
    description: "2–4 player classic race around the track with rolls, captures, and safe stars.",
    rulesSummary: "Roll a 6 to launch a token, capture rivals back to home, and guide your tokens into the center.",
    minPlayers: 2,
    maxPlayers: 4,
    defaultPlayers: 4,
    avgMinutes: 12,
    turnSeconds: 30,
    supportsSpectators: true,
    accentHex: "#facc15",
    accentBgClass: "from-yellow-500/20 via-yellow-500/5 to-transparent",
    accentTextClass: "text-yellow-400",
  },
  {
    id: "live_quiz",
    title: "Live Quiz",
    shortTitle: "Live Quiz",
    category: "party",
    subCategory: "Trivia",
    description: "Fast-paced multiplayer trivia with streak multipliers and live rankings.",
    rulesSummary: "Answer 6 trivia rounds. Faster correct answers earn bigger bonus points.",
    minPlayers: 2,
    maxPlayers: 20,
    defaultPlayers: 8,
    avgMinutes: 5,
    turnSeconds: 20,
    supportsSpectators: true,
    accentHex: "#38bdf8",
    accentBgClass: "from-sky-500/20 via-sky-500/5 to-transparent",
    accentTextClass: "text-sky-400",
  },
  {
    id: "impostor",
    title: "Who Is The Impostor?",
    shortTitle: "Impostor",
    category: "party",
    subCategory: "Social Deduction",
    description: "One player gets no secret word — share clues and vote out the bluff.",
    rulesSummary: "Everyone sees the secret word except the Impostor. Submit one-word clues, discuss, and vote.",
    minPlayers: 3,
    maxPlayers: 12,
    defaultPlayers: 6,
    avgMinutes: 8,
    turnSeconds: 45,
    supportsSpectators: true,
    accentHex: "#f43f5e",
    accentBgClass: "from-rose-500/20 via-rose-500/5 to-transparent",
    accentTextClass: "text-rose-400",
  },
  {
    id: "draw_guess",
    title: "Draw & Guess",
    shortTitle: "Draw & Guess",
    category: "party",
    subCategory: "Creative",
    description: "Live synced canvas drawing! Sketch the prompt while friends race to guess.",
    rulesSummary: "One artist draws the secret word on a live shared canvas. Correct guesses score points for both.",
    minPlayers: 2,
    maxPlayers: 12,
    defaultPlayers: 6,
    avgMinutes: 7,
    turnSeconds: 60,
    supportsSpectators: true,
    accentHex: "#a78bfa",
    accentBgClass: "from-violet-500/20 via-violet-500/5 to-transparent",
    accentTextClass: "text-violet-400",
  },
  {
    id: "bingo",
    title: "Bingo Party",
    shortTitle: "Bingo",
    category: "party",
    subCategory: "Party Classic",
    description: "Unique 5×5 cards with live number calling and verified Bingo claims.",
    rulesSummary: "Mark called numbers on your card. Complete any row, column, or diagonal and hit BINGO.",
    minPlayers: 2,
    maxPlayers: 20,
    defaultPlayers: 8,
    avgMinutes: 6,
    turnSeconds: 20,
    supportsSpectators: true,
    accentHex: "#fb923c",
    accentBgClass: "from-orange-500/20 via-orange-500/5 to-transparent",
    accentTextClass: "text-orange-400",
  },
  {
    id: "word_chain",
    title: "Word Chain",
    shortTitle: "Word Chain",
    category: "party",
    subCategory: "Word",
    description: "Chain fresh words starting with the previous word's final letter.",
    rulesSummary: "No repeats! Type a valid word beginning with the last letter shown before time runs out.",
    minPlayers: 2,
    maxPlayers: 15,
    defaultPlayers: 6,
    avgMinutes: 5,
    turnSeconds: 20,
    supportsSpectators: true,
    accentHex: "#4ade80",
    accentBgClass: "from-green-500/20 via-green-500/5 to-transparent",
    accentTextClass: "text-green-400",
  },
  {
    id: "charades",
    title: "Dumb Charades",
    shortTitle: "Charades",
    category: "party",
    subCategory: "Party",
    description: "Give silent emoji/gesture hints while everyone races to guess the movie.",
    rulesSummary: "The actor sends emoji or action clues only (no words from the title). Friends guess for points.",
    minPlayers: 2,
    maxPlayers: 12,
    defaultPlayers: 6,
    avgMinutes: 7,
    turnSeconds: 50,
    supportsSpectators: true,
    accentHex: "#f472b6",
    accentBgClass: "from-pink-500/20 via-pink-500/5 to-transparent",
    accentTextClass: "text-pink-400",
  },
  {
    id: "emoji_decode",
    title: "Emoji Decode",
    shortTitle: "Emoji Decode",
    category: "party",
    subCategory: "Puzzle",
    description: "Crack movie, food, and phrase riddles told purely in emojis.",
    rulesSummary: "First player to decode the exact phrase each round scores speed bonus points.",
    minPlayers: 2,
    maxPlayers: 20,
    defaultPlayers: 8,
    avgMinutes: 4,
    turnSeconds: 30,
    supportsSpectators: true,
    accentHex: "#fde047",
    accentBgClass: "from-yellow-400/20 via-yellow-400/5 to-transparent",
    accentTextClass: "text-yellow-300",
  },
  {
    id: "fastest_finger",
    title: "Fastest Finger",
    shortTitle: "Fastest Finger",
    category: "party",
    subCategory: "Speed",
    description: "Live multiplayer buzzer race! Be first to tap the target each round.",
    rulesSummary: "Tap the matching button the instant the round opens. Top 3 fastest earn points each round.",
    minPlayers: 2,
    maxPlayers: 20,
    defaultPlayers: 8,
    avgMinutes: 3,
    turnSeconds: 15,
    supportsSpectators: true,
    accentHex: "#2dd4bf",
    accentBgClass: "from-teal-500/20 via-teal-500/5 to-transparent",
    accentTextClass: "text-teal-400",
  },
  {
    id: "mystery_roles",
    title: "Mystery Roles",
    shortTitle: "Mystery Roles",
    category: "party",
    subCategory: "Social Deduction",
    description: "Secret Saboteur, Detective, Medic & Villagers battle across night and day.",
    rulesSummary: "Night: Saboteur targets, Medic protects, Detective inspects. Day: Group votes out a suspect.",
    minPlayers: 4,
    maxPlayers: 15,
    defaultPlayers: 7,
    avgMinutes: 10,
    turnSeconds: 45,
    supportsSpectators: true,
    accentHex: "#818cf8",
    accentBgClass: "from-indigo-500/20 via-indigo-500/5 to-transparent",
    accentTextClass: "text-indigo-400",
  },
  {
    id: "two_truths",
    title: "Two Truths & A Lie",
    shortTitle: "2 Truths 1 Lie",
    category: "party",
    subCategory: "Social",
    description: "Share three statements — can your friends spot the bluff?",
    rulesSummary: "Spotlight player enters 2 truths and 1 lie. Everyone votes to catch the fake claim.",
    minPlayers: 2,
    maxPlayers: 15,
    defaultPlayers: 6,
    avgMinutes: 6,
    turnSeconds: 45,
    supportsSpectators: true,
    accentHex: "#fb7185",
    accentBgClass: "from-rose-500/20 via-rose-500/5 to-transparent",
    accentTextClass: "text-rose-400",
  },
  {
    id: "who_knows_me",
    title: "Who Knows Me Best?",
    shortTitle: "Know Me Best",
    category: "party",
    subCategory: "Social",
    description: "Spotlight answers a personal question; the squad guesses their pick.",
    rulesSummary: "Match the spotlight player's secret answer each round to climb the friendship leaderboard.",
    minPlayers: 2,
    maxPlayers: 15,
    defaultPlayers: 6,
    avgMinutes: 6,
    turnSeconds: 30,
    supportsSpectators: true,
    accentHex: "#c084fc",
    accentBgClass: "from-purple-500/20 via-purple-500/5 to-transparent",
    accentTextClass: "text-purple-400",
  },
  {
    id: "this_or_that",
    title: "This or That",
    shortTitle: "This or That",
    category: "party",
    subCategory: "Social Poll",
    description: "Rapid-fire group dilemmas with instant live split votes.",
    rulesSummary: "Pick Option A or B across 6 fun matchups. Voting with the group majority scores +100 pts.",
    minPlayers: 2,
    maxPlayers: 20,
    defaultPlayers: 8,
    avgMinutes: 3,
    turnSeconds: 20,
    supportsSpectators: true,
    accentHex: "#22d3ee",
    accentBgClass: "from-cyan-500/20 via-cyan-500/5 to-transparent",
    accentTextClass: "text-cyan-400",
  },
  {
    id: "complete_story",
    title: "Complete The Story",
    shortTitle: "Story Builder",
    category: "party",
    subCategory: "Creative",
    description: "Take turns adding wild sentences to build one collaborative epic.",
    rulesSummary: "Each player adds one line on their turn, then everyone votes for the funniest twist.",
    minPlayers: 2,
    maxPlayers: 15,
    defaultPlayers: 6,
    avgMinutes: 6,
    turnSeconds: 45,
    supportsSpectators: true,
    accentHex: "#f59e0b",
    accentBgClass: "from-amber-500/20 via-amber-500/5 to-transparent",
    accentTextClass: "text-amber-400",
  },
];

export const GAME_MAP: Record<GameId, GameDefinition> = GAME_DEFINITIONS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<GameId, GameDefinition>
);

export const DUEL_GAMES = GAME_DEFINITIONS.filter((g) => g.category === "duel");
export const PARTY_GAMES = GAME_DEFINITIONS.filter((g) => g.category === "party");

export function getDefaultCatalogConfigs(): Record<GameId, GameCatalogConfig> {
  const map = {} as Record<GameId, GameCatalogConfig>;
  for (const def of GAME_DEFINITIONS) {
    map[def.id] = {
      game_id: def.id,
      title: def.title,
      category: def.category,
      is_enabled: true,
      min_players: def.minPlayers,
      max_players: def.maxPlayers,
    };
  }
  return map;
}

export function getDefaultDailyChallenges(): GameDailyChallenge[] {
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: "daily-duel-1",
      challenge_date: today,
      game_id: "connect_four",
      title: "Connect Four Tactician",
      description: "Play 1 live Connect Four duel with a friend today.",
      target_count: 1,
      reward_points: 150,
      is_active: true,
      created_at: new Date().toISOString(),
    },
    {
      id: "daily-party-1",
      challenge_date: today,
      game_id: "live_quiz",
      title: "Group Trivia Spark",
      description: "Complete a Live Quiz match in any group chat.",
      target_count: 1,
      reward_points: 200,
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ];
}

export function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export const GAME_MESSAGE_PREFIX = "__SYROO_GAME__:";

export function encodeGameInviteMessage(meta: {
  roomId: string;
  roomCode: string;
  gameId: GameId;
  gameTitle: string;
  mode: "duel" | "party";
  hostId: string;
  hostName: string;
  maxPlayers: number;
  conversationKey: string;
  targetUserId?: string;
}): string {
  return `${GAME_MESSAGE_PREFIX}${JSON.stringify(meta)}`;
}

export function parseGameInviteMessage(content: string | null | undefined) {
  if (!content || !content.startsWith(GAME_MESSAGE_PREFIX)) return null;
  try {
    const parsed = JSON.parse(content.slice(GAME_MESSAGE_PREFIX.length));
    if (!parsed || typeof parsed !== "object" || !parsed.roomId || !parsed.gameId) return null;
    return parsed as {
      roomId: string;
      roomCode: string;
      gameId: GameId;
      gameTitle: string;
      mode: "duel" | "party";
      hostId: string;
      hostName: string;
      maxPlayers: number;
      conversationKey: string;
      targetUserId?: string;
    };
  } catch {
    return null;
  }
}

export function buildRoomFromInvite(
  meta: {
    roomId: string;
    roomCode: string;
    gameId: GameId;
    gameTitle: string;
    mode: "duel" | "party";
    hostId: string;
    hostName: string;
    maxPlayers: number;
    conversationKey: string;
    targetUserId?: string;
  },
  isUuidFn?: (val: unknown) => val is string
): import("./types").GameRoomRow {
  const def = GAME_MAP[meta.gameId];
  const nowIso = new Date().toISOString();
  const convId =
    meta.conversationKey === "global"
      ? null
      : isUuidFn
        ? isUuidFn(meta.conversationKey)
          ? meta.conversationKey
          : null
        : meta.conversationKey;
  return {
    id: meta.roomId,
    room_code: meta.roomCode,
    game_id: meta.gameId,
    mode: meta.mode,
    conversation_key: meta.conversationKey,
    conversation_id: convId,
    host_id: meta.hostId,
    status: "lobby",
    min_players: def?.minPlayers ?? 2,
    max_players: Math.max(def?.minPlayers ?? 2, meta.maxPlayers || def?.defaultPlayers || 2),
    allow_spectators: def?.supportsSpectators ?? true,
    player_ids: [meta.hostId],
    spectator_ids: [],
    ready_ids: [meta.hostId],
    winner_ids: [],
    scores: { [meta.hostId]: 0 },
    state: {},
    settings: meta.targetUserId ? { targetUserId: meta.targetUserId } : {},
    created_at: nowIso,
    started_at: null,
    finished_at: null,
    updated_at: nowIso,
  };
}

