import { Chess } from "chess.js";
import type { GameActionOutcome, GameActionPayload } from "../types";

const WORD_BATTLE_WORDS = [
  "GALAXY", "PLANET", "ROCKET", "COMET", "ORBIT", "NEBULA", "METEOR",
  "BRIDGE", "CASTLE", "FOREST", "DESERT", "JUNGLE", "ISLAND", "CANYON",
  "PUZZLE", "MATRIX", "CIPHER", "SIGNAL", "VECTOR", "SOCKET", "PYTHON",
  "ANCHOR", "BEACON", "COMPASS", "HARBOR", "VOYAGE", "SUMMIT", "GLACIER",
  "MELODY", "RHYTHM", "CHORUS", "GUITAR", "VIOLIN", "CYMBAL", "TEMPO",
  "SILVER", "BRONZE", "MARBLE", "QUARTZ", "COBALT", "INDIGO", "CRIMSON",
];

const MEMORY_SYMBOLS = ["⚡", "🔥", "💎", "🚀", "🌙", "🎯", "🎲", "👑"];

function shuffle<T>(arr: T[]): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function scrambleWord(word: string): string {
  const letters = word.split("");
  for (let tries = 0; tries < 8; tries++) {
    const mixed = shuffle(letters).join("");
    if (mixed !== word) return mixed;
  }
  return letters.reverse().join("");
}

function checkLine3(board: Array<string | null>): string | null {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];
  for (const [a, b, c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return null;
}

function checkConnectFourWinner(board: Array<Array<string | null>>): { winner: string | null; line: Array<[number, number]> } {
  const rows = 6;
  const cols = 7;
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = board[r][c];
      if (!p) continue;
      for (const [dr, dc] of dirs) {
        const line: Array<[number, number]> = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || board[nr][nc] !== p) break;
          line.push([nr, nc]);
        }
        if (line.length === 4) return { winner: p, line };
      }
    }
  }
  return { winner: null, line: [] };
}

function initialCheckersBoard(): Array<Array<string | null>> {
  // 'r' = player 0 (moves down toward row 7), 'b' = player 1 (moves up toward row 0); 'R'/'B' = kings
  const board: Array<Array<string | null>> = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) board[r][c] = "r";
    }
  }
  for (let r = 5; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) board[r][c] = "b";
    }
  }
  return board;
}

function countCheckersPieces(board: Array<Array<string | null>>): { r: number; b: number } {
  let r = 0;
  let b = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell === "r" || cell === "R") r++;
      if (cell === "b" || cell === "B") b++;
    }
  }
  return { r, b };
}

function randomBattleshipFleet(): Array<{ id: string; size: number; cells: string[]; sunk: boolean }> {
  const sizes = [4, 3, 3, 2, 2];
  const occupied = new Set<string>();
  const ships: Array<{ id: string; size: number; cells: string[]; sunk: boolean }> = [];

  for (let i = 0; i < sizes.length; i++) {
    const size = sizes[i];
    let placed = false;
    for (let tries = 0; tries < 200 && !placed; tries++) {
      const horiz = Math.random() < 0.5;
      const r = Math.floor(Math.random() * (horiz ? 8 : 8 - size + 1));
      const c = Math.floor(Math.random() * (horiz ? 8 - size + 1 : 8));
      const cells: string[] = [];
      let clash = false;
      for (let k = 0; k < size; k++) {
        const key = `${horiz ? r : r + k},${horiz ? c + k : c}`;
        if (occupied.has(key)) {
          clash = true;
          break;
        }
        cells.push(key);
      }
      if (!clash) {
        cells.forEach((k) => occupied.add(k));
        ships.push({ id: `ship-${i}`, size, cells, sunk: false });
        placed = true;
      }
    }
  }
  return ships;
}

