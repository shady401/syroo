import type { GameActionOutcome, GameActionPayload } from "../types";

const QUIZ_BANK = [
  { q: "Which planet has the most prominent ring system?", opts: ["Mars", "Saturn", "Venus", "Mercury"], ans: 1 },
  { q: "What is the largest ocean on Earth?", opts: ["Atlantic", "Indian", "Arctic", "Pacific"], ans: 3 },
  { q: "Which element has the chemical symbol 'Au'?", opts: ["Silver", "Copper", "Gold", "Argon"], ans: 2 },
  { q: "How many continents are there on Earth?", opts: ["5", "6", "7", "8"], ans: 2 },
  { q: "Which programming language powers web browsers natively?", opts: ["Java", "JavaScript", "Rust", "Ruby"], ans: 1 },
  { q: "What is the capital city of Japan?", opts: ["Kyoto", "Seoul", "Osaka", "Tokyo"], ans: 3 },
  { q: "Which gas do plants absorb during photosynthesis?", opts: ["Oxygen", "Nitrogen", "Carbon Dioxide", "Helium"], ans: 2 },
  { q: "How many players are on a standard soccer team on the pitch?", opts: ["9", "10", "11", "12"], ans: 2 },
];

const IMPOSTOR_WORDS = [
  { word: "Pizza", category: "Food" },
  { word: "Astronaut", category: "Job" },
  { word: "Guitar", category: "Instrument" },
  { word: "Submarine", category: "Vehicle" },
  { word: "Volcano", category: "Nature" },
  { word: "Lighthouse", category: "Place" },
  { word: "Chess", category: "Game" },
  { word: "Penguin", category: "Animal" },
];

const DRAW_WORDS = ["ROCKET", "SUNFLOWER", "HEADPHONES", "BRIDGE", "PIZZA", "CROWN", "UMBRELLA", "LAPTOP", "CLOUD", "BICYCLE"];

const CHARADES_PROMPTS = [
  { title: "Spider-Man", hint: "Superhero movie" },
  { title: "Titanic", hint: "Classic ship drama" },
  { title: "Harry Potter", hint: "Wizard fantasy" },
  { title: "Toy Story", hint: "Animated classic" },
  { title: "Jurassic Park", hint: "Dinosaurs" },
  { title: "Lion King", hint: "Savanna animation" },
];

const EMOJI_RIDDLES = [
  { emojis: "🦁👑", answer: "LION KING", hint: "Disney movie" },
  { emojis: "🕷️🧑", answer: "SPIDER MAN", hint: "Superhero" },
  { emojis: "☕🌅", answer: "GOOD MORNING", hint: "Greeting" },
  { emojis: "🌧️🌈", answer: "RAINBOW", hint: "Weather" },
  { emojis: "❄️👸", answer: "FROZEN", hint: "Animated movie" },
  { emojis: "🚀🌙", answer: "MOON LANDING", hint: "History" },
  { emojis: "🍕🎉", answer: "PIZZA PARTY", hint: "Event" },
];

const THIS_OR_THAT_PROMPTS = [
  { a: "Night Owl", b: "Early Bird" },
  { a: "Mountains", b: "Beaches" },
  { a: "Coffee", b: "Tea" },
  { a: "PC Gaming", b: "Console Gaming" },
  { a: "Movies", b: "Series" },
  { a: "Teleportation", b: "Time Travel" },
];

const KNOW_ME_PROMPTS = [
  { q: "Ideal weekend plan?", opts: ["Gaming marathon", "Road trip", "Movie & snacks", "Sleep all day"] },
  { q: "Pick a late-night snack:", opts: ["Pizza", "Maggi / Ramen", "Ice Cream", "Chips"] },
  { q: "Favorite music vibe?", opts: ["Lo-fi chill", "Hip-hop", "Pop hits", "Rock"] },
  { q: "Biggest pet peeve?", opts: ["Late replies", "Loud chewing", "Spoilers", "Slow Wi-Fi"] },
];

const STORY_STARTERS = [
  "At 3 AM, every phone in the group chat received the exact same strange voice note...",
  "The moment we opened the hidden door behind the arcade machine, everything turned neon...",
  "Nobody expected the pizza delivery guy to hand over a golden treasure map instead...",
];

function shuffle<T>(arr: T[]): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeBingoCard(): number[] {
  // 5x5 card: 0 in center represents FREE space
  const nums = shuffle(Array.from({ length: 75 }, (_, i) => i + 1)).slice(0, 25);
  nums[12] = 0;
  return nums;
}

function hasBingoLine(card: number[], called: Set<number>): boolean {
  const marked = (i: number) => card[i] === 0 || called.has(card[i]);
  for (let r = 0; r < 5; r++) {
    if ([0, 1, 2, 3, 4].every((c) => marked(r * 5 + c))) return true;
  }
  for (let c = 0; c < 5; c++) {
    if ([0, 1, 2, 3, 4].every((r) => marked(r * 5 + c))) return true;
  }
  if ([0, 6, 12, 18, 24].every(marked)) return true;
  if ([4, 8, 12, 16, 20].every(marked)) return true;
  return false;
}

