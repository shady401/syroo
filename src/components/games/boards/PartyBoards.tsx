import { useEffect, useRef, useState } from "react";
import { Dices, Eraser, Send, Sparkles, Check, AlertCircle } from "lucide-react";
import type { UserProfile } from "@/components/chat/types";
import type { GameActionPayload, GameRoomRow, GameSignalPayload } from "@/lib/games/types";

interface PartyBoardProps {
  room: GameRoomRow;
  viewerId: string;
  profilesById: Record<string, UserProfile>;
  state: Record<string, unknown>;
  onAction: (action: GameActionPayload) => Promise<{ ok: boolean; error?: string }>;
  isSpectator: boolean;
  broadcastDrawStroke?: (stroke: NonNullable<GameSignalPayload["stroke"]>) => void;
  lastRemoteStroke?: { roomId: string; stroke: NonNullable<GameSignalPayload["stroke"]>; seq: number } | null;
}

function pName(profiles: Record<string, UserProfile>, id?: string) {
  if (!id) return "Player";
  return profiles[id]?.full_name || profiles[id]?.username || "Player";
}

export const PartyBoards = ({
  room,
  viewerId,
  profilesById,
  state,
  onAction,
  isSpectator,
  broadcastDrawStroke,
  lastRemoteStroke,
}: PartyBoardProps) => {
  const isHost = room.host_id === viewerId;

  // ── 1. LUDO ─────────────────────────────────────────────────────────────────
  if (room.game_id === "ludo") {
    const tokens = (state.tokens as Record<string, number[]>) || {};
    const myTurn = state.turn === viewerId && !isSpectator;
    const rolled = Boolean(state.rolled);
    const dice = state.dice as number | null;
    const colors = ["bg-rose-500", "bg-sky-500", "bg-emerald-500", "bg-amber-400"];
    return (
      <div className="w-full max-w-lg mx-auto space-y-4">
        <div className="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
          <div>
            <p className="text-xs text-white/50">Turn: <strong className="text-white">{pName(profilesById, String(state.turn))}</strong></p>
            <p className="text-xs text-amber-300 mt-0.5">{String(state.lastLog || "")}</p>
          </div>
          <button
            type="button"
            disabled={!myTurn || rolled}
            onClick={() => void onAction({ type: "roll" })}
            className="h-11 px-4 rounded-xl bg-amber-400 text-black font-bold text-sm flex items-center gap-2 disabled:opacity-40 active:scale-95 transition-transform"
          >
            <Dices className="w-5 h-5" />
            <span>{dice ? `Rolled ${dice}` : "Roll"}</span>
          </button>
        </div>
        <div className="space-y-2.5">
          {room.player_ids.slice(0, 4).map((pid, pIdx) => {
            const list = tokens[pid] || [-1, -1, -1, -1];
            const isSelf = pid === viewerId;
            return (
              <div key={pid} className={`p-3 rounded-xl border ${state.turn === pid ? "bg-white/[0.06] border-amber-400/50" : "bg-[#0c0c10] border-white/10"}`}>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="flex items-center gap-2 font-semibold text-white">
                    <span className={`w-2.5 h-2.5 rounded-full ${colors[pIdx % 4]}`} />
                    {pName(profilesById, pid)}{isSelf ? " (You)" : ""}
                  </span>
                  <span className="text-white/50 tabular-nums">{list.filter((p) => p === 57).length}/4 home</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {list.map((pos, tIdx) => {
                    const canMove = isSelf && myTurn && rolled && dice !== null && (pos === -1 ? dice === 6 : pos + dice <= 57);
                    return (
                      <button
                        key={tIdx}
                        type="button"
                        disabled={!canMove}
                        onClick={() => void onAction({ type: "move_token", tokenIndex: tIdx })}
                        className={`p-2 rounded-lg border text-center transition-all ${
                          canMove ? "border-amber-400 bg-amber-500/20 text-white animate-pulse" : "border-white/10 bg-black/40 text-white/65"
                        }`}
                      >
                        <div className="text-[10px] text-white/45">Token {tIdx + 1}</div>
                        <div className="text-xs font-bold tabular-nums mt-0.5">
                          {pos === -1 ? "Base" : pos === 57 ? "Home" : `${pos}/57`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ── 2. LIVE QUIZ ────────────────────────────────────────────────────────────
  if (room.game_id === "live_quiz") {
    const questions = (state.questions as Array<{ q: string; opts: string[]; ans: number }>) || [];
    const round = Number(state.round || 0);
    const cur = questions[round];
    const answers = (state.answers as Record<string, number>) || {};
    const myAns = answers[viewerId];
    const reveal = Boolean(state.reveal);
    if (!cur) return <p className="text-sm text-white/60 text-center">Quiz complete!</p>;
    return (
      <div className="w-full max-w-lg mx-auto space-y-4">
        <div className="flex items-center justify-between text-xs text-white/55">
          <span>Question {round + 1} of {questions.length}</span>
          <span className="tabular-nums">{Object.keys(answers).length}/{room.player_ids.length} answered</span>
        </div>
        <div className="p-5 rounded-2xl bg-sky-500/10 border border-sky-400/25">
          <p className="font-syne text-lg font-bold text-white leading-snug">{cur.q}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {cur.opts.map((opt, idx) => {
            const picked = myAns === idx;
            const correct = reveal && idx === cur.ans;
            const wrong = reveal && picked && idx !== cur.ans;
            return (
              <button
                key={idx}
                type="button"
                disabled={isSpectator || myAns !== undefined || reveal}
                onClick={() => void onAction({ type: "answer", optionIndex: idx })}
                className={`p-3.5 rounded-xl border text-left text-sm font-medium transition-all ${
                  correct
                    ? "bg-emerald-500/25 border-emerald-400 text-emerald-200"
                    : wrong
                      ? "bg-rose-500/25 border-rose-400 text-rose-200"
                      : picked
                        ? "bg-sky-500/25 border-sky-400 text-white"
                        : "bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-white/85"
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
        {!isSpectator && (isHost || reveal) && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void onAction({ type: "next" })}
              className="h-9 px-4 rounded-xl bg-white text-black text-xs font-semibold"
            >
              {reveal ? (round + 1 >= questions.length ? "Finish Quiz" : "Next Question") : "Reveal Answer"}
            </button>
          </div>
        )}
      </div>
    );
  }

  // ── 3. WHO IS THE IMPOSTOR ──────────────────────────────────────────────────
  if (room.game_id === "impostor") {
    return (
      <ImpostorView
        state={state}
        playerIds={room.player_ids}
        viewerId={viewerId}
        profilesById={profilesById}
        isSpectator={isSpectator}
        onAction={onAction}
      />
    );
  }

  // ── 4. DRAW & GUESS ─────────────────────────────────────────────────────────
  if (room.game_id === "draw_guess") {
    return (
      <DrawGuessView
        roomId={room.id}
        state={state}
        viewerId={viewerId}
        profilesById={profilesById}
        isSpectator={isSpectator}
        isHost={isHost}
        onAction={onAction}
        broadcastDrawStroke={broadcastDrawStroke}
        lastRemoteStroke={lastRemoteStroke}
      />
    );
  }

  // ── 5. BINGO PARTY ──────────────────────────────────────────────────────────
  if (room.game_id === "bingo") {
    const cards = (state.cards as Record<string, number[]>) || {};
    const called = (state.called as number[]) || [];
    const calledSet = new Set(called);
    const myCard = cards[viewerId] || [];
    return (
      <div className="w-full max-w-md mx-auto space-y-4">
        <div className="flex items-center justify-between p-3 rounded-xl bg-orange-500/10 border border-orange-400/25">
          <div>
            <p className="text-[11px] text-orange-300/80">Latest Call</p>
            <p className="font-syne text-2xl font-bold text-white tabular-nums">{state.currentCall ? String(state.currentCall) : "—"}</p>
          </div>
          <div className="flex gap-2">
            {!isSpectator && (
              <>
                <button
                  type="button"
                  onClick={() => void onAction({ type: "call_number" })}
                  className="h-9 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-semibold text-white"
                >
                  Call Number
                </button>
                <button
                  type="button"
                  onClick={() => void onAction({ type: "claim_bingo" })}
                  className="h-9 px-3.5 rounded-xl bg-orange-400 text-black text-xs font-bold"
                >
                  BINGO!
                </button>
              </>
            )}
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {["B", "I", "N", "G", "O"].map((l) => (
            <div key={l} className="text-center text-xs font-bold text-orange-300 py-1">{l}</div>
          ))}
          {myCard.map((n, i) => {
            const marked = n === 0 || calledSet.has(n);
            return (
              <div
                key={i}
                className={`aspect-square rounded-lg border flex items-center justify-center text-xs sm:text-sm font-bold tabular-nums ${
                  marked ? "bg-orange-500/30 border-orange-400 text-white" : "bg-[#0d0d11] border-white/10 text-white/60"
                }`}
              >
                {n === 0 ? "★" : n}
              </div>
            );
          })}
        </div>
        <p className="text-[11px] text-white/45 truncate">
          Called ({called.length}): {called.slice(-10).join(", ") || "None yet"}
        </p>
      </div>
    );
  }

  // ── 6. WORD CHAIN ───────────────────────────────────────────────────────────
  if (room.game_id === "word_chain") {
    return (
      <TextActionView
        badge={`Must start with '${String(state.requiredLetter || "A")}'`}
        accent="text-green-400"
        turnLabel={state.turn === viewerId ? "Your turn!" : `${pName(profilesById, String(state.turn))}'s turn`}
        disabled={isSpectator || state.turn !== viewerId}
        placeholder={`Word starting with ${String(state.requiredLetter || "A")}…`}
        onSubmit={(text) => onAction({ type: "submit_word", word: text })}
      >
        <div className="flex flex-wrap gap-1.5">
          {((state.chain as string[]) || []).map((w, i) => (
            <span key={i} className="px-2.5 py-1 rounded-lg bg-green-500/15 border border-green-400/25 text-xs font-semibold text-green-200">
              {w}
            </span>
          ))}
        </div>
      </TextActionView>
    );
  }

  // ── 7. DUMB CHARADES ────────────────────────────────────────────────────────
  if (room.game_id === "charades") {
    const isActor = state.actorId === viewerId;
    const prompt = (state.prompt as { title: string; hint: string }) || { title: "", hint: "" };
    const clues = (state.clues as string[]) || [];
    const guesses = (state.guesses as Array<{ userId: string; text: string; correct: boolean }>) || [];
    return (
      <div className="w-full max-w-lg mx-auto space-y-4">
        <div className="p-4 rounded-2xl bg-pink-500/10 border border-pink-400/25 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-pink-300/80">{isActor ? "You are acting — send emoji hints only!" : `${pName(profilesById, String(state.actorId))} is acting`}</p>
            <p className="font-syne text-xl font-bold text-white mt-0.5">{prompt.title}</p>
            <p className="text-xs text-white/55 mt-0.5">Category: {prompt.hint}</p>
          </div>
          {isHost && (
            <button type="button" onClick={() => void onAction({ type: "next_round" })} className="h-8 px-3 rounded-lg bg-white text-black text-xs font-semibold shrink-0">
              Next
            </button>
          )}
        </div>
        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2 min-h-[80px]">
          <p className="text-[11px] text-white/45">Clues</p>
          <div className="flex flex-wrap gap-2 text-xl">
            {clues.length === 0 ? <span className="text-xs text-white/35">Waiting for clues…</span> : clues.map((c, i) => <span key={i}>{c}</span>)}
          </div>
        </div>
        {!isSpectator && (
          <SimpleInputRow
            placeholder={isActor ? "Send emoji clue (no title words)…" : "Guess the movie title…"}
            buttonLabel={isActor ? "Send Clue" : "Guess"}
            onSubmit={(val) => onAction(isActor ? { type: "send_clue", clue: val } : { type: "guess", text: val })}
          />
        )}
        <div className="space-y-1 max-h-28 overflow-y-auto">
          {guesses.map((g, i) => (
            <p key={i} className={`text-xs ${g.correct ? "text-emerald-400 font-semibold" : "text-white/60"}`}>
              <strong>{pName(profilesById, g.userId)}:</strong> {g.text}
            </p>
          ))}
        </div>
      </div>
    );
  }

  // ── 8. EMOJI DECODE ─────────────────────────────────────────────────────────
  if (room.game_id === "emoji_decode") {
    const riddles = (state.riddles as Array<{ emojis: string; answer: string; hint: string }>) || [];
    const cur = riddles[Number(state.round || 0)];
    if (!cur) return null;
    return (
      <div className="w-full max-w-md mx-auto space-y-4 text-center">
        <div className="p-7 rounded-2xl bg-yellow-400/10 border border-yellow-400/25">
          <p className="text-xs text-yellow-300/80 mb-2">Hint: {cur.hint} · Round {Number(state.round || 0) + 1}/{riddles.length}</p>
          <p className="text-5xl">{cur.emojis}</p>
          {Boolean(state.solved) && (
            <p className="text-sm font-semibold text-emerald-300 mt-3">
              Solved by {pName(profilesById, String(state.lastWinner))}: {cur.answer}
            </p>
          )}
        </div>
        {!isSpectator && !state.solved && (
          <SimpleInputRow placeholder="Decode the phrase…" buttonLabel="Decode" onSubmit={(val) => onAction({ type: "guess", text: val })} />
        )}
        {(state.solved || isHost) && !isSpectator && (
          <button type="button" onClick={() => void onAction({ type: "next" })} className="h-9 px-4 rounded-xl bg-white text-black text-xs font-semibold">
            Next Riddle
          </button>
        )}
      </div>
    );
  }

  // ── 9. FASTEST FINGER ───────────────────────────────────────────────────────
  if (room.game_id === "fastest_finger") {
    return (
      <FastestFingerView
        state={state}
        profilesById={profilesById}
        isSpectator={isSpectator}
        isHost={isHost}
        onAction={onAction}
      />
    );
  }

  // ── 10. MYSTERY ROLES ───────────────────────────────────────────────────────
  if (room.game_id === "mystery_roles") {
    const roles = (state.roles as Record<string, string>) || {};
    const myRole = roles[viewerId] || "Villager";
    const alive = (state.alive as string[]) || [];
    const phase = String(state.phase || "night");
    const det = state.detectiveResult as { target: string; isSaboteur: boolean } | null;
    const logs = (state.log as string[]) || [];
    return (
      <div className="w-full max-w-lg mx-auto space-y-4">
        <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-400/25 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-indigo-300">Day {Number(state.day || 1)} · {phase === "night" ? "Night Phase" : "Day Vote"}</p>
            <p className="font-syne text-lg font-bold text-white">Your Role: {myRole}</p>
          </div>
          <span className="text-xs text-white/55 tabular-nums">{alive.length} alive</span>
        </div>
        {det && (
          <p className="text-xs px-3 py-2 rounded-lg bg-sky-500/15 text-sky-200 border border-sky-400/25">
            Detective Intel: {pName(profilesById, det.target)} {det.isSaboteur ? "IS the Saboteur!" : "is innocent."}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          {alive.map((pid) => (
            <button
              key={pid}
              type="button"
              disabled={isSpectator || !alive.includes(viewerId) || (phase === "night" && myRole === "Villager")}
              onClick={() => void onAction({ type: phase === "night" ? "night_action" : "vote", targetId: pid })}
              className="p-3 rounded-xl bg-white/[0.04] hover:bg-indigo-500/20 border border-white/10 text-left text-sm text-white disabled:opacity-45"
            >
              {pName(profilesById, pid)}{pid === viewerId ? " (You)" : ""}
            </button>
          ))}
        </div>
        <div className="space-y-1 text-xs text-white/50">
          {logs.slice(-4).map((l, i) => <p key={i}>• {l}</p>)}
        </div>
      </div>
    );
  }

  // ── 11. TWO TRUTHS & A LIE ──────────────────────────────────────────────────
  if (room.game_id === "two_truths") {
    return (
      <TwoTruthsView
        state={state}
        viewerId={viewerId}
        profilesById={profilesById}
        isSpectator={isSpectator}
        isHost={isHost}
        onAction={onAction}
      />
    );
  }

  // ── 12. WHO KNOWS ME BEST ───────────────────────────────────────────────────
  if (room.game_id === "who_knows_me") {
    const prompts = (state.prompts as Array<{ q: string; opts: string[] }>) || [];
    const cur = prompts[Number(state.round || 0)];
    const isSpot = state.spotlightId === viewerId;
    const phase = String(state.phase || "secret_pick");
    if (!cur) return null;
    return (
      <div className="w-full max-w-md mx-auto space-y-4">
        <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-400/25">
          <p className="text-[11px] text-purple-300">Spotlight: {pName(profilesById, String(state.spotlightId))}</p>
          <p className="font-syne text-lg font-bold text-white mt-0.5">{cur.q}</p>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {cur.opts.map((opt, idx) => {
            const disabled =
              isSpectator ||
              (phase === "secret_pick" && !isSpot) ||
              (phase === "guess" && isSpot) ||
              phase === "reveal";
            const isSecret = state.secretOption === idx;
            return (
              <button
                key={idx}
                type="button"
                disabled={disabled}
                onClick={() => void onAction({ type: isSpot ? "pick_secret" : "guess", optionIndex: idx })}
                className={`p-3 rounded-xl border text-left text-sm font-medium transition-colors ${
                  isSecret ? "bg-purple-500/25 border-purple-400 text-white" : "bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-white/85 disabled:opacity-50"
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
        {phase === "reveal" && !isSpectator && (
          <button type="button" onClick={() => void onAction({ type: "next_round" })} className="w-full h-10 rounded-xl bg-white text-black text-xs font-semibold">
            Next Spotlight
          </button>
        )}
      </div>
    );
  }

  // ── 13. THIS OR THAT ────────────────────────────────────────────────────────
  if (room.game_id === "this_or_that") {
    const prompts = (state.prompts as Array<{ a: string; b: string }>) || [];
    const cur = prompts[Number(state.round || 0)];
    const votes = (state.votes as Record<string, "a" | "b">) || {};
    const countA = Object.values(votes).filter((v) => v === "a").length;
    const countB = Object.values(votes).filter((v) => v === "b").length;
    if (!cur) return null;
    return (
      <div className="w-full max-w-md mx-auto space-y-4">
        <p className="text-center text-xs text-white/55">Round {Number(state.round || 0) + 1}/{prompts.length} · Vote with the majority for +100</p>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isSpectator || Boolean(state.reveal)}
            onClick={() => void onAction({ type: "vote", choice: "a" })}
            className={`p-6 rounded-2xl border text-center transition-all ${
              votes[viewerId] === "a" ? "bg-cyan-500/25 border-cyan-400 text-white" : "bg-white/[0.04] border-white/10 text-white/85"
            }`}
          >
            <div className="font-syne font-bold text-lg">{cur.a}</div>
            {Boolean(state.reveal) && <div className="text-xs text-cyan-300 mt-1 tabular-nums">{countA} votes</div>}
          </button>
          <button
            type="button"
            disabled={isSpectator || Boolean(state.reveal)}
            onClick={() => void onAction({ type: "vote", choice: "b" })}
            className={`p-6 rounded-2xl border text-center transition-all ${
              votes[viewerId] === "b" ? "bg-pink-500/25 border-pink-400 text-white" : "bg-white/[0.04] border-white/10 text-white/85"
            }`}
          >
            <div className="font-syne font-bold text-lg">{cur.b}</div>
            {Boolean(state.reveal) && <div className="text-xs text-pink-300 mt-1 tabular-nums">{countB} votes</div>}
          </button>
        </div>
        {Boolean(state.reveal) && !isSpectator && (
          <button type="button" onClick={() => void onAction({ type: "next" })} className="w-full h-10 rounded-xl bg-white text-black text-xs font-semibold">
            Next Dilemma
          </button>
        )}
      </div>
    );
  }

  // ── 14. COMPLETE THE STORY ──────────────────────────────────────────────────
  if (room.game_id === "complete_story") {
    const lines = (state.lines as Array<{ id: string; userId: string; text: string }>) || [];
    const phase = String(state.phase || "write");
    return (
      <div className="w-full max-w-lg mx-auto space-y-4">
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/25 space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-amber-300/80">Story So Far</p>
          <p className="text-sm text-white/90 italic">"{String(state.starter || "")}"</p>
          {lines.map((l) => (
            <div key={l.id} className="flex items-start justify-between gap-2 text-sm text-white/85 border-t border-white/10 pt-2">
              <p><strong className="text-amber-300">{pName(profilesById, l.userId)}:</strong> {l.text}</p>
              {phase === "vote" && !isSpectator && (
                <button
                  type="button"
                  onClick={() => void onAction({ type: "vote_line", lineId: l.id })}
                  className="shrink-0 h-7 px-2.5 rounded-lg bg-amber-400 text-black text-[11px] font-bold"
                >
                  Vote Best
                </button>
              )}
            </div>
          ))}
        </div>
        {phase === "write" && !isSpectator && (
          <SimpleInputRow
            disabled={state.turn !== viewerId}
            placeholder={state.turn === viewerId ? "Add your twist…" : `Waiting for ${pName(profilesById, String(state.turn))}…`}
            buttonLabel="Add Line"
            onSubmit={(val) => onAction({ type: "add_line", text: val })}
          />
        )}
      </div>
    );
  }

  return <p className="text-sm text-white/60 text-center">Loading party game…</p>;
};

// ── Helper Subcomponents ──────────────────────────────────────────────────────
function SimpleInputRow({
  placeholder,
  buttonLabel,
  disabled = false,
  onSubmit,
}: {
  placeholder: string;
  buttonLabel: string;
  disabled?: boolean;
  onSubmit: (val: string) => Promise<{ ok: boolean }>;
}) {
  const [val, setVal] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!val.trim() || disabled) return;
    const res = await onSubmit(val.trim());
    if (res.ok) setVal("");
  };
  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        type="text"
        value={val}
        disabled={disabled}
        onChange={(e) => setVal(e.target.value)}
        placeholder={placeholder}
        className="flex-1 h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/15 text-sm text-white disabled:opacity-40 focus:outline-none focus:border-white/40"
      />
      <button type="submit" disabled={disabled} className="h-10 px-4 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40">
        <Send className="w-3.5 h-3.5" /> {buttonLabel}
      </button>
    </form>
  );
}

function TextActionView({
  badge,
  accent,
  turnLabel,
  disabled,
  placeholder,
  onSubmit,
  children,
}: {
  badge: string;
  accent: string;
  turnLabel: string;
  disabled: boolean;
  placeholder: string;
  onSubmit: (val: string) => Promise<{ ok: boolean }>;
  children: React.ReactNode;
}) {
  return (
    <div className="w-full max-w-lg mx-auto space-y-4">
      <div className="flex items-center justify-between text-xs px-1">
        <span className={`font-semibold ${accent}`}>{badge}</span>
        <span className="text-white/55">{turnLabel}</span>
      </div>
      <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 min-h-[90px]">{children}</div>
      <SimpleInputRow disabled={disabled} placeholder={placeholder} buttonLabel="Send" onSubmit={onSubmit} />
    </div>
  );
}

function ImpostorView({
  state,
  playerIds,
  viewerId,
  profilesById,
  isSpectator,
  onAction,
}: {
  state: Record<string, unknown>;
  playerIds: string[];
  viewerId: string;
  profilesById: Record<string, UserProfile>;
  isSpectator: boolean;
  onAction: (action: GameActionPayload) => Promise<{ ok: boolean }>;
}) {
  const isImp = state.impostorId === viewerId;
  const phase = String(state.phase || "clues");
  const clues = (state.clues as Record<string, string>) || {};
  const votes = (state.votes as Record<string, string>) || {};
  return (
    <div className="w-full max-w-lg mx-auto space-y-4">
      <div className={`p-4 rounded-2xl border ${isImp ? "bg-rose-500/15 border-rose-400/40" : "bg-emerald-500/10 border-emerald-400/30"}`}>
        <p className="text-[11px] uppercase tracking-wider text-white/60">Category: {String(state.category || "")}</p>
        <p className="font-syne text-xl font-bold text-white mt-0.5 flex items-center gap-2">
          {isImp ? <><AlertCircle className="w-5 h-5 text-rose-400" /> You are the Impostor — blend in!</> : <><Check className="w-5 h-5 text-emerald-400" /> Secret Word: {String(state.secretWord || "")}</>}
        </p>
      </div>
      {phase === "clues" && !clues[viewerId] && !isSpectator && (
        <SimpleInputRow placeholder="Enter a one-word clue…" buttonLabel="Lock Clue" onSubmit={(val) => onAction({ type: "submit_clue", clue: val })} />
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {playerIds.map((pid) => (
          <div key={pid} className="p-3 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{pName(profilesById, pid)}</p>
              <p className="text-xs text-white/55 truncate">{clues[pid] || "Thinking…"}</p>
            </div>
            {phase === "vote" && !isSpectator && !votes[viewerId] && (
              <button type="button" onClick={() => void onAction({ type: "vote", targetId: pid })} className="h-7 px-2.5 rounded-lg bg-rose-500 text-white text-[11px] font-semibold">
                Vote
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function DrawGuessView({
  roomId,
  state,
  viewerId,
  profilesById,
  isSpectator,
  isHost,
  onAction,
  broadcastDrawStroke,
  lastRemoteStroke,
}: {
  roomId: string;
  state: Record<string, unknown>;
  viewerId: string;
  profilesById: Record<string, UserProfile>;
  isSpectator: boolean;
  isHost: boolean;
  onAction: (action: GameActionPayload) => Promise<{ ok: boolean }>;
  broadcastDrawStroke?: (stroke: NonNullable<GameSignalPayload["stroke"]>) => void;
  lastRemoteStroke?: { roomId: string; stroke: NonNullable<GameSignalPayload["stroke"]>; seq: number } | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const pointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const [color, setColor] = useState("#a78bfa");
  const isDrawer = state.drawerId === viewerId && !isSpectator;
  const guesses = (state.guesses as Array<{ userId: string; text: string; correct: boolean }>) || [];

  const drawStrokeOnCanvas = (stroke: { points: Array<{ x: number; y: number }>; color: string; size: number; clear?: boolean }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (stroke.clear) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    if (stroke.points.length < 2) return;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x * canvas.width, stroke.points[0].y * canvas.height);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x * canvas.width, stroke.points[i].y * canvas.height);
    }
    ctx.stroke();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const strokes = (state.strokes as Array<{ points: Array<{ x: number; y: number }>; color: string; size: number }>) || [];
    strokes.forEach((s) => drawStrokeOnCanvas(s));
  }, [state.strokes, state.round]);

  useEffect(() => {
    if (lastRemoteStroke && lastRemoteStroke.roomId === roomId) {
      drawStrokeOnCanvas(lastRemoteStroke.stroke);
    }
  }, [lastRemoteStroke, roomId]);

  const getNormPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer) return;
    drawingRef.current = true;
    pointsRef.current = [getNormPos(e)];
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || !drawingRef.current) return;
    const pt = getNormPos(e);
    const prev = pointsRef.current[pointsRef.current.length - 1];
    pointsRef.current.push(pt);
    drawStrokeOnCanvas({ points: [prev, pt], color, size: 4 });
  };

  const handleUp = () => {
    if (!isDrawer || !drawingRef.current) return;
    drawingRef.current = false;
    if (pointsRef.current.length >= 2) {
      const stroke = { points: pointsRef.current, color, size: 4 };
      broadcastDrawStroke?.(stroke);
      void onAction({ type: "stroke", stroke });
    }
    pointsRef.current = [];
  };

  return (
    <div className="w-full max-w-lg mx-auto space-y-3">
      <div className="flex items-center justify-between text-xs px-1">
        <span className="text-violet-300 font-semibold">
          {isDrawer ? `Draw: ${String(state.secretWord || "")}` : `${pName(profilesById, String(state.drawerId))} is drawing (${String(state.secretWord || "")})`}
        </span>
        {isHost && (
          <button type="button" onClick={() => void onAction({ type: "next_round" })} className="h-7 px-2.5 rounded-lg bg-white text-black text-[11px] font-semibold">
            Next Round
          </button>
        )}
      </div>
      <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-[#09090c]">
        <canvas
          ref={canvasRef}
          width={560}
          height={320}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerLeave={handleUp}
          className="w-full h-[220px] sm:h-[260px] touch-none cursor-crosshair block"
        />
        {isDrawer && (
          <div className="flex items-center justify-between px-3 py-2 border-t border-white/10 bg-black/70">
            <div className="flex items-center gap-1.5">
              {["#a78bfa", "#38bdf8", "#34d399", "#f472b6", "#facc15", "#ffffff"].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-5 h-5 rounded-full border ${color === c ? "border-white scale-110" : "border-white/25"}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                broadcastDrawStroke?.({ points: [], color, size: 4, clear: true });
                void onAction({ type: "stroke", clear: true });
              }}
              className="h-7 px-2.5 rounded-lg bg-white/[0.08] text-xs text-white/80 flex items-center gap-1"
            >
              <Eraser className="w-3.5 h-3.5" /> Clear
            </button>
          </div>
        )}
      </div>
      {!isDrawer && !isSpectator && (
        <SimpleInputRow placeholder="Type your guess…" buttonLabel="Guess" onSubmit={(val) => onAction({ type: "guess", text: val })} />
      )}
      <div className="max-h-24 overflow-y-auto space-y-1 px-1">
        {guesses.map((g, i) => (
          <p key={i} className={`text-xs ${g.correct ? "text-emerald-400 font-semibold" : "text-white/60"}`}>
            <strong>{pName(profilesById, g.userId)}:</strong> {g.text}
          </p>
        ))}
      </div>
    </div>
  );
}

function FastestFingerView({
  state,
  profilesById,
  isSpectator,
  isHost,
  onAction,
}: {
  state: Record<string, unknown>;
  profilesById: Record<string, UserProfile>;
  isSpectator: boolean;
  isHost: boolean;
  onAction: (action: GameActionPayload) => Promise<{ ok: boolean }>;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60);
    return () => clearInterval(t);
  }, []);
  const goAtMs = Number(state.goAtMs || 0);
  const ready = now >= goAtMs;
  const presses = (state.presses as Array<{ userId: string; ms: number }>) || [];
  return (
    <div className="w-full max-w-md mx-auto space-y-4 text-center">
      <div className="flex items-center justify-between text-xs text-white/60">
        <span>Round {Number(state.round || 1)}/{Number(state.totalRounds || 5)}</span>
        {isHost && (
          <button type="button" onClick={() => void onAction({ type: "next_round" })} className="h-7 px-3 rounded-lg bg-white text-black font-semibold">
            Next Round
          </button>
        )}
      </div>
      <button
        type="button"
        disabled={isSpectator}
        onClick={() => void onAction({ type: "buzz" })}
        className={`w-full h-44 rounded-3xl border flex flex-col items-center justify-center gap-2 transition-all active:scale-95 ${
          ready ? "bg-teal-400 border-teal-100 text-black shadow-[0_0_40px_rgba(45,212,191,0.45)]" : "bg-white/[0.04] border-white/15 text-white/75"
        }`}
      >
        <Sparkles className="w-8 h-8" />
        <span className="font-syne text-3xl font-bold">{ready ? "BUZZ!" : "GET READY…"}</span>
      </button>
      <div className="space-y-1 text-xs text-white/65">
        {presses.map((p, idx) => (
          <p key={p.userId} className="tabular-nums">#{idx + 1} {pName(profilesById, p.userId)} · {p.ms}ms</p>
        ))}
      </div>
    </div>
  );
}

function TwoTruthsView({
  state,
  viewerId,
  profilesById,
  isSpectator,
  isHost,
  onAction,
}: {
  state: Record<string, unknown>;
  viewerId: string;
  profilesById: Record<string, UserProfile>;
  isSpectator: boolean;
  isHost: boolean;
  onAction: (action: GameActionPayload) => Promise<{ ok: boolean }>;
}) {
  const [claims, setClaims] = useState(["", "", ""]);
  const [lieIdx, setLieIdx] = useState(0);
  const isSpot = state.spotlightId === viewerId;
  const phase = String(state.phase || "submit");
  const statements = (state.statements as string[]) || [];
  const lieIndex = Number(state.lieIndex ?? -1);

  if (phase === "submit") {
    if (!isSpot) {
      return <p className="text-sm text-white/60 text-center py-8">Waiting for {pName(profilesById, String(state.spotlightId))} to enter 2 truths and 1 lie…</p>;
    }
    return (
      <div className="w-full max-w-md mx-auto space-y-3">
        <p className="text-xs text-rose-300 font-semibold">Write 3 statements & mark which one is the lie:</p>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              type="text"
              value={claims[i]}
              onChange={(e) => setClaims((prev) => prev.map((c, idx) => (idx === i ? e.target.value : c)))}
              placeholder={`Statement ${i + 1}`}
              className="flex-1 h-10 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-sm text-white"
            />
            <button
              type="button"
              onClick={() => setLieIdx(i)}
              className={`h-10 px-3 rounded-xl border text-xs font-semibold ${lieIdx === i ? "bg-rose-500 border-rose-300 text-white" : "bg-white/[0.05] border-white/10 text-white/60"}`}
            >
              {lieIdx === i ? "Lie" : "Truth"}
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => void onAction({ type: "submit_claims", statements: claims, lieIndex: lieIdx })}
          className="w-full h-10 rounded-xl bg-white text-black text-xs font-semibold"
        >
          Publish Statements
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto space-y-3">
      <p className="text-xs text-white/55">Which claim by <strong className="text-white">{pName(profilesById, String(state.spotlightId))}</strong> is the lie?</p>
      {statements.map((st, idx) => (
        <button
          key={idx}
          type="button"
          disabled={isSpectator || isSpot || phase === "reveal"}
          onClick={() => void onAction({ type: "vote", index: idx })}
          className={`w-full p-3.5 rounded-xl border text-left text-sm ${
            phase === "reveal" && idx === lieIndex ? "bg-rose-500/25 border-rose-400 text-rose-200" : "bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-white"
          }`}
        >
          {st}
        </button>
      ))}
      {phase === "reveal" && (isHost || isSpot) && (
        <button type="button" onClick={() => void onAction({ type: "next_spotlight" })} className="w-full h-10 rounded-xl bg-white text-black text-xs font-semibold">
          Next Player
        </button>
      )}
    </div>
  );
}