function scoreCodeGuess(secret: string, guess: string): { exact: number; misplaced: number } {
  let exact = 0;
  let misplaced = 0;
  for (let i = 0; i < 3; i++) {
    if (guess[i] === secret[i]) exact++;
    else if (secret.includes(guess[i])) misplaced++;
  }
  return { exact, misplaced };
}

export function initDuelState(gameId: string, playerIds: string[]): Record<string, unknown> {
  const p0 = playerIds[0] || "";
  const p1 = playerIds[1] || "";

  switch (gameId) {
    case "chess": {
      const chess = new Chess();
      return {
        fen: chess.fen(),
        turn: p0,
        whiteId: p0,
        blackId: p1,
        history: [] as string[],
        lastMove: null,
        inCheck: false,
        statusText: "White to move",
      };
    }

    case "rps":
      return {
        round: 1,
        targetWins: 3,
        picks: {} as Record<string, "rock" | "paper" | "scissors">,
        lastRound: null,
        scores: { [p0]: 0, [p1]: 0 },
      };

    case "ttt":
      return {
        board: Array(9).fill(null) as Array<string | null>,
        turn: p0,
        symbols: { [p0]: "X", [p1]: "O" },
        winningLine: [] as number[],
      };

    case "ultimate_ttt":
      return {
        boards: Array.from({ length: 9 }, () => Array(9).fill(null)) as Array<Array<string | null>>,
        metaBoard: Array(9).fill(null) as Array<string | null>,
        activeBoard: null as number | null,
        turn: p0,
        symbols: { [p0]: "X", [p1]: "O" },
      };

    case "connect_four":
      return {
        board: Array.from({ length: 6 }, () => Array(7).fill(null)) as Array<Array<string | null>>,
        turn: p0,
        colors: { [p0]: "R", [p1]: "Y" },
        winningLine: [] as Array<[number, number]>,
        lastCell: null as [number, number] | null,
      };

    case "checkers":
      return {
        board: initialCheckersBoard(),
        turn: p0,
        colors: { [p0]: "r", [p1]: "b" },
        lastMove: null,
      };

    case "battleship":
      return {
        phase: "ready",
        turn: p0,
        fleets: {
          [p0]: randomBattleshipFleet(),
          [p1]: randomBattleshipFleet(),
        },
        shots: {
          [p0]: {} as Record<string, "hit" | "miss">,
          [p1]: {} as Record<string, "hit" | "miss">,
        },
        sunkCounts: { [p0]: 0, [p1]: 0 },
        lastShot: null,
      };

    case "word_battle": {
      const pool = shuffle(WORD_BATTLE_WORDS).slice(0, 5);
      return {
        round: 0,
        totalRounds: 5,
        words: pool,
        scrambled: scrambleWord(pool[0]),
        scores: { [p0]: 0, [p1]: 0 },
        roundWinner: null,
        lastWord: null,
      };
    }

    case "reaction_race": {
      const delayMs = 1500 + Math.floor(Math.random() * 2500);
      return {
        round: 1,
        targetWins: 3,
        goAtMs: Date.now() + delayMs,
        times: {} as Record<string, number>,
        falseStartBy: null as string | null,
        scores: { [p0]: 0, [p1]: 0 },
        lastSummary: "Wait for green!",
      };
    }

    case "memory_match": {
      const deck = shuffle([...MEMORY_SYMBOLS, ...MEMORY_SYMBOLS]);
      return {
        deck,
        flipped: [] as number[],
        matched: [] as number[],
        turn: p0,
        scores: { [p0]: 0, [p1]: 0 },
        lastPair: null as number[] | null,
      };
    }

    case "number_duel":
      return {
        phase: "setup",
        turn: p0,
        secrets: {} as Record<string, string>,
        guesses: {
          [p0]: [] as Array<{ guess: string; exact: number; misplaced: number }>,
          [p1]: [] as Array<{ guess: string; exact: number; misplaced: number }>,
        },
      };

    default:
      return {};
  }
}

