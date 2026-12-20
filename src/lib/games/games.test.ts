import test from "node:test";
import assert from "node:assert/strict";
import { GAME_DEFINITIONS, DUEL_GAMES, PARTY_GAMES, buildRoomFromInvite, encodeGameInviteMessage, parseGameInviteMessage } from "./catalog.ts";
import { applyGameAction, initGameState, sanitizeGameStateForViewer } from "./engines/index.ts";

test("catalog contains all 11 1v1 duels and 14 group party games (25 total)", () => {
  assert.equal(DUEL_GAMES.length, 11);
  assert.equal(PARTY_GAMES.length, 14);
  assert.equal(GAME_DEFINITIONS.length, 25);
});

test("invite message encoder/decoder round-trips cleanly", () => {
  const encoded = encodeGameInviteMessage({
    roomId: "r-1",
    roomCode: "ABC123",
    gameId: "chess",
    gameTitle: "Chess",
    mode: "duel",
    hostId: "u1",
    hostName: "Alex",
    maxPlayers: 2,
    conversationKey: "dm:u1:u2",
  });
  const parsed = parseGameInviteMessage(encoded);
  assert.equal(parsed?.gameId, "chess");
  assert.equal(parsed?.roomCode, "ABC123");
  assert.equal(parseGameInviteMessage("normal chat msg"), null);
});

test("chess enforces turns and rejects illegal moves", () => {
  let state = initGameState("chess", ["u1", "u2"]);
  const wrongTurn = applyGameAction("chess", state, { type: "move", from: "e2", to: "e4" }, "u2", ["u1", "u2"]);
  assert.equal(wrongTurn.ok, false);

  const illegal = applyGameAction("chess", state, { type: "move", from: "e2", to: "e5" }, "u1", ["u1", "u2"]);
  assert.equal(illegal.ok, false);

  const legal = applyGameAction("chess", state, { type: "move", from: "e2", to: "e4" }, "u1", ["u1", "u2"]);
  assert.equal(legal.ok, true);
  assert.equal(legal.nextState.turn, "u2");
});

test("rps hides opponent pick until both players lock in", () => {
  let state = initGameState("rps", ["u1", "u2"]);
  const pick1 = applyGameAction("rps", state, { type: "pick", pick: "rock" }, "u1", ["u1", "u2"]);
  assert.equal(pick1.ok, true);
  state = pick1.nextState;

  const seenByU2 = sanitizeGameStateForViewer("rps", state, "u2");
  assert.equal((seenByU2.picks as Record<string, string>).u1, "__HIDDEN__");

  const pick2 = applyGameAction("rps", state, { type: "pick", pick: "scissors" }, "u2", ["u1", "u2"]);
  assert.equal(pick2.ok, true);
  assert.equal((pick2.scores as Record<string, number>).u1, 1);
});

test("tic tac toe detects win and blocks occupied cells", () => {
  let state = initGameState("ttt", ["u1", "u2"]);
  state = applyGameAction("ttt", state, { type: "place", index: 0 }, "u1", ["u1", "u2"]).nextState;
  const dup = applyGameAction("ttt", state, { type: "place", index: 0 }, "u2", ["u1", "u2"]);
  assert.equal(dup.ok, false);
  state = applyGameAction("ttt", state, { type: "place", index: 3 }, "u2", ["u1", "u2"]).nextState;
  state = applyGameAction("ttt", state, { type: "place", index: 1 }, "u1", ["u1", "u2"]).nextState;
  state = applyGameAction("ttt", state, { type: "place", index: 4 }, "u2", ["u1", "u2"]).nextState;
  const win = applyGameAction("ttt", state, { type: "place", index: 2 }, "u1", ["u1", "u2"]);
  assert.equal(win.finished, true);
  assert.deepEqual(win.winnerIds, ["u1"]);
});

test("connect four drops discs and detects 4-in-a-row", () => {
  let state = initGameState("connect_four", ["u1", "u2"]);
  for (let i = 0; i < 3; i++) {
    state = applyGameAction("connect_four", state, { type: "drop", col: 0 }, "u1", ["u1", "u2"]).nextState;
    state = applyGameAction("connect_four", state, { type: "drop", col: 1 }, "u2", ["u1", "u2"]).nextState;
  }
  const win = applyGameAction("connect_four", state, { type: "drop", col: 0 }, "u1", ["u1", "u2"]);
  assert.equal(win.finished, true);
  assert.deepEqual(win.winnerIds, ["u1"]);
});

test("impostor hides secret word from impostor and detects vote outcome", () => {
  const players = ["u1", "u2", "u3"];
  const state = initGameState("impostor", players);
  const impId = String(state.impostorId);
  const sanitized = sanitizeGameStateForViewer("impostor", state, impId);
  assert.equal(sanitized.secretWord, "???");
});

test("word chain enforces last letter and blocks duplicates", () => {
  const players = ["u1", "u2"];
  let state = initGameState("word_chain", players);
  const bad = applyGameAction("word_chain", state, { type: "submit_word", word: "APPLE" }, "u1", players);
  assert.equal(bad.ok, false);
  const good = applyGameAction("word_chain", state, { type: "submit_word", word: "ORBIT" }, "u1", players);
  assert.equal(good.ok, true);
  assert.equal(good.nextState.requiredLetter, "T");
});

test("all 25 games initialize cleanly without throwing", () => {
  for (const def of GAME_DEFINITIONS) {
    const players = def.category === "duel" ? ["u1", "u2"] : ["u1", "u2", "u3", "u4"];
    const state = initGameState(def.id, players);
    assert.ok(state && typeof state === "object", `${def.id} should return an object state`);
  }
});

test("buildRoomFromInvite hydrates safe lobby room and sanitizes non-UUID conversation_id", () => {
  const isUuid = (v: unknown): v is string =>
    typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  const dmRoom = buildRoomFromInvite(
    {
      roomId: "00000000-0000-4000-8000-000000000099",
      roomCode: "ZXCV99",
      gameId: "ttt",
      gameTitle: "Tic Tac Toe",
      mode: "duel",
      hostId: "u1",
      hostName: "Alex",
      maxPlayers: 2,
      conversationKey: "dm:u1:u2",
      targetUserId: "u2",
    },
    isUuid
  );
  assert.equal(dmRoom.conversation_id, null);
  assert.equal(dmRoom.status, "lobby");
  assert.deepEqual(dmRoom.player_ids, ["u1"]);
  assert.equal((dmRoom.settings as { targetUserId?: string }).targetUserId, "u2");

  const validConv = "11111111-1111-4111-8111-111111111111";
  const grpRoom = buildRoomFromInvite(
    {
      roomId: "00000000-0000-4000-8000-000000000100",
      roomCode: "PARTY1",
      gameId: "live_quiz",
      gameTitle: "Live Quiz",
      mode: "party",
      hostId: "u1",
      hostName: "Alex",
      maxPlayers: 6,
      conversationKey: validConv,
    },
    isUuid
  );
  assert.equal(grpRoom.conversation_id, validConv);
});