function zeroScores(playerIds: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of playerIds) out[id] = 0;
  return out;
}

function topWinners(scores: Record<string, number>): string[] {
  const entries = Object.entries(scores);
  if (entries.length === 0) return [];
  const max = Math.max(...entries.map(([, s]) => s));
  return entries.filter(([, s]) => s === max && max > 0).map(([id]) => id);
}

export function initPartyState(gameId: string, playerIds: string[]): Record<string, unknown> {
  const scores = zeroScores(playerIds);
  const first = playerIds[0] || "";

  switch (gameId) {
    case "ludo": {
      const tokens: Record<string, number[]> = {};
      // -1 = home yard, 0..51 = shared track offset relative to player's start, 52..56 = home lane, 57 = finished
      playerIds.slice(0, 4).forEach((id) => {
        tokens[id] = [-1, -1, 0, -1]; // start 1 token active for fast lively matches
      });
      return {
        turnIdx: 0,
        turn: first,
        dice: null as number | null,
        rolled: false,
        tokens,
        lastLog: "Roll the dice to begin!",
        scores,
      };
    }

    case "live_quiz":
      return {
        round: 0,
        questions: shuffle(QUIZ_BANK).slice(0, 6),
        answers: {} as Record<string, number>,
        reveal: false,
        scores,
      };

    case "impostor": {
      const chosen = IMPOSTOR_WORDS[Math.floor(Math.random() * IMPOSTOR_WORDS.length)];
      const impostorId = playerIds[Math.floor(Math.random() * playerIds.length)];
      return {
        phase: "clues",
        category: chosen.category,
        secretWord: chosen.word,
        impostorId,
        clues: {} as Record<string, string>,
        votes: {} as Record<string, string>,
        scores,
      };
    }

    case "draw_guess": {
      const words = shuffle(DRAW_WORDS).slice(0, Math.max(playerIds.length, 4));
      return {
        round: 0,
        drawerIdx: 0,
        drawerId: first,
        secretWord: words[0],
        words,
        strokes: [] as Array<{ points: Array<{ x: number; y: number }>; color: string; size: number }>,
        guesses: [] as Array<{ userId: string; text: string; correct: boolean }>,
        solvedBy: [] as string[],
        scores,
      };
    }

    case "bingo": {
      const cards: Record<string, number[]> = {};
      const marked: Record<string, number[]> = {};
      for (const id of playerIds) {
        cards[id] = makeBingoCard();
        marked[id] = [0];
      }
      return {
        cards,
        marked,
        pool: shuffle(Array.from({ length: 75 }, (_, i) => i + 1)),
        called: [] as number[],
        currentCall: null as number | null,
        scores,
      };
    }

    case "word_chain":
      return {
        turnIdx: 0,
        turn: first,
        chain: ["SYROO"],
        used: ["SYROO"],
        eliminated: [] as string[],
        requiredLetter: "O",
        scores,
        lastError: null,
      };

    case "charades": {
      const prompts = shuffle(CHARADES_PROMPTS);
      return {
        round: 0,
        actorIdx: 0,
        actorId: first,
        prompt: prompts[0],
        prompts,
        clues: [] as string[],
        guesses: [] as Array<{ userId: string; text: string; correct: boolean }>,
        scores,
      };
    }

    case "emoji_decode": {
      const riddles = shuffle(EMOJI_RIDDLES).slice(0, 5);
      return {
        round: 0,
        riddles,
        solved: false,
        lastWinner: null,
        attempts: [] as Array<{ userId: string; text: string; correct: boolean }>,
        scores,
      };
    }

    case "fastest_finger":
      return {
        round: 1,
        totalRounds: 5,
        goAtMs: Date.now() + 1800 + Math.floor(Math.random() * 2000),
        presses: [] as Array<{ userId: string; ms: number }>,
        lastWinner: null,
        scores,
      };

    case "mystery_roles": {
      const shuffled = shuffle(playerIds);
      const roles: Record<string, string> = {};
      shuffled.forEach((id, idx) => {
        if (idx === 0) roles[id] = "Saboteur";
        else if (idx === 1) roles[id] = "Detective";
        else if (idx === 2) roles[id] = "Medic";
        else roles[id] = "Villager";
      });
      return {
        phase: "night",
        day: 1,
        roles,
        alive: [...playerIds],
        nightActions: {} as Record<string, string>,
        votes: {} as Record<string, string>,
        detectiveResult: null as { by: string; target: string; isSaboteur: boolean } | null,
        log: ["Night 1: Everyone choose your secret action."],
        scores,
      };
    }

    case "two_truths":
      return {
        spotlightIdx: 0,
        spotlightId: first,
        phase: "submit",
        statements: [] as string[],
        lieIndex: -1,
        votes: {} as Record<string, number>,
        scores,
      };

    case "who_knows_me": {
      const prompts = shuffle(KNOW_ME_PROMPTS);
      return {
        round: 0,
        spotlightIdx: 0,
        spotlightId: first,
        prompts,
        phase: "secret_pick",
        secretOption: null as number | null,
        guesses: {} as Record<string, number>,
        scores,
      };
    }

    case "this_or_that":
      return {
        round: 0,
        prompts: shuffle(THIS_OR_THAT_PROMPTS).slice(0, 6),
        votes: {} as Record<string, "a" | "b">,
        reveal: false,
        scores,
      };

    case "complete_story":
      return {
        starter: STORY_STARTERS[Math.floor(Math.random() * STORY_STARTERS.length)],
        lines: [] as Array<{ id: string; userId: string; text: string }>,
        turnIdx: 0,
        turn: first,
        phase: "write",
        votes: {} as Record<string, string>,
        maxLines: Math.max(playerIds.length * 2, 4),
        scores,
      };

    default:
      return { scores };
  }
}