export function applyDuelAction(
  gameId: string,
  state: Record<string, unknown>,
  action: GameActionPayload,
  playerId: string,
  playerIds: string[]
): GameActionOutcome {
  if (!playerIds.includes(playerId)) {
    return { ok: false, error: "You are not a player in this match.", nextState: state };
  }
  const p0 = playerIds[0];
  const p1 = playerIds[1];
  const opponentId = playerId === p0 ? p1 : p0;

  // ── 1. CHESS (chess.js authoritative validation) ──────────────────────────
  if (gameId === "chess") {
    if (action.type !== "move") return { ok: false, error: "Invalid chess action.", nextState: state };
    if (state.turn !== playerId) return { ok: false, error: "Not your turn.", nextState: state };
    const from = String(action.from || "");
    const to = String(action.to || "");
    const promotion = action.promotion ? String(action.promotion) : "q";
    const chess = new Chess(String(state.fen));
    try {
      const move = chess.move({ from, to, promotion });
      if (!move) return { ok: false, error: "Illegal chess move.", nextState: state };
      const history = [...((state.history as string[]) || []), move.san];
      const nextTurn = opponentId;
      const nextState: Record<string, unknown> = {
        ...state,
        fen: chess.fen(),
        turn: nextTurn,
        history,
        lastMove: { from, to, san: move.san },
        inCheck: chess.inCheck(),
        statusText: chess.isCheckmate()
          ? "Checkmate!"
          : chess.isDraw()
            ? "Draw"
            : chess.inCheck()
              ? "Check!"
              : `${nextTurn === p0 ? "White" : "Black"} to move`,
      };
      if (chess.isCheckmate()) {
        return {
          ok: true,
          nextState,
          finished: true,
          winnerIds: [playerId],
          scores: { [playerId]: 1, [opponentId]: 0 },
          summary: { reason: "checkmate", moves: history.length },
        };
      }
      if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
        return {
          ok: true,
          nextState,
          finished: true,
          winnerIds: [],
          scores: { [p0]: 0.5, [p1]: 0.5 },
          summary: { reason: "draw", moves: history.length },
        };
      }
      return { ok: true, nextState };
    } catch {
      return { ok: false, error: "Illegal chess move.", nextState: state };
    }
  }

  // ── 2. ROCK PAPER SCISSORS ────────────────────────────────────────────────
  if (gameId === "rps") {
    if (action.type !== "pick") return { ok: false, error: "Invalid action.", nextState: state };
    const pick = String(action.pick || "");
    if (!["rock", "paper", "scissors"].includes(pick)) {
      return { ok: false, error: "Choose rock, paper, or scissors.", nextState: state };
    }
    const picks = { ...((state.picks as Record<string, string>) || {}) };
    if (picks[playerId]) return { ok: false, error: "You already locked in your pick.", nextState: state };
    picks[playerId] = pick;
    const scores = { ...((state.scores as Record<string, number>) || { [p0]: 0, [p1]: 0 }) };

    if (picks[p0] && picks[p1]) {
      const a = picks[p0];
      const b = picks[p1];
      let roundWinner: string | null = null;
      if (a !== b) {
        const p0Wins =
          (a === "rock" && b === "scissors") ||
          (a === "paper" && b === "rock") ||
          (a === "scissors" && b === "paper");
        roundWinner = p0Wins ? p0 : p1;
        scores[roundWinner] = (scores[roundWinner] || 0) + 1;
      }
      const targetWins = Number(state.targetWins || 3);
      const finished = scores[p0] >= targetWins || scores[p1] >= targetWins;
      const winnerIds = finished ? [scores[p0] > scores[p1] ? p0 : p1] : undefined;
      return {
        ok: true,
        nextState: {
          ...state,
          round: Number(state.round || 1) + 1,
          picks: {},
          scores,
          lastRound: { picks: { [p0]: a, [p1]: b }, winnerId: roundWinner },
        },
        finished,
        winnerIds,
        scores,
      };
    }

    return { ok: true, nextState: { ...state, picks } };
  }

  // ── 3. TIC TAC TOE ────────────────────────────────────────────────────────
  if (gameId === "ttt") {
    if (action.type !== "place") return { ok: false, error: "Invalid move.", nextState: state };
    if (state.turn !== playerId) return { ok: false, error: "Not your turn.", nextState: state };
    const idx = Number(action.index);
    const board = [...((state.board as Array<string | null>) || Array(9).fill(null))];
    if (!Number.isInteger(idx) || idx < 0 || idx > 8 || board[idx] !== null) {
      return { ok: false, error: "Cell is unavailable.", nextState: state };
    }
    const symbols = state.symbols as Record<string, string>;
    board[idx] = symbols[playerId] || "X";
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
    ];
    for (const line of lines) {
      const [a, b, c] = line;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return {
          ok: true,
          nextState: { ...state, board, turn: opponentId, winningLine: line },
          finished: true,
          winnerIds: [playerId],
          scores: { [playerId]: 1, [opponentId]: 0 },
        };
      }
    }
    const isDraw = board.every((c) => c !== null);
    return {
      ok: true,
      nextState: { ...state, board, turn: opponentId, winningLine: [] },
      finished: isDraw,
      winnerIds: isDraw ? [] : undefined,
      scores: isDraw ? { [p0]: 0, [p1]: 0 } : undefined,
    };
  }

  // ── 4. ULTIMATE TIC TAC TOE ───────────────────────────────────────────────
  if (gameId === "ultimate_ttt") {
    if (action.type !== "place") return { ok: false, error: "Invalid move.", nextState: state };
    if (state.turn !== playerId) return { ok: false, error: "Not your turn.", nextState: state };
    const bIdx = Number(action.boardIndex);
    const cIdx = Number(action.cellIndex);
    if (!Number.isInteger(bIdx) || bIdx < 0 || bIdx > 8 || !Number.isInteger(cIdx) || cIdx < 0 || cIdx > 8) {
      return { ok: false, error: "Invalid cell.", nextState: state };
    }
    const activeBoard = state.activeBoard as number | null;
    if (activeBoard !== null && activeBoard !== bIdx) {
      return { ok: false, error: `You must play on board ${activeBoard + 1}.`, nextState: state };
    }
    const boards = (state.boards as Array<Array<string | null>>).map((b) => b.slice());
    const metaBoard = (state.metaBoard as Array<string | null>).slice();
    if (metaBoard[bIdx] !== null || boards[bIdx][cIdx] !== null) {
      return { ok: false, error: "That square is already occupied.", nextState: state };
    }
    const symbols = state.symbols as Record<string, string>;
    const sym = symbols[playerId] || "X";
    boards[bIdx][cIdx] = sym;

    const subWin = checkLine3(boards[bIdx]);
    if (subWin) metaBoard[bIdx] = subWin;
    else if (boards[bIdx].every((x) => x !== null)) metaBoard[bIdx] = "D";

    const nextActive =
      metaBoard[cIdx] === null && boards[cIdx].some((x) => x === null) ? cIdx : null;

    const metaWin = checkLine3(metaBoard.map((m) => (m === "D" ? null : m)));
    if (metaWin) {
      return {
        ok: true,
        nextState: { ...state, boards, metaBoard, activeBoard: null, turn: opponentId },
        finished: true,
        winnerIds: [playerId],
        scores: { [playerId]: 1, [opponentId]: 0 },
      };
    }
    const isDraw = metaBoard.every((m) => m !== null);
    return {
      ok: true,
      nextState: { ...state, boards, metaBoard, activeBoard: nextActive, turn: opponentId },
      finished: isDraw,
      winnerIds: isDraw ? [] : undefined,
      scores: isDraw ? { [p0]: 0, [p1]: 0 } : undefined,
    };
  }

  // ── 5. CONNECT FOUR ───────────────────────────────────────────────────────
  if (gameId === "connect_four") {
    if (action.type !== "drop") return { ok: false, error: "Invalid move.", nextState: state };
    if (state.turn !== playerId) return { ok: false, error: "Not your turn.", nextState: state };
    const col = Number(action.col);
    if (!Number.isInteger(col) || col < 0 || col > 6) {
      return { ok: false, error: "Choose column 1 to 7.", nextState: state };
    }
    const board = (state.board as Array<Array<string | null>>).map((row) => row.slice());
    let targetRow = -1;
    for (let r = 5; r >= 0; r--) {
      if (board[r][col] === null) {
        targetRow = r;
        break;
      }
    }
    if (targetRow === -1) return { ok: false, error: "That column is full.", nextState: state };
    const colors = state.colors as Record<string, string>;
    board[targetRow][col] = colors[playerId] || "R";
    const { winner, line } = checkConnectFourWinner(board);
    if (winner) {
      return {
        ok: true,
        nextState: { ...state, board, turn: opponentId, winningLine: line, lastCell: [targetRow, col] },
        finished: true,
        winnerIds: [playerId],
        scores: { [playerId]: 1, [opponentId]: 0 },
      };
    }
    const isDraw = board[0].every((c) => c !== null);
    return {
      ok: true,
      nextState: { ...state, board, turn: opponentId, winningLine: [], lastCell: [targetRow, col] },
      finished: isDraw,
      winnerIds: isDraw ? [] : undefined,
      scores: isDraw ? { [p0]: 0, [p1]: 0 } : undefined,
    };
  }

  // ── 6. CHECKERS ───────────────────────────────────────────────────────────
  if (gameId === "checkers") {
    if (action.type !== "move") return { ok: false, error: "Invalid move.", nextState: state };
    if (state.turn !== playerId) return { ok: false, error: "Not your turn.", nextState: state };
    const fr = Number(action.fromRow);
    const fc = Number(action.fromCol);
    const tr = Number(action.toRow);
    const tc = Number(action.toCol);
    if ([fr, fc, tr, tc].some((n) => !Number.isInteger(n) || n < 0 || n > 7)) {
      return { ok: false, error: "Coordinates out of bounds.", nextState: state };
    }
    const board = (state.board as Array<Array<string | null>>).map((row) => row.slice());
    const piece = board[fr][fc];
    const colors = state.colors as Record<string, string>;
    const myColor = colors[playerId] || "r";
    if (!piece || piece.toLowerCase() !== myColor) {
      return { ok: false, error: "Select one of your own pieces.", nextState: state };
    }
    if (board[tr][tc] !== null) return { ok: false, error: "Target square is occupied.", nextState: state };
    const isKing = piece === piece.toUpperCase();
    const dr = tr - fr;
    const dc = tc - fc;
    const forwardDir = myColor === "r" ? 1 : -1;

    if (!isKing && Math.sign(dr) !== forwardDir) {
      return { ok: false, error: "Regular pieces can only move forward.", nextState: state };
    }
    let captured = false;
    if (Math.abs(dr) === 1 && Math.abs(dc) === 1) {
      board[tr][tc] = piece;
      board[fr][fc] = null;
    } else if (Math.abs(dr) === 2 && Math.abs(dc) === 2) {
      const mr = fr + dr / 2;
      const mc = fc + dc / 2;
      const mid = board[mr][mc];
      if (!mid || mid.toLowerCase() === myColor) {
        return { ok: false, error: "You can only jump an opponent piece.", nextState: state };
      }
      board[tr][tc] = piece;
      board[fr][fc] = null;
      board[mr][mc] = null;
      captured = true;
    } else {
      return { ok: false, error: "Invalid diagonal checkers move.", nextState: state };
    }
    // Crown king
    if ((myColor === "r" && tr === 7) || (myColor === "b" && tr === 0)) {
      board[tr][tc] = myColor.toUpperCase();
    }
    const counts = countCheckersPieces(board);
    const enemyLeft = myColor === "r" ? counts.b : counts.r;
    const finished = enemyLeft === 0;
    return {
      ok: true,
      nextState: {
        ...state,
        board,
        turn: opponentId,
        lastMove: { fr, fc, tr, tc, captured },
      },
      finished,
      winnerIds: finished ? [playerId] : undefined,
      scores: finished ? { [playerId]: 1, [opponentId]: 0 } : undefined,
    };
  }

  // ── 7. BATTLESHIP ─────────────────────────────────────────────────────────
  if (gameId === "battleship") {
    if (action.type === "randomize_fleet") {
      const fleets = { ...(state.fleets as Record<string, ReturnType<typeof randomBattleshipFleet>>) };
      fleets[playerId] = randomBattleshipFleet();
      return { ok: true, nextState: { ...state, fleets } };
    }
    if (action.type !== "fire") return { ok: false, error: "Invalid battleship action.", nextState: state };
    if (state.turn !== playerId) return { ok: false, error: "Not your turn to fire.", nextState: state };
    const r = Number(action.row);
    const c = Number(action.col);
    if (!Number.isInteger(r) || r < 0 || r > 7 || !Number.isInteger(c) || c < 0 || c > 7) {
      return { ok: false, error: "Target out of range.", nextState: state };
    }
    const key = `${r},${c}`;
    const shotsAll = { ...(state.shots as Record<string, Record<string, "hit" | "miss">>) };
    const myShots = { ...(shotsAll[playerId] || {}) };
    if (myShots[key]) return { ok: false, error: "You already fired there.", nextState: state };

    const fleets = state.fleets as Record<string, Array<{ id: string; size: number; cells: string[]; sunk: boolean }>>;
    const enemyFleet = (fleets[opponentId] || []).map((s) => ({ ...s, cells: s.cells.slice() }));
    const hitShip = enemyFleet.find((s) => s.cells.includes(key));
    myShots[key] = hitShip ? "hit" : "miss";
    shotsAll[playerId] = myShots;

    let sunkCount = 0;
    for (const s of enemyFleet) {
      s.sunk = s.cells.every((cell) => myShots[cell] === "hit");
      if (s.sunk) sunkCount++;
    }
    const sunkCounts = { ...(state.sunkCounts as Record<string, number>), [playerId]: sunkCount };
    const finished = enemyFleet.length > 0 && sunkCount === enemyFleet.length;
    return {
      ok: true,
      nextState: {
        ...state,
        shots: shotsAll,
        fleets: { ...fleets, [opponentId]: enemyFleet },
        sunkCounts,
        turn: hitShip ? playerId : opponentId, // bonus turn on hit!
        lastShot: { by: playerId, key, result: hitShip ? "hit" : "miss" },
      },
      finished,
      winnerIds: finished ? [playerId] : undefined,
      scores: finished ? { [playerId]: sunkCount, [opponentId]: sunkCounts[opponentId] || 0 } : sunkCounts,
    };
  }

  // ── 8. WORD BATTLE ────────────────────────────────────────────────────────
  if (gameId === "word_battle") {
    if (action.type !== "guess") return { ok: false, error: "Invalid action.", nextState: state };
    const guess = String(action.word || "").trim().toUpperCase();
    const round = Number(state.round || 0);
    const words = (state.words as string[]) || [];
    const target = words[round];
    if (!target) return { ok: false, error: "Match already ended.", nextState: state };
    if (guess !== target) {
      return { ok: false, error: "Not quite — try unscrambling again!", nextState: state };
    }
    const scores = { ...(state.scores as Record<string, number>) };
    scores[playerId] = (scores[playerId] || 0) + 100;
    const nextRound = round + 1;
    const finished = nextRound >= words.length;
    const winnerIds = finished
      ? scores[p0] === scores[p1]
        ? []
        : [scores[p0] > scores[p1] ? p0 : p1]
      : undefined;
    return {
      ok: true,
      nextState: {
        ...state,
        round: nextRound,
        scrambled: finished ? "" : scrambleWord(words[nextRound]),
        scores,
        roundWinner: playerId,
        lastWord: target,
      },
      finished,
      winnerIds,
      scores,
    };
  }

  // ── 9. REACTION RACE ──────────────────────────────────────────────────────
  if (gameId === "reaction_race") {
    if (action.type === "next_round") {
      return {
        ok: true,
        nextState: {
          ...state,
          round: Number(state.round || 1) + 1,
          goAtMs: Date.now() + 1500 + Math.floor(Math.random() * 2500),
          times: {},
          falseStartBy: null,
          lastSummary: "Wait for green!",
        },
      };
    }
    if (action.type !== "tap") return { ok: false, error: "Invalid action.", nextState: state };
    const nowMs = Date.now();
    const goAtMs = Number(state.goAtMs || 0);
    const scores = { ...(state.scores as Record<string, number>) };
    const targetWins = Number(state.targetWins || 3);

    // False start!
    if (nowMs < goAtMs) {
      scores[opponentId] = (scores[opponentId] || 0) + 1;
      const finished = scores[opponentId] >= targetWins;
      return {
        ok: true,
        nextState: {
          ...state,
          round: Number(state.round || 1) + 1,
          goAtMs: nowMs + 2200 + Math.floor(Math.random() * 2200),
          times: {},
          falseStartBy: playerId,
          scores,
          lastSummary: "False start! Point to opponent.",
        },
        finished,
        winnerIds: finished ? [opponentId] : undefined,
        scores,
      };
    }

    const times = { ...(state.times as Record<string, number>) };
    if (times[playerId] !== undefined) return { ok: false, error: "Already tapped this round.", nextState: state };
    const reactionMs = Math.max(50, nowMs - goAtMs);
    times[playerId] = reactionMs;

    if (times[p0] !== undefined && times[p1] !== undefined) {
      const winner = times[p0] <= times[p1] ? p0 : p1;
      scores[winner] = (scores[winner] || 0) + 1;
      const finished = scores[winner] >= targetWins;
      return {
        ok: true,
        nextState: {
          ...state,
          round: Number(state.round || 1) + 1,
          goAtMs: nowMs + 2200 + Math.floor(Math.random() * 2200),
          times: {},
          falseStartBy: null,
          scores,
          lastSummary: `${Math.min(times[p0], times[p1])}ms won the round!`,
        },
        finished,
        winnerIds: finished ? [winner] : undefined,
        scores,
      };
    }
    return {
      ok: true,
      nextState: { ...state, times, lastSummary: `Locked ${reactionMs}ms — waiting for rival…` },
    };
  }

  // ── 10. MEMORY MATCH ──────────────────────────────────────────────────────
  if (gameId === "memory_match") {
    if (action.type !== "flip") return { ok: false, error: "Invalid action.", nextState: state };
    if (state.turn !== playerId) return { ok: false, error: "Not your turn.", nextState: state };
    const idx = Number(action.index);
    const deck = (state.deck as string[]) || [];
    const matched = new Set<number>((state.matched as number[]) || []);
    const flipped = [...((state.flipped as number[]) || [])];
    if (!Number.isInteger(idx) || idx < 0 || idx >= deck.length || matched.has(idx) || flipped.includes(idx)) {
      return { ok: false, error: "Invalid card.", nextState: state };
    }
    // Clear previous mismatched pair automatically on next turn flip
    const baseFlipped = flipped.length >= 2 ? [] : flipped;
    baseFlipped.push(idx);
    const scores = { ...(state.scores as Record<string, number>) };

    if (baseFlipped.length === 2) {
      const [a, b] = baseFlipped;
      if (deck[a] === deck[b]) {
        matched.add(a);
        matched.add(b);
        scores[playerId] = (scores[playerId] || 0) + 1;
        const finished = matched.size === deck.length;
        const winnerIds = finished
          ? scores[p0] === scores[p1]
            ? []
            : [scores[p0] > scores[p1] ? p0 : p1]
          : undefined;
        return {
          ok: true,
          nextState: {
            ...state,
            flipped: [],
            matched: Array.from(matched),
            scores,
            turn: playerId, // go again on match
            lastPair: [a, b],
          },
          finished,
          winnerIds,
          scores,
        };
      }
      return {
        ok: true,
        nextState: {
          ...state,
          flipped: baseFlipped,
          matched: Array.from(matched),
          scores,
          turn: opponentId,
          lastPair: [a, b],
        },
      };
    }

    return { ok: true, nextState: { ...state, flipped: baseFlipped } };
  }

  // ── 11. NUMBER DUEL (Bulls & Cows 3-digit) ────────────────────────────────
  if (gameId === "number_duel") {
    const secrets = { ...(state.secrets as Record<string, string>) };
    if (action.type === "set_secret") {
      const code = String(action.code || "");
      if (!/^\d{3}$/.test(code) || new Set(code).size !== 3) {
        return { ok: false, error: "Enter 3 unique digits (e.g. 482).", nextState: state };
      }
      secrets[playerId] = code;
      const bothReady = Boolean(secrets[p0] && secrets[p1]);
      return {
        ok: true,
        nextState: {
          ...state,
          secrets,
          phase: bothReady ? "guess" : "setup",
        },
      };
    }
    if (action.type === "guess") {
      if (state.phase !== "guess") return { ok: false, error: "Waiting for both players to lock their code.", nextState: state };
      if (state.turn !== playerId) return { ok: false, error: "Not your turn.", nextState: state };
      const code = String(action.code || "");
      if (!/^\d{3}$/.test(code) || new Set(code).size !== 3) {
        return { ok: false, error: "Guess must be 3 unique digits.", nextState: state };
      }
      const result = scoreCodeGuess(secrets[opponentId], code);
      const guessesAll = { ...(state.guesses as Record<string, Array<{ guess: string; exact: number; misplaced: number }>>) };
      guessesAll[playerId] = [...(guessesAll[playerId] || []), { guess: code, ...result }];
      const finished = result.exact === 3;
      return {
        ok: true,
        nextState: { ...state, guesses: guessesAll, turn: opponentId },
        finished,
        winnerIds: finished ? [playerId] : undefined,
        scores: finished ? { [playerId]: 1, [opponentId]: 0 } : undefined,
      };
    }
  }

  return { ok: false, error: "Unsupported action.", nextState: state };
}

