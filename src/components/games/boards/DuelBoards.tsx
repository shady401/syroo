import { useEffect, useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import { RotateCcw, Crosshair, Zap, Lock, Send, CheckCircle2 } from "lucide-react";
import type { UserProfile } from "@/components/chat/types";
import type { GameActionPayload, GameRoomRow } from "@/lib/games/types";

interface DuelBoardProps {
  room: GameRoomRow;
  viewerId: string;
  profilesById: Record<string, UserProfile>;
  state: Record<string, unknown>;
  onAction: (action: GameActionPayload) => Promise<{ ok: boolean; error?: string }>;
  isSpectator: boolean;
}

const PIECE_UNICODE: Record<string, string> = {
  wp: "♙", wn: "♘", wb: "♗", wr: "♖", wq: "♕", wk: "♔",
  bp: "♟", bn: "♞", bb: "♝", br: "♜", bq: "♛", bk: "♚",
};

function nameOf(profiles: Record<string, UserProfile>, id?: string) {
  if (!id) return "Opponent";
  return profiles[id]?.full_name || profiles[id]?.username || "Player";
}

export const DuelBoards = ({ room, viewerId, profilesById, state, onAction, isSpectator }: DuelBoardProps) => {
  const p0 = room.player_ids[0];
  const p1 = room.player_ids[1];
  const opponentId = viewerId === p0 ? p1 : p0;
  const isMyTurn = state.turn === viewerId;

  // ── 1. CHESS ────────────────────────────────────────────────────────────────
  if (room.game_id === "chess") {
    return (
      <ChessBoardView
        fen={String(state.fen || new Chess().fen())}
        viewerId={viewerId}
        whiteId={String(state.whiteId || p0)}
        isMyTurn={isMyTurn && !isSpectator}
        statusText={String(state.statusText || "")}
        inCheck={Boolean(state.inCheck)}
        history={(state.history as string[]) || []}
        lastMove={state.lastMove as { from: string; to: string; san: string } | null}
        onMove={(from, to) => onAction({ type: "move", from, to, promotion: "q" })}
      />
    );
  }

  // ── 2. ROCK PAPER SCISSORS ──────────────────────────────────────────────────
  if (room.game_id === "rps") {
    const picks = (state.picks as Record<string, string>) || {};
    const myPick = picks[viewerId];
    const oppPicked = Boolean(picks[opponentId]);
    const scores = (state.scores as Record<string, number>) || {};
    const lastRound = state.lastRound as { picks: Record<string, string>; winnerId: string | null } | null;
    const choices: Array<{ id: "rock" | "paper" | "scissors"; label: string; emoji: string }> = [
      { id: "rock", label: "Rock", emoji: "✊" },
      { id: "paper", label: "Paper", emoji: "✋" },
      { id: "scissors", label: "Scissors", emoji: "✌️" },
    ];
    return (
      <div className="w-full max-w-md mx-auto space-y-6 text-center">
        <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10">
          <div>
            <p className="text-[11px] text-white/45">Round {Number(state.round || 1)} · First to {Number(state.targetWins || 3)}</p>
            <p className="text-sm font-semibold text-white mt-0.5 tabular-nums">
              {nameOf(profilesById, viewerId)} {scores[viewerId] || 0} — {scores[opponentId] || 0} {nameOf(profilesById, opponentId)}
            </p>
          </div>
          <span className="text-xs text-white/55">
            {myPick ? "Locked in" : oppPicked ? "Opponent ready" : "Pick hidden"}
          </span>
        </div>

        {lastRound && (
          <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10">
            <p className="text-xs text-white/45 mb-2">Previous Round</p>
            <div className="flex items-center justify-center gap-6 text-3xl">
              <div className="flex flex-col items-center gap-1">
                <span>{choices.find((c) => c.id === lastRound.picks[viewerId])?.emoji || "—"}</span>
                <span className="text-[11px] text-white/60">You</span>
              </div>
              <span className="text-xs text-white/30 font-semibold">VS</span>
              <div className="flex flex-col items-center gap-1">
                <span>{choices.find((c) => c.id === lastRound.picks[opponentId])?.emoji || "—"}</span>
                <span className="text-[11px] text-white/60">{nameOf(profilesById, opponentId)}</span>
              </div>
            </div>
            <p className="text-xs font-medium text-white/80 mt-2">
              {lastRound.winnerId === null
                ? "Round draw"
                : lastRound.winnerId === viewerId
                  ? "You won the round"
                  : `${nameOf(profilesById, lastRound.winnerId)} won the round`}
            </p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          {choices.map((c) => {
            const selected = myPick === c.id;
            return (
              <button
                key={c.id}
                type="button"
                disabled={isSpectator || Boolean(myPick)}
                onClick={() => void onAction({ type: "pick", pick: c.id })}
                className={`py-6 rounded-2xl border flex flex-col items-center gap-2 transition-all active:scale-95 disabled:opacity-60 ${
                  selected
                    ? "bg-violet-500/20 border-violet-400 text-white"
                    : "bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-white/85"
                }`}
              >
                <span className="text-4xl">{c.emoji}</span>
                <span className="text-xs font-semibold">{c.label}</span>
              </button>
            );
          })}
        </div>
        {myPick && !isSpectator && (
          <p className="text-xs text-white/50">Waiting for {nameOf(profilesById, opponentId)} to lock in…</p>
        )}
      </div>
    );
  }

  // ── 3. TIC TAC TOE ──────────────────────────────────────────────────────────
  if (room.game_id === "ttt") {
    const board = (state.board as Array<string | null>) || Array(9).fill(null);
    const winningLine = (state.winningLine as number[]) || [];
    const symbols = (state.symbols as Record<string, string>) || {};
    const mySymbol = symbols[viewerId] || "X";
    return (
      <div className="w-full max-w-xs mx-auto space-y-4">
        <div className="flex items-center justify-between text-xs text-white/60 px-1">
          <span>You play <strong className="text-white">{mySymbol}</strong></span>
          <span className={isMyTurn ? "text-cyan-400 font-semibold" : "text-white/45"}>
            {isSpectator ? `${nameOf(profilesById, String(state.turn))}'s turn` : isMyTurn ? "Your turn" : "Opponent's turn"}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2.5 p-2.5 rounded-2xl bg-white/[0.03] border border-white/10">
          {board.map((cell, idx) => {
            const win = winningLine.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                data-testid={`ttt-cell-${idx}`}
                disabled={isSpectator || !isMyTurn || cell !== null}
                onClick={() => void onAction({ type: "place", index: idx })}
                className={`aspect-square rounded-xl border text-4xl font-syne font-bold flex items-center justify-center transition-all active:scale-95 ${
                  win
                    ? "bg-cyan-500/25 border-cyan-400 text-cyan-200"
                    : "bg-[#0e0e11] border-white/10 hover:border-white/25 disabled:cursor-default"
                } ${cell === "X" ? "text-cyan-400" : cell === "O" ? "text-pink-400" : ""}`}
              >
                {cell}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ── 4. ULTIMATE TIC TAC TOE ─────────────────────────────────────────────────
  if (room.game_id === "ultimate_ttt") {
    const boards = (state.boards as Array<Array<string | null>>) || Array.from({ length: 9 }, () => Array(9).fill(null));
    const metaBoard = (state.metaBoard as Array<string | null>) || Array(9).fill(null);
    const activeBoard = state.activeBoard as number | null;
    return (
      <div className="w-full max-w-md mx-auto space-y-3">
        <div className="flex items-center justify-between text-xs text-white/60 px-1">
          <span>{activeBoard === null ? "Play in any open mini-board" : `Play in board #${activeBoard + 1}`}</span>
          <span className={isMyTurn ? "text-indigo-400 font-semibold" : "text-white/45"}>
            {isMyTurn ? "Your turn" : "Waiting…"}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 p-2 rounded-2xl bg-white/[0.03] border border-white/10">
          {boards.map((sub, bIdx) => {
            const meta = metaBoard[bIdx];
            const isTarget = !meta && (activeBoard === null || activeBoard === bIdx);
            return (
              <div
                key={bIdx}
                className={`relative grid grid-cols-3 gap-0.5 p-1 rounded-xl border ${
                  isTarget && isMyTurn ? "border-indigo-400/70 bg-indigo-500/10" : "border-white/10 bg-[#0b0b0e]"
                }`}
              >
                {meta ? (
                  <div className="col-span-3 aspect-square flex items-center justify-center font-syne text-3xl font-bold text-indigo-300">
                    {meta === "D" ? "—" : meta}
                  </div>
                ) : (
                  sub.map((cell, cIdx) => (
                    <button
                      key={cIdx}
                      type="button"
                      disabled={isSpectator || !isMyTurn || !isTarget || cell !== null}
                      onClick={() => void onAction({ type: "place", boardIndex: bIdx, cellIndex: cIdx })}
                      className={`aspect-square rounded text-xs font-bold flex items-center justify-center bg-black/50 hover:bg-white/10 disabled:hover:bg-black/50 ${
                        cell === "X" ? "text-cyan-400" : "text-pink-400"
                      }`}
                    >
                      {cell}
                    </button>
                  ))
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ── 5. CONNECT FOUR ─────────────────────────────────────────────────────────
  if (room.game_id === "connect_four") {
    const board = (state.board as Array<Array<string | null>>) || Array.from({ length: 6 }, () => Array(7).fill(null));
    const winningLine = (state.winningLine as Array<[number, number]>) || [];
    const winSet = new Set(winningLine.map(([r, c]) => `${r},${c}`));
    const colors = (state.colors as Record<string, string>) || {};
    const myColor = colors[viewerId] || "R";
    return (
      <div className="w-full max-w-md mx-auto space-y-3">
        <div className="flex items-center justify-between text-xs text-white/60 px-1">
          <span className="flex items-center gap-1.5">
            Your disc:
            <span className={`w-3 h-3 rounded-full inline-block ${myColor === "R" ? "bg-rose-500" : "bg-amber-400"}`} />
          </span>
          <span className={isMyTurn ? "text-pink-400 font-semibold" : "text-white/45"}>
            {isSpectator ? `${nameOf(profilesById, String(state.turn))}'s turn` : isMyTurn ? "Tap a column" : "Opponent's turn"}
          </span>
        </div>
        <div className="p-2.5 sm:p-3 rounded-2xl bg-[#101016] border border-white/10">
          <div className="grid grid-cols-7 gap-1.5 mb-2">
            {[0, 1, 2, 3, 4, 5, 6].map((col) => (
              <button
                key={col}
                type="button"
                data-testid={`c4-col-${col}`}
                disabled={isSpectator || !isMyTurn || board[0][col] !== null}
                onClick={() => void onAction({ type: "drop", col })}
                className="h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.15] disabled:opacity-30 text-[11px] font-semibold text-white/80 transition-colors"
              >
                ↓{col + 1}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {board.map((row, rIdx) =>
              row.map((cell, cIdx) => {
                const isWin = winSet.has(`${rIdx},${cIdx}`);
                return (
                  <button
                    key={`${rIdx}-${cIdx}`}
                    type="button"
                    disabled={isSpectator || !isMyTurn || board[0][cIdx] !== null}
                    onClick={() => void onAction({ type: "drop", col: cIdx })}
                    className={`aspect-square rounded-full border transition-all ${
                      cell === "R"
                        ? "bg-rose-500 border-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.45)]"
                        : cell === "Y"
                          ? "bg-amber-400 border-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.45)]"
                          : "bg-black/70 border-white/10"
                    } ${isWin ? "ring-2 ring-white scale-105" : ""}`}
                    aria-label={`Column ${cIdx + 1} row ${rIdx + 1}`}
                  />
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── 6. CHECKERS ─────────────────────────────────────────────────────────────
  if (room.game_id === "checkers") {
    return (
      <CheckersBoardView
        board={(state.board as Array<Array<string | null>>) || []}
        myColor={((state.colors as Record<string, string>) || {})[viewerId] || "r"}
        isMyTurn={isMyTurn && !isSpectator}
        onMove={(fr, fc, tr, tc) => onAction({ type: "move", fromRow: fr, fromCol: fc, toRow: tr, toCol: tc })}
      />
    );
  }

  // ── 7. BATTLESHIP ───────────────────────────────────────────────────────────
  if (room.game_id === "battleship") {
    const fleets = (state.fleets as Record<string, Array<{ id: string; size: number; cells: string[]; sunk: boolean }>>) || {};
    const shots = (state.shots as Record<string, Record<string, "hit" | "miss">>) || {};
    const sunkCounts = (state.sunkCounts as Record<string, number>) || {};
    const myFleet = fleets[viewerId] || [];
    const myCells = new Set(myFleet.flatMap((s) => s.cells));
    const myShots = shots[viewerId] || {};
    const enemyShots = shots[opponentId] || {};
    return (
      <div className="w-full max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-white/65">
          <span className="tabular-nums">
            Enemy sunk: <strong className="text-teal-300">{sunkCounts[viewerId] || 0}/5</strong> · Your ships lost:{" "}
            <strong className="text-rose-300">{sunkCounts[opponentId] || 0}/5</strong>
          </span>
          <div className="flex items-center gap-2">
            {Object.keys(myShots).length === 0 && Object.keys(enemyShots).length === 0 && !isSpectator && (
              <button
                type="button"
                onClick={() => void onAction({ type: "randomize_fleet" })}
                className="h-7 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Shuffle Fleet
              </button>
            )}
            <span className={isMyTurn ? "text-teal-400 font-semibold" : "text-white/45"}>
              {isMyTurn ? "Fire at enemy waters" : "Opponent aiming…"}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3 rounded-2xl bg-[#0a0f12] border border-white/10">
            <p className="text-[11px] font-semibold text-white/60 mb-2 flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-teal-400" /> Enemy Grid (Tap to Fire)
            </p>
            <div className="grid grid-cols-8 gap-1">
              {Array.from({ length: 64 }, (_, i) => {
                const r = Math.floor(i / 8);
                const c = i % 8;
                const k = `${r},${c}`;
                const s = myShots[k];
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={isSpectator || !isMyTurn || Boolean(s)}
                    onClick={() => void onAction({ type: "fire", row: r, col: c })}
                    className={`aspect-square rounded border transition-colors ${
                      s === "hit"
                        ? "bg-rose-500/80 border-rose-300"
                        : s === "miss"
                          ? "bg-white/15 border-white/20"
                          : "bg-teal-950/40 border-teal-500/20 hover:bg-teal-500/30"
                    }`}
                    aria-label={`Fire ${r + 1},${c + 1}`}
                  />
                );
              })}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-[#0b0b0e] border border-white/10">
            <p className="text-[11px] font-semibold text-white/60 mb-2">Your Fleet</p>
            <div className="grid grid-cols-8 gap-1">
              {Array.from({ length: 64 }, (_, i) => {
                const r = Math.floor(i / 8);
                const c = i % 8;
                const k = `${r},${c}`;
                const hasShip = myCells.has(k);
                const hit = enemyShots[k] === "hit";
                const miss = enemyShots[k] === "miss";
                return (
                  <div
                    key={k}
                    className={`aspect-square rounded border ${
                      hit
                        ? "bg-rose-500 border-rose-200"
                        : hasShip
                          ? "bg-sky-500/45 border-sky-400/60"
                          : miss
                            ? "bg-white/10 border-white/15"
                            : "bg-black/40 border-white/5"
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── 8. WORD BATTLE ──────────────────────────────────────────────────────────
  if (room.game_id === "word_battle") {
    return (
      <WordBattleView
        round={Number(state.round || 0)}
        totalRounds={Number(state.totalRounds || 5)}
        scrambled={String(state.scrambled || "")}
        lastWord={state.lastWord ? String(state.lastWord) : null}
        scores={(state.scores as Record<string, number>) || {}}
        viewerId={viewerId}
        opponentId={opponentId}
        profilesById={profilesById}
        isSpectator={isSpectator}
        onGuess={(word) => onAction({ type: "guess", word })}
      />
    );
  }

  // ── 9. REACTION RACE ────────────────────────────────────────────────────────
  if (room.game_id === "reaction_race") {
    return (
      <ReactionRaceView
        goAtMs={Number(state.goAtMs || 0)}
        scores={(state.scores as Record<string, number>) || {}}
        lastSummary={String(state.lastSummary || "Wait for green!")}
        round={Number(state.round || 1)}
        targetWins={Number(state.targetWins || 3)}
        viewerId={viewerId}
        opponentId={opponentId}
        profilesById={profilesById}
        isSpectator={isSpectator}
        onTap={() => onAction({ type: "tap" })}
      />
    );
  }

  // ── 10. MEMORY MATCH ────────────────────────────────────────────────────────
  if (room.game_id === "memory_match") {
    const deck = (state.deck as string[]) || [];
    const flipped = new Set<number>((state.flipped as number[]) || []);
    const matched = new Set<number>((state.matched as number[]) || []);
    const scores = (state.scores as Record<string, number>) || {};
    return (
      <div className="w-full max-w-sm mx-auto space-y-4">
        <div className="flex items-center justify-between text-xs text-white/60">
          <span className="tabular-nums">You {scores[viewerId] || 0} — {scores[opponentId] || 0} Rival</span>
          <span className={isMyTurn ? "text-purple-400 font-semibold" : "text-white/45"}>
            {isMyTurn ? "Flip two cards" : "Opponent's turn"}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2.5">
          {deck.map((sym, idx) => {
            const open = flipped.has(idx) || matched.has(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={isSpectator || !isMyTurn || matched.has(idx)}
                onClick={() => void onAction({ type: "flip", index: idx })}
                className={`aspect-square rounded-xl border text-2xl flex items-center justify-center transition-all active:scale-95 ${
                  matched.has(idx)
                    ? "bg-purple-500/20 border-purple-400/50"
                    : open
                      ? "bg-white/10 border-white/30"
                      : "bg-[#111116] border-white/10 hover:border-purple-400/50"
                }`}
              >
                {open ? sym : "?"}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ── 11. NUMBER DUEL ─────────────────────────────────────────────────────────
  if (room.game_id === "number_duel") {
    return (
      <NumberDuelView
        phase={String(state.phase || "setup")}
        isMyTurn={isMyTurn && !isSpectator}
        viewerId={viewerId}
        opponentId={opponentId}
        secrets={(state.secrets as Record<string, string>) || {}}
        guesses={(state.guesses as Record<string, Array<{ guess: string; exact: number; misplaced: number }>>) || {}}
        isSpectator={isSpectator}
        onAction={onAction}
      />
    );
  }

  return <p className="text-sm text-white/60 text-center">Loading board…</p>;
};

// ── Chess Subcomponent ────────────────────────────────────────────────────────
function ChessBoardView({
  fen,
  viewerId,
  whiteId,
  isMyTurn,
  statusText,
  inCheck,
  history,
  lastMove,
  onMove,
}: {
  fen: string;
  viewerId: string;
  whiteId: string;
  isMyTurn: boolean;
  statusText: string;
  inCheck: boolean;
  history: string[];
  lastMove: { from: string; to: string; san: string } | null;
  onMove: (from: string, to: string) => Promise<{ ok: boolean }>;
}) {
  const [selected, setSelected] = useState<Square | null>(null);
  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);
  const isWhite = viewerId === whiteId;
  const board = chess.board();
  const ranks = isWhite ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const files = isWhite ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const legalTargets = useMemo(() => {
    if (!selected) return new Set<string>();
    return new Set(chess.moves({ square: selected, verbose: true }).map((m) => m.to));
  }, [chess, selected]);

  const handleSquare = (sq: Square) => {
    if (!isMyTurn) return;
    if (selected && legalTargets.has(sq)) {
      void onMove(selected, sq);
      setSelected(null);
      return;
    }
    const piece = chess.get(sq);
    if (piece && piece.color === (isWhite ? "w" : "b")) {
      setSelected(sq === selected ? null : sq);
    } else {
      setSelected(null);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto space-y-3">
      <div className="flex items-center justify-between text-xs px-1">
        <span className="text-white/60">Playing <strong className="text-white">{isWhite ? "White" : "Black"}</strong></span>
        <span className={inCheck ? "text-rose-400 font-semibold" : isMyTurn ? "text-sky-400 font-semibold" : "text-white/45"}>
          {statusText || (isMyTurn ? "Your move" : "Waiting…")}
        </span>
      </div>
      <div className="grid grid-cols-8 aspect-square w-full rounded-xl overflow-hidden border border-white/15 shadow-2xl">
        {ranks.map((r) =>
          files.map((f) => {
            const sq = `${"abcdefgh"[f]}${8 - r}` as Square;
            const piece = board[r][f];
            const dark = (r + f) % 2 === 1;
            const isSel = selected === sq;
            const isTarget = legalTargets.has(sq);
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            return (
              <button
                key={sq}
                type="button"
                onClick={() => handleSquare(sq)}
                className={`relative flex items-center justify-center text-2xl sm:text-3xl leading-none select-none transition-colors ${
                  isSel
                    ? "bg-sky-500/55"
                    : isLast
                      ? "bg-amber-400/25"
                      : dark
                        ? "bg-[#1a1f2e]"
                        : "bg-[#2d3548]"
                }`}
              >
                {piece && (
                  <span className={piece.color === "w" ? "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]" : "text-neutral-950 drop-shadow-[0_1px_1px_rgba(255,255,255,0.28)]"}>
                    {PIECE_UNICODE[`${piece.color}${piece.type}`]}
                  </span>
                )}
                {isTarget && (
                  <span className={`absolute rounded-full ${piece ? "inset-1 border-2 border-sky-300/80" : "w-2.5 h-2.5 bg-sky-300/75"}`} />
                )}
              </button>
            );
          })
        )}
      </div>
      {history.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto text-[11px] text-white/50 px-1 py-1">
          {history.slice(-8).map((san, i) => (
            <span key={i} className="shrink-0 px-2 py-0.5 rounded bg-white/[0.05] tabular-nums">{san}</span>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Checkers Subcomponent ─────────────────────────────────────────────────────
function CheckersBoardView({
  board,
  myColor,
  isMyTurn,
  onMove,
}: {
  board: Array<Array<string | null>>;
  myColor: string;
  isMyTurn: boolean;
  onMove: (fr: number, fc: number, tr: number, tc: number) => Promise<{ ok: boolean }>;
}) {
  const [sel, setSel] = useState<[number, number] | null>(null);
  const handleClick = (r: number, c: number) => {
    if (!isMyTurn) return;
    const piece = board[r]?.[c];
    if (piece && piece.toLowerCase() === myColor) {
      setSel([r, c]);
      return;
    }
    if (sel && !piece) {
      void onMove(sel[0], sel[1], r, c);
      setSel(null);
    }
  };
  return (
    <div className="w-full max-w-md mx-auto space-y-3">
      <div className="flex items-center justify-between text-xs text-white/60 px-1">
        <span>You are <strong className={myColor === "r" ? "text-rose-400" : "text-white"}>{myColor === "r" ? "Red" : "Obsidian"}</strong></span>
        <span className={isMyTurn ? "text-rose-400 font-semibold" : "text-white/45"}>{isMyTurn ? "Select a piece to move" : "Opponent's turn"}</span>
      </div>
      <div className="grid grid-cols-8 aspect-square w-full rounded-xl overflow-hidden border border-white/15">
        {board.map((row, r) =>
          row.map((cell, c) => {
            const dark = (r + c) % 2 === 1;
            const selected = sel?.[0] === r && sel?.[1] === c;
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => handleClick(r, c)}
                className={`flex items-center justify-center ${
                  selected ? "bg-rose-500/40" : dark ? "bg-[#191922]" : "bg-[#2a2a36]"
                }`}
              >
                {cell && (
                  <span
                    className={`w-[72%] h-[72%] rounded-full border-2 flex items-center justify-center text-[10px] font-bold ${
                      cell.toLowerCase() === "r"
                        ? "bg-rose-500 border-rose-200 text-white"
                        : "bg-neutral-800 border-white/60 text-white"
                    }`}
                  >
                    {cell === cell.toUpperCase() ? "♛" : ""}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

// ── Word Battle Subcomponent ──────────────────────────────────────────────────
function WordBattleView({
  round,
  totalRounds,
  scrambled,
  lastWord,
  scores,
  viewerId,
  opponentId,
  profilesById,
  isSpectator,
  onGuess,
}: {
  round: number;
  totalRounds: number;
  scrambled: string;
  lastWord: string | null;
  scores: Record<string, number>;
  viewerId: string;
  opponentId: string;
  profilesById: Record<string, UserProfile>;
  isSpectator: boolean;
  onGuess: (w: string) => Promise<{ ok: boolean }>;
}) {
  const [text, setText] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const res = await onGuess(text);
    if (res.ok) setText("");
  };
  return (
    <div className="w-full max-w-md mx-auto space-y-5 text-center">
      <div className="flex items-center justify-between text-xs text-white/60 px-2">
        <span>Round {Math.min(round + 1, totalRounds)}/{totalRounds}</span>
        <span className="tabular-nums">
          You {scores[viewerId] || 0} — {scores[opponentId] || 0} {nameOf(profilesById, opponentId)}
        </span>
      </div>
      <div className="py-8 px-4 rounded-2xl bg-amber-500/10 border border-amber-400/25">
        <p className="text-[11px] uppercase tracking-widest text-amber-300/80 mb-2">Unscramble First</p>
        <p className="font-syne text-3xl sm:text-4xl font-bold tracking-[0.22em] text-white">{scrambled || "—"}</p>
        {lastWord && <p className="text-xs text-white/50 mt-3">Previous word: {lastWord}</p>}
      </div>
      {!isSpectator && (
        <form onSubmit={submit} className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type the exact word…"
            className="flex-1 h-11 px-4 rounded-xl bg-white/[0.06] border border-white/15 text-sm text-white uppercase tracking-wider focus:outline-none focus:border-amber-400"
          />
          <button type="submit" className="h-11 px-5 rounded-xl bg-amber-400 text-black font-semibold text-sm flex items-center gap-1.5">
            <Send className="w-4 h-4" /> Submit
          </button>
        </form>
      )}
    </div>
  );
}

// ── Reaction Race Subcomponent ────────────────────────────────────────────────
function ReactionRaceView({
  goAtMs,
  scores,
  lastSummary,
  round,
  targetWins,
  viewerId,
  opponentId,
  profilesById,
  isSpectator,
  onTap,
}: {
  goAtMs: number;
  scores: Record<string, number>;
  lastSummary: string;
  round: number;
  targetWins: number;
  viewerId: string;
  opponentId: string;
  profilesById: Record<string, UserProfile>;
  isSpectator: boolean;
  onTap: () => Promise<{ ok: boolean }>;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60);
    return () => clearInterval(id);
  }, []);
  const ready = now >= goAtMs;
  return (
    <div className="w-full max-w-md mx-auto space-y-5 text-center">
      <div className="flex items-center justify-between text-xs text-white/60 px-2">
        <span>Round {round} · First to {targetWins}</span>
        <span className="tabular-nums">
          You {scores[viewerId] || 0} — {scores[opponentId] || 0} {nameOf(profilesById, opponentId)}
        </span>
      </div>
      <button
        type="button"
        disabled={isSpectator}
        onClick={() => void onTap()}
        className={`w-full h-56 rounded-3xl border flex flex-col items-center justify-center gap-3 transition-all active:scale-[0.98] ${
          ready
            ? "bg-emerald-500 border-emerald-200 text-black shadow-[0_0_45px_rgba(16,185,129,0.5)]"
            : "bg-rose-950/50 border-rose-500/40 text-rose-200"
        }`}
      >
        <Zap className="w-10 h-10" />
        <span className="font-syne text-3xl font-bold">{ready ? "TAP NOW!" : "WAIT FOR GREEN…"}</span>
        <span className={`text-xs ${ready ? "text-black/75" : "text-white/55"}`}>
          {ready ? "Lowest ms wins the point" : "Tapping early causes a false start"}
        </span>
      </button>
      <p className="text-xs text-white/60">{lastSummary}</p>
    </div>
  );
}

// ── Number Duel Subcomponent ──────────────────────────────────────────────────
function NumberDuelView({
  phase,
  isMyTurn,
  viewerId,
  opponentId,
  secrets,
  guesses,
  isSpectator,
  onAction,
}: {
  phase: string;
  isMyTurn: boolean;
  viewerId: string;
  opponentId: string;
  secrets: Record<string, string>;
  guesses: Record<string, Array<{ guess: string; exact: number; misplaced: number }>>;
  isSpectator: boolean;
  onAction: (action: GameActionPayload) => Promise<{ ok: boolean }>;
}) {
  const [input, setInput] = useState("");
  const mySecretSet = Boolean(secrets[viewerId] && secrets[viewerId] !== "•••");
  const myGuesses = guesses[viewerId] || [];
  const oppGuesses = guesses[opponentId] || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onAction({
      type: phase === "setup" ? "set_secret" : "guess",
      code: input.trim(),
    });
    if (res.ok) setInput("");
  };

  if (phase === "setup") {
    return (
      <div className="w-full max-w-sm mx-auto space-y-4 text-center">
        <Lock className="w-8 h-8 text-blue-400 mx-auto" />
        <h3 className="font-syne text-lg font-bold text-white">Lock Your Secret 3-Digit Code</h3>
        <p className="text-xs text-white/55">Use 3 unique digits (example: 482). Your opponent won't see it.</p>
        {mySecretSet ? (
          <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-400/25 text-sm text-blue-200 flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Locked ({secrets[viewerId]}) · Waiting for rival…
          </div>
        ) : (
          !isSpectator && (
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                type="text"
                maxLength={3}
                value={input}
                onChange={(e) => setInput(e.target.value.replace(/\D/g, ""))}
                placeholder="482"
                className="flex-1 h-11 px-4 rounded-xl bg-white/[0.06] border border-white/15 text-center font-mono text-lg tracking-[0.4em] text-white focus:outline-none focus:border-blue-400"
              />
              <button type="submit" className="h-11 px-5 rounded-xl bg-blue-500 text-white font-semibold text-sm">
                Lock
              </button>
            </form>
          )
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto space-y-4">
      <div className="flex items-center justify-between text-xs text-white/60">
        <span>Your code: <strong className="font-mono text-white">{secrets[viewerId] || "•••"}</strong></span>
        <span className={isMyTurn ? "text-blue-400 font-semibold" : "text-white/45"}>
          {isMyTurn ? "Guess opponent's code" : "Opponent guessing…"}
        </span>
      </div>
      {!isSpectator && (
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            maxLength={3}
            disabled={!isMyTurn}
            value={input}
            onChange={(e) => setInput(e.target.value.replace(/\D/g, ""))}
            placeholder="3 unique digits"
            className="flex-1 h-11 px-4 rounded-xl bg-white/[0.06] border border-white/15 text-center font-mono text-lg tracking-[0.35em] text-white disabled:opacity-40 focus:outline-none focus:border-blue-400"
          />
          <button type="submit" disabled={!isMyTurn} className="h-11 px-5 rounded-xl bg-blue-500 text-white font-semibold text-sm disabled:opacity-40">
            Crack
          </button>
        </form>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
          <p className="text-[11px] font-semibold text-white/60">Your Guesses</p>
          {myGuesses.length === 0 ? <p className="text-[11px] text-white/35">None yet</p> : myGuesses.map((g, i) => (
            <div key={i} className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-white">{g.guess}</span>
              <span className="text-white/60">{g.exact}E · {g.misplaced}M</span>
            </div>
          ))}
        </div>
        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
          <p className="text-[11px] font-semibold text-white/60">Rival Attempts</p>
          {oppGuesses.length === 0 ? <p className="text-[11px] text-white/35">None yet</p> : oppGuesses.map((g, i) => (
            <div key={i} className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className="text-white/75">{g.guess}</span>
              <span className="text-white/50">{g.exact}E · {g.misplaced}M</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
