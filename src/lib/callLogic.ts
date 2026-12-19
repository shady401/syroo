import type {
  CallDirection,
  CallLogRow,
  CallPhase,
  CallSignalKind,
  CallSignalPayload,
  CallType,
} from "./callTypes";

const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  { urls: ["stun:stun2.l.google.com:19302", "stun:stun3.l.google.com:19302"] },
];

const VALID_SIGNAL_KINDS = new Set<CallSignalKind>([
  "invite",
  "ringing",
  "accept",
  "reject",
  "busy",
  "offer",
  "answer",
  "ice_candidate",
  "media_state",
  "end",
  "timeout",
]);

const VALID_CALL_TYPES = new Set<CallType>(["voice", "video"]);

export interface IceServerEnv {
  turnUrls?: string;
  turnUsername?: string;
  turnCredential?: string;
}

export function parseIceServers(env?: IceServerEnv): RTCIceServer[] {
  const servers: RTCIceServer[] = [...DEFAULT_STUN_SERVERS];
  const rawUrls = (env?.turnUrls || "").trim();
  if (!rawUrls) return servers;

  const urls = rawUrls
    .split(",")
    .map((u) => u.trim())
    .filter((u) => u.startsWith("turn:") || u.startsWith("turns:") || u.startsWith("stun:"));

  if (urls.length === 0) return servers;

  const turnEntry: RTCIceServer = { urls };
  const username = (env?.turnUsername || "").trim();
  const credential = (env?.turnCredential || "").trim();
  if (username) turnEntry.username = username;
  if (credential) turnEntry.credential = credential;

  servers.push(turnEntry);
  return servers;
}

export function formatCallDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function isCallBusyPhase(phase: CallPhase): boolean {
  return (
    phase === "outgoing_ringing" ||
    phase === "incoming_ringing" ||
    phase === "connecting" ||
    phase === "connected" ||
    phase === "reconnecting"
  );
}

export function canStartCall(
  currentPhase: CallPhase,
  targetUserId: string,
  currentUserId: string
): { ok: boolean; reason?: string } {
  if (!currentUserId || !targetUserId) {
    return { ok: false, reason: "Select a valid user to call." };
  }
  if (targetUserId === currentUserId) {
    return { ok: false, reason: "You cannot call yourself." };
  }
  if (isCallBusyPhase(currentPhase)) {
    return { ok: false, reason: "You are already on another call." };
  }
  return { ok: true };
}

export type CallTransitionEvent =
  | "start_outgoing"
  | "receive_invite"
  | "accept"
  | "connected"
  | "disconnect"
  | "reconnected"
  | "end"
  | "reset";

export function reduceCallPhase(prev: CallPhase, event: CallTransitionEvent): CallPhase {
  switch (event) {
    case "start_outgoing":
      return isCallBusyPhase(prev) ? prev : "outgoing_ringing";
    case "receive_invite":
      return isCallBusyPhase(prev) ? prev : "incoming_ringing";
    case "accept":
      return prev === "incoming_ringing" || prev === "outgoing_ringing" ? "connecting" : prev;
    case "connected":
      return prev === "connecting" || prev === "reconnecting" || prev === "outgoing_ringing"
        ? "connected"
        : prev;
    case "disconnect":
      return prev === "connected" || prev === "connecting" ? "reconnecting" : prev;
    case "reconnected":
      return prev === "reconnecting" ? "connected" : prev;
    case "end":
      return prev === "idle" ? "idle" : "ended";
    case "reset":
      return "idle";
    default:
      return prev;
  }
}

export function computeCallLogDirection(log: CallLogRow, currentUserId: string): CallDirection {
  return log.caller_id === currentUserId ? "outgoing" : "incoming";
}

export function formatCallStatusLabel(log: CallLogRow, currentUserId: string): string {
  const dir = computeCallLogDirection(log, currentUserId);
  switch (log.status) {
    case "missed":
      return dir === "incoming" ? "Missed call" : "No answer";
    case "rejected":
      return dir === "incoming" ? "Declined" : "Call declined";
    case "busy":
      return dir === "incoming" ? "Busy (missed)" : "User busy";
    case "failed":
      return "Connection failed";
    case "ringing":
      return dir === "incoming" ? "Incoming call" : "Ringing…";
    case "accepted":
      return "In progress";
    case "ended":
    default:
      return log.duration_seconds > 0
        ? `${dir === "incoming" ? "Incoming" : "Outgoing"} · ${formatCallDuration(log.duration_seconds)}`
        : dir === "incoming"
        ? "Incoming · Unanswered"
        : "Cancelled";
  }
}

export function computeMissedCallCount(
  logs: CallLogRow[],
  currentUserId: string,
  lastViewedAt?: string | null
): number {
  const viewedMs = lastViewedAt ? new Date(lastViewedAt).getTime() : 0;
  return logs.reduce((count, log) => {
    if (log.callee_id !== currentUserId) return count;
    if (log.status !== "missed" && log.status !== "busy") return count;
    const startedMs = new Date(log.started_at).getTime();
    if (Number.isFinite(viewedMs) && viewedMs > 0 && startedMs <= viewedMs) {
      return count;
    }
    return count + 1;
  }, 0);
}

export function validateSignalPayload(raw: unknown): CallSignalPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.kind !== "string" ||
    !VALID_SIGNAL_KINDS.has(obj.kind as CallSignalKind) ||
    typeof obj.callId !== "string" ||
    !obj.callId.trim() ||
    typeof obj.fromUserId !== "string" ||
    !obj.fromUserId.trim() ||
    typeof obj.toUserId !== "string" ||
    !obj.toUserId.trim() ||
    typeof obj.callType !== "string" ||
    !VALID_CALL_TYPES.has(obj.callType as CallType) ||
    typeof obj.sentAt !== "string"
  ) {
    return null;
  }

  return obj as unknown as CallSignalPayload;
}
