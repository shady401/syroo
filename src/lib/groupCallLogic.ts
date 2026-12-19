import type { CallType } from "./callTypes";
import type {
  GroupCallParticipant,
  GroupCallPhase,
  GroupCallRoomSummary,
  GroupCallSignalKind,
  GroupCallSignalPayload,
} from "./groupCallTypes";

export const MAX_GROUP_CALL_PARTICIPANTS = 8;
export const GROUP_ROOM_STALE_MS = 25_000;

const VALID_GROUP_SIGNAL_KINDS = new Set<GroupCallSignalKind>([
  "group_invite",
  "group_decline",
  "group_join",
  "group_leave",
  "group_offer",
  "group_answer",
  "group_ice",
  "group_media_state",
  "group_room_announce",
  "group_room_end",
]);

const VALID_CALL_TYPES = new Set<CallType>(["voice", "video"]);

// Module-level flag shared between GroupCallProvider and CallContext to prevent simultaneous 1:1 + group calls
let activeGroupCallFlag = false;

export function setGlobalGroupCallBusy(busy: boolean): void {
  activeGroupCallFlag = busy;
}

export function isGlobalGroupCallBusy(): boolean {
  return activeGroupCallFlag;
}

/**
 * Deterministic tie-breaker so two peers joining a mesh room simultaneously
 * never collide with dual WebRTC offers (glare-free negotiation).
 */
export function shouldInitiateOffer(localUserId: string, remoteUserId: string): boolean {
  if (!localUserId || !remoteUserId || localUserId === remoteUserId) return false;
  return localUserId > remoteUserId;
}

export function isGroupCallBusyPhase(phase: GroupCallPhase): boolean {
  return phase === "incoming_ringing" || phase === "joining" || phase === "active";
}

export function canJoinGroupCall(params: {
  isOneToOneBusy: boolean;
  groupPhase: GroupCallPhase;
  currentParticipantCount: number;
  maxParticipants?: number;
}): { ok: boolean; reason?: string } {
  const max = params.maxParticipants ?? MAX_GROUP_CALL_PARTICIPANTS;
  if (params.isOneToOneBusy) {
    return { ok: false, reason: "End your current call before joining a group call." };
  }
  if (params.groupPhase === "joining" || params.groupPhase === "active") {
    return { ok: false, reason: "You are already in a group call." };
  }
  if (params.currentParticipantCount >= max) {
    return { ok: false, reason: `Group call is full (max ${max} participants).` };
  }
  return { ok: true };
}

export function getGroupGridClass(participantCount: number): string {
  const count = Math.max(1, participantCount);
  if (count === 1) return "grid-cols-1 grid-rows-1";
  if (count === 2) return "grid-cols-1 grid-rows-2 md:grid-cols-2 md:grid-rows-1";
  if (count <= 4) return "grid-cols-2 grid-rows-2";
  if (count <= 6) return "grid-cols-2 grid-rows-3 md:grid-cols-3 md:grid-rows-2";
  return "grid-cols-2 grid-rows-4 md:grid-cols-4 md:grid-rows-2";
}

export function upsertGroupParticipant(
  list: GroupCallParticipant[],
  next: GroupCallParticipant
): GroupCallParticipant[] {
  const idx = list.findIndex((p) => p.userId === next.userId);
  if (idx === -1) return [...list, next];
  const copy = list.slice();
  copy[idx] = { ...copy[idx], ...next };
  return copy;
}

export function removeGroupParticipant(
  list: GroupCallParticipant[],
  userId: string
): GroupCallParticipant[] {
  return list.filter((p) => p.userId !== userId);
}

export function upsertGroupRoomSummary(
  rooms: Record<string, GroupCallRoomSummary>,
  incoming: GroupCallRoomSummary
): Record<string, GroupCallRoomSummary> {
  if (!incoming.conversationKey || !incoming.roomId) return rooms;
  return {
    ...rooms,
    [incoming.conversationKey]: incoming,
  };
}

export function removeGroupRoomSummary(
  rooms: Record<string, GroupCallRoomSummary>,
  conversationKey: string,
  roomId?: string
): Record<string, GroupCallRoomSummary> {
  const existing = rooms[conversationKey];
  if (!existing) return rooms;
  if (roomId && existing.roomId !== roomId) return rooms;
  const copy = { ...rooms };
  delete copy[conversationKey];
  return copy;
}

export function pruneStaleGroupRooms(
  rooms: Record<string, GroupCallRoomSummary>,
  nowMs: number,
  maxAgeMs = GROUP_ROOM_STALE_MS
): Record<string, GroupCallRoomSummary> {
  let changed = false;
  const next: Record<string, GroupCallRoomSummary> = {};
  for (const [key, room] of Object.entries(rooms)) {
    const updatedMs = new Date(room.updatedAt).getTime();
    if (Number.isFinite(updatedMs) && nowMs - updatedMs <= maxAgeMs && room.participantIds.length > 0) {
      next[key] = room;
    } else {
      changed = true;
    }
  }
  return changed ? next : rooms;
}

export function validateGroupCallSignal(raw: unknown): GroupCallSignalPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.kind !== "string" ||
    !VALID_GROUP_SIGNAL_KINDS.has(obj.kind as GroupCallSignalKind) ||
    typeof obj.roomId !== "string" ||
    !obj.roomId.trim() ||
    typeof obj.conversationKey !== "string" ||
    !obj.conversationKey.trim() ||
    typeof obj.conversationTitle !== "string" ||
    typeof obj.fromUserId !== "string" ||
    !obj.fromUserId.trim() ||
    typeof obj.callType !== "string" ||
    !VALID_CALL_TYPES.has(obj.callType as CallType) ||
    typeof obj.sentAt !== "string"
  ) {
    return null;
  }
  return obj as unknown as GroupCallSignalPayload;
}