export function sanitizeDuelStateForViewer(
  gameId: string,
  state: Record<string, unknown>,
  viewerId: string
): Record<string, unknown> {
  if (gameId === "rps") {
    const picks = (state.picks as Record<string, string>) || {};
    const hidden: Record<string, string> = {};
    for (const [uid, val] of Object.entries(picks)) {
      hidden[uid] = uid === viewerId ? val : "__HIDDEN__";
    }
    return { ...state, picks: hidden };
  }
  if (gameId === "battleship") {
    const fleets = (state.fleets as Record<string, Array<{ id: string; size: number; cells: string[]; sunk: boolean }>>) || {};
    const sanitized: Record<string, Array<{ id: string; size: number; cells: string[]; sunk: boolean }>> = {};
    for (const [uid, fleet] of Object.entries(fleets)) {
      if (uid === viewerId) sanitized[uid] = fleet;
      else sanitized[uid] = fleet.map((s) => ({ ...s, cells: s.sunk ? s.cells : [] }));
    }
    return { ...state, fleets: sanitized };
  }
  if (gameId === "number_duel") {
    const secrets = (state.secrets as Record<string, string>) || {};
    const sanitized: Record<string, string> = {};
    for (const [uid, code] of Object.entries(secrets)) {
      sanitized[uid] = uid === viewerId ? code : "•••";
    }
    return { ...state, secrets: sanitized };
  }
  return state;
}
