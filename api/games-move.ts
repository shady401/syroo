import { applyGameAction } from "../src/lib/games/engines";
import type { GameActionPayload, GameId } from "../src/lib/games/types";

interface ApiReq {
  method?: string;
  body?: {
    gameId?: GameId;
    state?: Record<string, unknown>;
    action?: GameActionPayload;
    playerId?: string;
    playerIds?: string[];
  };
}

interface ApiRes {
  status: (code: number) => ApiRes;
  json: (payload: unknown) => void;
}

export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { gameId, state, action, playerId, playerIds } = req.body || {};
  if (!gameId || !state || !action || !playerId || !Array.isArray(playerIds)) {
    res.status(400).json({ error: "Missing required move payload fields." });
    return;
  }

  if (!playerIds.includes(playerId)) {
    res.status(403).json({ error: "Player is not a participant in this room." });
    return;
  }

  try {
    const outcome = applyGameAction(gameId, state, action, playerId, playerIds);
    if (!outcome.ok) {
      res.status(422).json({ ok: false, error: outcome.error || "Invalid move." });
      return;
    }
    res.status(200).json(outcome);
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : "Failed to validate game move.",
    });
  }
}