export function applyPartyAction(
  gameId: string,
  state: Record<string, unknown>,
  action: GameActionPayload,
  playerId: string,
  playerIds: string[]
): GameActionOutcome {
  if (!playerIds.includes(playerId)) {
    return { ok: false, error: "Only seated players can act.", nextState: state };
  }
  const scores = { ...((state.scores as Record<string, number>) || zeroScores(playerIds)) };

  // ── LUDO ──────────────────────────────────────────────────────────────────
  if (gameId === "ludo") {
    const activePlayers = playerIds.slice(0, 4);
    if (state.turn !== playerId) return { ok: false, error: "Not your turn.", nextState: state };
    const tokens = { ...(state.tokens as Record<string, number[]>) };
    const myTokens = [...(tokens[playerId] || [-1, -1, -1, -1])];

    if (action.type === "roll") {
      if (state.rolled) return { ok: false, error: "Move a token first.", nextState: state };
      const dice = 1 + Math.floor(Math.random() * 6);
      const canMove = myTokens.some((pos) => (pos === -1 ? dice === 6 : pos + dice <= 57));
      if (!canMove) {
        const nextIdx = (Number(state.turnIdx || 0) + 1) % activePlayers.length;
        return {
          ok: true,
          nextState: {
            ...state,
            dice,
            rolled: false,
            turnIdx: nextIdx,
            turn: activePlayers[nextIdx],
            lastLog: `Rolled ${dice} — no moves available.`,
          },
        };
      }
      return { ok: true, nextState: { ...state, dice, rolled: true, lastLog: `Rolled a ${dice}! Pick a token.` } };
    }

    if (action.type === "move_token") {
      const dice = Number(state.dice || 0);
      if (!state.rolled || dice < 1) return { ok: false, error: "Roll the dice first.", nextState: state };
      const tIdx = Number(action.tokenIndex);
      if (!Number.isInteger(tIdx) || tIdx < 0 || tIdx > 3) return { ok: false, error: "Invalid token.", nextState: state };
      const cur = myTokens[tIdx];
      let nextPos = cur;
      if (cur === -1) {
        if (dice !== 6) return { ok: false, error: "Need a 6 to launch from home.", nextState: state };
        nextPos = 0;
      } else if (cur + dice <= 57) {
        nextPos = cur + dice;
      } else {
        return { ok: false, error: "Roll exceeds finish line.", nextState: state };
      }
      myTokens[tIdx] = nextPos;
      tokens[playerId] = myTokens;
      scores[playerId] = myTokens.filter((p) => p === 57).length * 100 + myTokens.reduce((a, b) => a + Math.max(0, b), 0);

      const finished = myTokens.every((p) => p === 57);
      const keepTurn = dice === 6 && !finished;
      const nextIdx = keepTurn ? Number(state.turnIdx || 0) : (Number(state.turnIdx || 0) + 1) % activePlayers.length;
      return {
        ok: true,
        nextState: {
          ...state,
          tokens,
          scores,
          dice: keepTurn ? null : dice,
          rolled: false,
          turnIdx: nextIdx,
          turn: activePlayers[nextIdx],
          lastLog: finished ? "All tokens home — Winner!" : keepTurn ? "Bonus roll for rolling 6!" : `Moved token to ${nextPos}.`,
        },
        finished,
        winnerIds: finished ? [playerId] : undefined,
        scores,
      };
    }
  }

  // ── LIVE QUIZ ─────────────────────────────────────────────────────────────
  if (gameId === "live_quiz") {
    const questions = (state.questions as Array<{ q: string; opts: string[]; ans: number }>) || [];
    const round = Number(state.round || 0);
    const curQ = questions[round];
    if (action.type === "answer" && curQ && !state.reveal) {
      const answers = { ...(state.answers as Record<string, number>) };
      if (answers[playerId] !== undefined) return { ok: false, error: "Already answered.", nextState: state };
      const choice = Number(action.optionIndex);
      if (choice < 0 || choice > 3) return { ok: false, error: "Invalid option.", nextState: state };
      answers[playerId] = choice;
      if (choice === curQ.ans) {
        const orderBonus = Math.max(20, 100 - Object.keys(answers).length * 15);
        scores[playerId] = (scores[playerId] || 0) + orderBonus;
      }
      const allAnswered = playerIds.every((id) => answers[id] !== undefined);
      return { ok: true, nextState: { ...state, answers, scores, reveal: allAnswered } };
    }
    if (action.type === "next") {
      if (!state.reveal) {
        return { ok: true, nextState: { ...state, reveal: true } };
      }
      const nextRound = round + 1;
      const finished = nextRound >= questions.length;
      return {
        ok: true,
        nextState: { ...state, round: nextRound, answers: {}, reveal: false },
        finished,
        winnerIds: finished ? topWinners(scores) : undefined,
        scores,
      };
    }
  }

  // ── WHO IS THE IMPOSTOR ───────────────────────────────────────────────────
  if (gameId === "impostor") {
    if (action.type === "submit_clue" && state.phase === "clues") {
      const clue = String(action.clue || "").trim().slice(0, 28);
      if (!clue) return { ok: false, error: "Enter a short clue.", nextState: state };
      const clues = { ...(state.clues as Record<string, string>), [playerId]: clue };
      const allIn = playerIds.every((id) => Boolean(clues[id]));
      return { ok: true, nextState: { ...state, clues, phase: allIn ? "vote" : "clues" } };
    }
    if (action.type === "vote" && state.phase === "vote") {
      const targetId = String(action.targetId || "");
      if (!playerIds.includes(targetId)) return { ok: false, error: "Invalid player.", nextState: state };
      const votes = { ...(state.votes as Record<string, string>), [playerId]: targetId };
      if (playerIds.every((id) => Boolean(votes[id]))) {
        const tally: Record<string, number> = {};
        for (const t of Object.values(votes)) tally[t] = (tally[t] || 0) + 1;
        const votedOut = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0];
        const impostorCaught = votedOut === state.impostorId;
        for (const id of playerIds) {
          if (impostorCaught && id !== state.impostorId) scores[id] = (scores[id] || 0) + 100;
          if (!impostorCaught && id === state.impostorId) scores[id] = (scores[id] || 0) + 200;
        }
        return {
          ok: true,
          nextState: { ...state, votes, phase: "reveal", votedOut, impostorCaught, scores },
          finished: true,
          winnerIds: impostorCaught ? playerIds.filter((id) => id !== state.impostorId) : [String(state.impostorId)],
          scores,
        };
      }
      return { ok: true, nextState: { ...state, votes } };
    }
  }

  // ── DRAW & GUESS ──────────────────────────────────────────────────────────
  if (gameId === "draw_guess") {
    if (action.type === "stroke" && state.drawerId === playerId) {
      if (action.clear) return { ok: true, nextState: { ...state, strokes: [] } };
      const stroke = action.stroke as { points: Array<{ x: number; y: number }>; color: string; size: number };
      if (stroke && Array.isArray(stroke.points)) {
        const strokes = [...((state.strokes as unknown[]) || []).slice(-120), stroke];
        return { ok: true, nextState: { ...state, strokes } };
      }
      return { ok: false, error: "Invalid stroke.", nextState: state };
    }
    if (action.type === "guess" && state.drawerId !== playerId) {
      const text = String(action.text || "").trim();
      if (!text) return { ok: false, error: "Enter a guess.", nextState: state };
      const secret = String(state.secretWord || "").toUpperCase();
      const correct = text.toUpperCase() === secret;
      const solvedBy = new Set<string>((state.solvedBy as string[]) || []);
      const guesses = [...((state.guesses as unknown[]) || []).slice(-25), { userId: playerId, text: correct ? "Guessed the word!" : text, correct }];
      if (correct && !solvedBy.has(playerId)) {
        solvedBy.add(playerId);
        scores[playerId] = (scores[playerId] || 0) + 120;
        scores[String(state.drawerId)] = (scores[String(state.drawerId)] || 0) + 60;
      }
      return { ok: true, nextState: { ...state, guesses, solvedBy: Array.from(solvedBy), scores } };
    }
    if (action.type === "next_round") {
      const words = (state.words as string[]) || DRAW_WORDS;
      const nextRound = Number(state.round || 0) + 1;
      const finished = nextRound >= Math.min(words.length, Math.max(playerIds.length, 3));
      const nextDrawerIdx = nextRound % playerIds.length;
      return {
        ok: true,
        nextState: {
          ...state,
          round: nextRound,
          drawerIdx: nextDrawerIdx,
          drawerId: playerIds[nextDrawerIdx],
          secretWord: words[nextRound % words.length],
          strokes: [],
          guesses: [],
          solvedBy: [],
          scores,
        },
        finished,
        winnerIds: finished ? topWinners(scores) : undefined,
        scores,
      };
    }
  }

  // ── BINGO PARTY ───────────────────────────────────────────────────────────
  if (gameId === "bingo") {
    if (action.type === "call_number") {
      const pool = [...((state.pool as number[]) || [])];
      if (pool.length === 0) {
        return { ok: true, nextState: state, finished: true, winnerIds: topWinners(scores), scores };
      }
      const nextNum = pool.shift()!;
      const called = [...((state.called as number[]) || []), nextNum];
      return { ok: true, nextState: { ...state, pool, called, currentCall: nextNum } };
    }
    if (action.type === "claim_bingo") {
      const cards = state.cards as Record<string, number[]>;
      const card = cards[playerId] || [];
      const calledSet = new Set<number>((state.called as number[]) || []);
      if (!hasBingoLine(card, calledSet)) {
        return { ok: false, error: "Not a valid Bingo yet — keep marking called numbers!", nextState: state };
      }
      scores[playerId] = (scores[playerId] || 0) + 500;
      return {
        ok: true,
        nextState: { ...state, scores, winnerId: playerId },
        finished: true,
        winnerIds: [playerId],
        scores,
      };
    }
  }

  // ── WORD CHAIN ────────────────────────────────────────────────────────────
  if (gameId === "word_chain") {
    if (action.type !== "submit_word") return { ok: false, error: "Invalid action.", nextState: state };
    if (state.turn !== playerId) return { ok: false, error: "Wait for your turn.", nextState: state };
    const word = String(action.word || "").trim().toUpperCase().replace(/[^A-Z]/g, "");
    const req = String(state.requiredLetter || "");
    const used = (state.used as string[]) || [];
    if (word.length < 2) return { ok: false, error: "Word must be at least 2 letters.", nextState: state };
    if (req && !word.startsWith(req)) return { ok: false, error: `Word must start with '${req}'.`, nextState: state };
    if (used.includes(word)) return { ok: false, error: "That word was already used!", nextState: state };

    const chain = [...((state.chain as string[]) || []), word];
    const nextUsed = [...used, word];
    const nextIdx = (Number(state.turnIdx || 0) + 1) % playerIds.length;
    scores[playerId] = (scores[playerId] || 0) + word.length * 10;
    const finished = chain.length >= Math.max(10, playerIds.length * 4);
    return {
      ok: true,
      nextState: {
        ...state,
        chain,
        used: nextUsed,
        requiredLetter: word[word.length - 1],
        turnIdx: nextIdx,
        turn: playerIds[nextIdx],
        scores,
        lastError: null,
      },
      finished,
      winnerIds: finished ? topWinners(scores) : undefined,
      scores,
    };
  }

  // ── DUMB CHARADES ─────────────────────────────────────────────────────────
  if (gameId === "charades") {
    const prompt = state.prompt as { title: string; hint: string };
    if (action.type === "send_clue" && state.actorId === playerId) {
      const clue = String(action.clue || "").trim().slice(0, 60);
      if (!clue) return { ok: false, error: "Send an emoji or action hint.", nextState: state };
      if (clue.toLowerCase().includes(prompt.title.toLowerCase())) {
        return { ok: false, error: "No giving away the exact title!", nextState: state };
      }
      return { ok: true, nextState: { ...state, clues: [...((state.clues as string[]) || []), clue] } };
    }
    if (action.type === "guess" && state.actorId !== playerId) {
      const text = String(action.text || "").trim();
      const correct = text.toLowerCase() === prompt.title.toLowerCase();
      const guesses = [...((state.guesses as unknown[]) || []).slice(-20), { userId: playerId, text: correct ? "Correct!" : text, correct }];
      if (correct) {
        scores[playerId] = (scores[playerId] || 0) + 150;
        scores[String(state.actorId)] = (scores[String(state.actorId)] || 0) + 100;
      }
      return { ok: true, nextState: { ...state, guesses, scores } };
    }
    if (action.type === "next_round") {
      const prompts = (state.prompts as Array<{ title: string; hint: string }>) || CHARADES_PROMPTS;
      const nextRound = Number(state.round || 0) + 1;
      const finished = nextRound >= Math.min(prompts.length, Math.max(playerIds.length, 3));
      const actorIdx = nextRound % playerIds.length;
      return {
        ok: true,
        nextState: { ...state, round: nextRound, actorIdx, actorId: playerIds[actorIdx], prompt: prompts[nextRound % prompts.length], clues: [], guesses: [] },
        finished,
        winnerIds: finished ? topWinners(scores) : undefined,
        scores,
      };
    }
  }

  // ── EMOJI DECODE ──────────────────────────────────────────────────────────
  if (gameId === "emoji_decode") {
    const riddles = (state.riddles as Array<{ emojis: string; answer: string; hint: string }>) || [];
    const round = Number(state.round || 0);
    const cur = riddles[round];
    if (action.type === "guess" && cur && !state.solved) {
      const text = String(action.text || "").trim().toUpperCase().replace(/[^A-Z ]/g, "");
      const correct = text === cur.answer;
      const attempts = [...((state.attempts as unknown[]) || []).slice(-12), { userId: playerId, text: correct ? "Decoded!" : text, correct }];
      if (correct) {
        scores[playerId] = (scores[playerId] || 0) + 150;
        return { ok: true, nextState: { ...state, solved: true, lastWinner: playerId, attempts, scores } };
      }
      return { ok: true, nextState: { ...state, attempts } };
    }
    if (action.type === "next") {
      const nextRound = round + 1;
      const finished = nextRound >= riddles.length;
      return {
        ok: true,
        nextState: { ...state, round: nextRound, solved: false, lastWinner: null, attempts: [] },
        finished,
        winnerIds: finished ? topWinners(scores) : undefined,
        scores,
      };
    }
  }

  // ── FASTEST FINGER ────────────────────────────────────────────────────────
  if (gameId === "fastest_finger") {
    if (action.type === "next_round") {
      const nextRound = Number(state.round || 1) + 1;
      const finished = nextRound > Number(state.totalRounds || 5);
      return {
        ok: true,
        nextState: {
          ...state,
          round: nextRound,
          goAtMs: Date.now() + 1800 + Math.floor(Math.random() * 2000),
          presses: [],
          lastWinner: null,
        },
        finished,
        winnerIds: finished ? topWinners(scores) : undefined,
        scores,
      };
    }
    if (action.type === "buzz") {
      const goAtMs = Number(state.goAtMs || 0);
      const now = Date.now();
      if (now < goAtMs) return { ok: false, error: "Too early! Wait for GO!", nextState: state };
      const presses = [...((state.presses as Array<{ userId: string; ms: number }>) || [])];
      if (presses.some((p) => p.userId === playerId)) return { ok: false, error: "Already buzzed!", nextState: state };
      const ms = Math.max(50, now - goAtMs);
      presses.push({ userId: playerId, ms });
      const pts = presses.length === 1 ? 150 : presses.length === 2 ? 100 : 50;
      scores[playerId] = (scores[playerId] || 0) + pts;
      return {
        ok: true,
        nextState: { ...state, presses, scores, lastWinner: presses[0].userId },
      };
    }
  }

  // ── MYSTERY ROLES ─────────────────────────────────────────────────────────
  if (gameId === "mystery_roles") {
    const alive = (state.alive as string[]) || [];
    if (!alive.includes(playerId)) return { ok: false, error: "Eliminated players cannot act.", nextState: state };
    const roles = state.roles as Record<string, string>;
    if (action.type === "night_action" && state.phase === "night") {
      const target = String(action.targetId || "");
      const nightActions = { ...(state.nightActions as Record<string, string>), [playerId]: target };
      let detectiveResult = state.detectiveResult;
      if (roles[playerId] === "Detective") {
        detectiveResult = { by: playerId, target, isSaboteur: roles[target] === "Saboteur" };
      }
      const nextLogs = [...((state.log as string[]) || [])];
      const allActed = alive.every((id) => Boolean(nightActions[id]) || roles[id] === "Villager");
      if (allActed) {
        const sabId = alive.find((id) => roles[id] === "Saboteur");
        const medId = alive.find((id) => roles[id] === "Medic");
        const hit = sabId ? nightActions[sabId] : null;
        const saved = medId ? nightActions[medId] : null;
        let nextAlive = alive;
        if (hit && hit !== saved) {
          nextAlive = alive.filter((id) => id !== hit);
          nextLogs.push("Someone was sabotaged during the night.");
        } else {
          nextLogs.push("The Medic kept everyone safe tonight!");
        }
        const sabAlive = sabId ? nextAlive.includes(sabId) : false;
        const finished = !sabAlive || nextAlive.length <= 2;
        if (finished) {
          const winners = sabAlive ? [sabId!] : playerIds.filter((id) => roles[id] !== "Saboteur");
          winners.forEach((id) => { scores[id] = (scores[id] || 0) + 150; });
          return {
            ok: true,
            nextState: { ...state, alive: nextAlive, nightActions: {}, phase: "ended", detectiveResult, log: nextLogs, scores },
            finished: true,
            winnerIds: winners,
            scores,
          };
        }
        return { ok: true, nextState: { ...state, alive: nextAlive, nightActions: {}, phase: "day_vote", detectiveResult, log: nextLogs } };
      }
      return { ok: true, nextState: { ...state, nightActions, detectiveResult } };
    }
    if (action.type === "vote" && state.phase === "day_vote") {
      const target = String(action.targetId || "");
      const votes = { ...(state.votes as Record<string, string>), [playerId]: target };
      if (alive.every((id) => Boolean(votes[id]))) {
        const tally: Record<string, number> = {};
        Object.values(votes).forEach((t) => { tally[t] = (tally[t] || 0) + 1; });
        const out = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0];
        const nextAlive = alive.filter((id) => id !== out);
        const sabId = playerIds.find((id) => roles[id] === "Saboteur");
        const sabCaught = out === sabId;
        const finished = sabCaught || nextAlive.length <= 2;
        if (finished) {
          const winners = sabCaught ? playerIds.filter((id) => id !== sabId) : [sabId!];
          winners.forEach((id) => { scores[id] = (scores[id] || 0) + 150; });
          return {
            ok: true,
            nextState: { ...state, alive: nextAlive, votes: {}, phase: "ended", scores },
            finished: true,
            winnerIds: winners,
            scores,
          };
        }
        return {
          ok: true,
          nextState: { ...state, alive: nextAlive, votes: {}, day: Number(state.day || 1) + 1, phase: "night" },
        };
      }
      return { ok: true, nextState: { ...state, votes } };
    }
  }

  // ── TWO TRUTHS & A LIE ────────────────────────────────────────────────────
  if (gameId === "two_truths") {
    if (action.type === "submit_claims" && state.phase === "submit" && state.spotlightId === playerId) {
      const statements = (action.statements as string[]) || [];
      const lieIndex = Number(action.lieIndex);
      if (statements.length !== 3 || statements.some((s) => !s.trim()) || lieIndex < 0 || lieIndex > 2) {
        return { ok: false, error: "Fill all 3 statements and pick which one is the lie.", nextState: state };
      }
      return { ok: true, nextState: { ...state, statements, lieIndex, phase: "vote", votes: {} } };
    }
    if (action.type === "vote" && state.phase === "vote" && state.spotlightId !== playerId) {
      const idx = Number(action.index);
      const votes = { ...(state.votes as Record<string, number>), [playerId]: idx };
      const voters = playerIds.filter((id) => id !== state.spotlightId);
      if (voters.every((id) => votes[id] !== undefined)) {
        for (const v of voters) {
          if (votes[v] === state.lieIndex) scores[v] = (scores[v] || 0) + 100;
          else scores[String(state.spotlightId)] = (scores[String(state.spotlightId)] || 0) + 50;
        }
        return { ok: true, nextState: { ...state, votes, phase: "reveal", scores } };
      }
      return { ok: true, nextState: { ...state, votes } };
    }
    if (action.type === "next_spotlight") {
      const nextIdx = Number(state.spotlightIdx || 0) + 1;
      const finished = nextIdx >= playerIds.length;
      return {
        ok: true,
        nextState: { ...state, spotlightIdx: nextIdx, spotlightId: playerIds[nextIdx % playerIds.length], phase: "submit", statements: [], lieIndex: -1, votes: {} },
        finished,
        winnerIds: finished ? topWinners(scores) : undefined,
        scores,
      };
    }
  }

  // ── WHO KNOWS ME BEST? ────────────────────────────────────────────────────
  if (gameId === "who_knows_me") {
    if (action.type === "pick_secret" && state.phase === "secret_pick" && state.spotlightId === playerId) {
      const opt = Number(action.optionIndex);
      return { ok: true, nextState: { ...state, secretOption: opt, phase: "guess", guesses: {} } };
    }
    if (action.type === "guess" && state.phase === "guess" && state.spotlightId !== playerId) {
      const opt = Number(action.optionIndex);
      const guesses = { ...(state.guesses as Record<string, number>), [playerId]: opt };
      const guessers = playerIds.filter((id) => id !== state.spotlightId);
      if (guessers.every((id) => guesses[id] !== undefined)) {
        guessers.forEach((g) => {
          if (guesses[g] === state.secretOption) scores[g] = (scores[g] || 0) + 100;
        });
        return { ok: true, nextState: { ...state, guesses, phase: "reveal", scores } };
      }
      return { ok: true, nextState: { ...state, guesses } };
    }
    if (action.type === "next_round") {
      const prompts = (state.prompts as typeof KNOW_ME_PROMPTS) || KNOW_ME_PROMPTS;
      const nextRound = Number(state.round || 0) + 1;
      const finished = nextRound >= Math.min(prompts.length, Math.max(playerIds.length, 2));
      const idx = nextRound % playerIds.length;
      return {
        ok: true,
        nextState: { ...state, round: nextRound, spotlightIdx: idx, spotlightId: playerIds[idx], phase: "secret_pick", secretOption: null, guesses: {} },
        finished,
        winnerIds: finished ? topWinners(scores) : undefined,
        scores,
      };
    }
  }

  // ── THIS OR THAT ──────────────────────────────────────────────────────────
  if (gameId === "this_or_that") {
    const prompts = (state.prompts as Array<{ a: string; b: string }>) || [];
    const round = Number(state.round || 0);
    if (action.type === "vote" && !state.reveal) {
      const choice = action.choice === "b" ? "b" : "a";
      const votes = { ...(state.votes as Record<string, "a" | "b">), [playerId]: choice };
      const allIn = playerIds.every((id) => Boolean(votes[id]));
      if (allIn) {
        const countA = Object.values(votes).filter((v) => v === "a").length;
        const countB = Object.values(votes).filter((v) => v === "b").length;
        const majority = countA >= countB ? "a" : "b";
        Object.entries(votes).forEach(([uid, v]) => {
          if (v === majority) scores[uid] = (scores[uid] || 0) + 100;
        });
        return { ok: true, nextState: { ...state, votes, scores, reveal: true } };
      }
      return { ok: true, nextState: { ...state, votes } };
    }
    if (action.type === "next") {
      const nextRound = round + 1;
      const finished = nextRound >= prompts.length;
      return {
        ok: true,
        nextState: { ...state, round: nextRound, votes: {}, reveal: false },
        finished,
        winnerIds: finished ? topWinners(scores) : undefined,
        scores,
      };
    }
  }

  // ── COMPLETE THE STORY ────────────────────────────────────────────────────
  if (gameId === "complete_story") {
    if (action.type === "add_line" && state.phase === "write") {
      if (state.turn !== playerId) return { ok: false, error: "Not your turn to write.", nextState: state };
      const text = String(action.text || "").trim().slice(0, 140);
      if (!text) return { ok: false, error: "Write a sentence to continue the story.", nextState: state };
      const line = { id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, userId: playerId, text };
      const lines = [...((state.lines as Array<{ id: string; userId: string; text: string }>) || []), line];
      const nextIdx = (Number(state.turnIdx || 0) + 1) % playerIds.length;
      const doneWriting = lines.length >= Number(state.maxLines || 4);
      return {
        ok: true,
        nextState: { ...state, lines, turnIdx: nextIdx, turn: playerIds[nextIdx], phase: doneWriting ? "vote" : "write" },
      };
    }
    if (action.type === "vote_line" && state.phase === "vote") {
      const lineId = String(action.lineId || "");
      const lines = (state.lines as Array<{ id: string; userId: string; text: string }>) || [];
      const line = lines.find((l) => l.id === lineId);
      if (!line) return { ok: false, error: "Invalid line.", nextState: state };
      const votes = { ...(state.votes as Record<string, string>), [playerId]: lineId };
      if (playerIds.every((id) => Boolean(votes[id]))) {
        Object.values(votes).forEach((lid) => {
          const hit = lines.find((l) => l.id === lid);
          if (hit) scores[hit.userId] = (scores[hit.userId] || 0) + 100;
        });
        return {
          ok: true,
          nextState: { ...state, votes, scores, phase: "done" },
          finished: true,
          winnerIds: topWinners(scores),
          scores,
        };
      }
      return { ok: true, nextState: { ...state, votes } };
    }
  }

  return { ok: false, error: "Invalid game action.", nextState: state };
}

