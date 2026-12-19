import test from "node:test";
import assert from "node:assert/strict";
import {
  parseIceServers,
  formatCallDuration,
  isCallBusyPhase,
  canStartCall,
  reduceCallPhase,
  computeCallLogDirection,
  formatCallStatusLabel,
  computeMissedCallCount,
  validateSignalPayload,
} from "./callLogic";
import type { CallLogRow } from "./callTypes";

const makeLog = (overrides: Partial<CallLogRow>): CallLogRow => ({
  id: "c1",
  conversation_id: "conv-1",
  caller_id: "u1",
  callee_id: "u2",
  call_type: "voice",
  status: "ended",
  started_at: "2026-12-18T10:00:00.000Z",
  answered_at: "2026-12-18T10:00:05.000Z",
  ended_at: "2026-12-18T10:01:25.000Z",
  duration_seconds: 80,
  ended_reason: "hangup",
  ...overrides,
});

test("parseIceServers includes default STUN servers and optional TURN credentials", () => {
  const defaults = parseIceServers();
  assert.ok(defaults.length >= 2);
  assert.ok(String(defaults[0].urls).includes("stun.l.google.com"));

  const withTurn = parseIceServers({
    turnUrls: "turn:turn.example.com:3478, turns:turn.example.com:5349, invalid://bad",
    turnUsername: "alice",
    turnCredential: "secret",
  });
  const turn = withTurn.find((s) => s.username === "alice");
  assert.ok(turn);
  assert.deepEqual(turn.urls, ["turn:turn.example.com:3478", "turns:turn.example.com:5349"]);
  assert.equal(turn.credential, "secret");
});

test("formatCallDuration formats mm:ss and h:mm:ss properly", () => {
  assert.equal(formatCallDuration(0), "00:00");
  assert.equal(formatCallDuration(-5), "00:00");
  assert.equal(formatCallDuration(65), "01:05");
  assert.equal(formatCallDuration(3661), "1:01:01");
});

test("canStartCall prevents self-call and simultaneous calls", () => {
  assert.equal(canStartCall("idle", "u2", "u1").ok, true);
  assert.equal(canStartCall("ended", "u2", "u1").ok, true);
  assert.equal(canStartCall("idle", "u1", "u1").ok, false);
  assert.equal(canStartCall("outgoing_ringing", "u2", "u1").ok, false);
  assert.equal(canStartCall("connected", "u2", "u1").ok, false);
  assert.equal(isCallBusyPhase("reconnecting"), true);
  assert.equal(isCallBusyPhase("idle"), false);
});

test("reduceCallPhase enforces valid state transitions and blocks double invites", () => {
  assert.equal(reduceCallPhase("idle", "start_outgoing"), "outgoing_ringing");
  assert.equal(reduceCallPhase("outgoing_ringing", "receive_invite"), "outgoing_ringing");
  assert.equal(reduceCallPhase("outgoing_ringing", "accept"), "connecting");
  assert.equal(reduceCallPhase("connecting", "connected"), "connected");
  assert.equal(reduceCallPhase("connected", "disconnect"), "reconnecting");
  assert.equal(reduceCallPhase("reconnecting", "reconnected"), "connected");
  assert.equal(reduceCallPhase("connected", "end"), "ended");
  assert.equal(reduceCallPhase("ended", "reset"), "idle");
  assert.equal(reduceCallPhase("idle", "end"), "idle");
});

test("computeCallLogDirection and formatCallStatusLabel handle all call statuses", () => {
  const missed = makeLog({ status: "missed", duration_seconds: 0, answered_at: null });
  assert.equal(computeCallLogDirection(missed, "u2"), "incoming");
  assert.equal(formatCallStatusLabel(missed, "u2"), "Missed call");
  assert.equal(formatCallStatusLabel(missed, "u1"), "No answer");

  const busy = makeLog({ status: "busy", duration_seconds: 0, answered_at: null });
  assert.equal(formatCallStatusLabel(busy, "u1"), "User busy");
  assert.equal(formatCallStatusLabel(busy, "u2"), "Busy (missed)");

  const ended = makeLog({ status: "ended", duration_seconds: 80 });
  assert.equal(formatCallStatusLabel(ended, "u1"), "Outgoing · 01:20");
  assert.equal(formatCallStatusLabel(ended, "u2"), "Incoming · 01:20");
});

test("computeMissedCallCount counts only unseen incoming missed/busy calls", () => {
  const logs: CallLogRow[] = [
    makeLog({ id: "1", caller_id: "u2", callee_id: "u1", status: "missed", started_at: "2026-12-18T09:00:00.000Z" }),
    makeLog({ id: "2", caller_id: "u2", callee_id: "u1", status: "busy", started_at: "2026-12-18T11:00:00.000Z" }),
    makeLog({ id: "3", caller_id: "u1", callee_id: "u2", status: "missed", started_at: "2026-12-18T12:00:00.000Z" }),
    makeLog({ id: "4", caller_id: "u2", callee_id: "u1", status: "ended", started_at: "2026-12-18T12:30:00.000Z" }),
  ];
  assert.equal(computeMissedCallCount(logs, "u1", null), 2);
  assert.equal(computeMissedCallCount(logs, "u1", "2026-12-18T10:00:00.000Z"), 1);
  assert.equal(computeMissedCallCount(logs, "u1", "2026-12-18T12:00:00.000Z"), 0);
});

test("validateSignalPayload validates required signaling fields and rejects malformed payloads", () => {
  assert.equal(validateSignalPayload(null), null);
  assert.equal(validateSignalPayload({ kind: "bad" }), null);
  assert.equal(validateSignalPayload({ kind: "invite", callId: "", fromUserId: "u1", toUserId: "u2", callType: "voice", sentAt: "now" }), null);

  const valid = validateSignalPayload({
    kind: "invite",
    callId: "call-123",
    conversationId: "conv-1",
    fromUserId: "u1",
    toUserId: "u2",
    callType: "video",
    sentAt: "2026-12-18T10:00:00.000Z",
  });
  assert.ok(valid);
  assert.equal(valid.callId, "call-123");
  assert.equal(valid.callType, "video");
});
