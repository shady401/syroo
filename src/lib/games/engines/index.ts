import { GAME_MAP } from "../catalog";
import type { GameActionOutcome, GameActionPayload, GameId } from "../types";
import { applyDuelAction, initDuelState, sanitizeDuelStateForViewer } from "./duelEngines";
import { applyPartyAction, initPartyState, sanitizePartyStateForViewer } from "./partyEngines";

export function initGameState(gameId: GameId, playerIds: string[]): Record<string, unknown> {
  const def = GAME_MAP[gameId];
  if (!def) return {};
  if (def.category === "duel") return initDuelState(gameId, playerIds);
  return initPartyState(gameId, playerIds);
}

export function applyGameAction(
  gameId: GameId,
  state: Record<string, unknown>,
  action: GameActionPayload,
  playerId: string,
  playerIds: string[]
): GameActionOutcome {
  const def = GAME_MAP[gameId];
  if (!def) {
    return { ok: false, error: "Unknown game.", nextState: state };
  }
  if (def.category === "duel") {
    return applyDuelAction(gameId, state, action, playerId, playerIds);
  }
  return applyPartyAction(gameId, state, action, playerId, playerIds);
}

export function sanitizeGameStateForViewer(
  gameId: GameId,
  state: Record<string, unknown>,
  viewerId: string
): Record<string, unknown> {
  const def = GAME_MAP[gameId];
  if (!def) return state;
  if (def.category === "duel") {
    return sanitizeDuelStateForViewer(gameId, state, viewerId);
  }
  return sanitizePartyStateForViewer(gameId, state, viewerId);
}