export function sanitizePartyStateForViewer(
  gameId: string,
  state: Record<string, unknown>,
  viewerId: string
): Record<string, unknown> {
  if (gameId === "impostor" && state.phase !== "reveal") {
    const isImpostor = state.impostorId === viewerId;
    return {
      ...state,
      impostorId: isImpostor ? viewerId : "__HIDDEN__",
      secretWord: isImpostor ? "???" : state.secretWord,
    };
  }
  if (gameId === "draw_guess" && state.drawerId !== viewerId) {
    return { ...state, secretWord: `${String(state.secretWord || "").length} letters` };
  }
  if (gameId === "charades" && state.actorId !== viewerId) {
    const prompt = state.prompt as { title: string; hint: string };
    return { ...state, prompt: { title: `${prompt.title.length} chars`, hint: prompt.hint } };
  }
  if (gameId === "mystery_roles" && state.phase !== "ended") {
    const roles = (state.roles as Record<string, string>) || {};
    const hiddenRoles: Record<string, string> = {};
    for (const [uid, r] of Object.entries(roles)) {
      hiddenRoles[uid] = uid === viewerId ? r : "Hidden";
    }
    const det = state.detectiveResult as { by: string; target: string; isSaboteur: boolean } | null;
    return {
      ...state,
      roles: hiddenRoles,
      detectiveResult: det && det.by === viewerId ? det : null,
    };
  }
  if (gameId === "two_truths" && state.phase !== "reveal") {
    return {
      ...state,
      lieIndex: state.spotlightId === viewerId ? state.lieIndex : -1,
    };
  }
  if (gameId === "who_knows_me" && state.phase !== "reveal") {
    return {
      ...state,
      secretOption: state.spotlightId === viewerId ? state.secretOption : null,
    };
  }
  return state;
}
