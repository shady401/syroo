import type { UserProfile } from "@/components/chat/types";

export type CallType = "voice" | "video";

export type CallStatus =
  | "ringing"
  | "accepted"
  | "rejected"
  | "busy"
  | "missed"
  | "ended"
  | "failed";

export type CallPhase =
  | "idle"
  | "outgoing_ringing"
  | "incoming_ringing"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "ended";

export type CallDirection = "incoming" | "outgoing";

export interface CallLogRow {
  id: string;
  conversation_id: string | null;
  caller_id: string;
  callee_id: string;
  call_type: CallType;
  status: CallStatus;
  started_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number;
  ended_reason: string | null;
  updated_at?: string;
}

export interface CallParticipantSummary {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  is_admin?: boolean;
}

export type CallSignalKind =
  | "invite"
  | "ringing"
  | "accept"
  | "reject"
  | "busy"
  | "offer"
  | "answer"
  | "ice_candidate"
  | "media_state"
  | "end"
  | "timeout";

export interface CallSignalPayload {
  kind: CallSignalKind;
  callId: string;
  conversationId: string | null;
  fromUserId: string;
  toUserId: string;
  callType: CallType;
  sentAt: string;
  caller?: CallParticipantSummary;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  isRestart?: boolean;
  muted?: boolean;
  cameraOff?: boolean;
  reason?: string;
}

export interface ActiveCallSession {
  callId: string;
  conversationId: string | null;
  callType: CallType;
  direction: CallDirection;
  peer: UserProfile;
  phase: CallPhase;
  startedAt: string;
  answeredAt: string | null;
  endedReason: string | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerMuted: boolean;
  facingMode: "user" | "environment";
  remoteMuted: boolean;
  remoteCameraOff: boolean;
  isMinimized: boolean;
  isSwappedPiP: boolean;
  permissionError: string | null;
  audioOnlyFallback: boolean;
}

export interface AudioOutputDevice {
  deviceId: string;
  label: string;
}
