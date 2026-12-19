import type { CallParticipantSummary, CallType } from "./callTypes";

export type GroupCallPhase =
  | "idle"
  | "incoming_ringing"
  | "joining"
  | "active"
  | "ended";

export type GroupPeerConnectionState = "connecting" | "connected" | "reconnecting";

export type GroupCallSignalKind =
  | "group_invite"
  | "group_decline"
  | "group_join"
  | "group_leave"
  | "group_offer"
  | "group_answer"
  | "group_ice"
  | "group_media_state"
  | "group_room_announce"
  | "group_room_end";

export interface GroupCallSignalPayload {
  kind: GroupCallSignalKind;
  roomId: string;
  conversationKey: string; // "global" or group UUID
  conversationTitle: string;
  callType: CallType;
  fromUserId: string;
  toUserId?: string;
  participant?: CallParticipantSummary;
  participantIds?: string[];
  participants?: CallParticipantSummary[];
  targetMemberIds?: string[];
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  isRestart?: boolean;
  muted?: boolean;
  cameraOff?: boolean;
  startedAt?: string;
  sentAt: string;
}

export interface GroupCallParticipant {
  userId: string;
  profile: CallParticipantSummary;
  isMuted: boolean;
  isCameraOff: boolean;
  connectionState: GroupPeerConnectionState;
  joinedAt: string;
  isLocal: boolean;
}

export interface GroupCallRoomSummary {
  roomId: string;
  conversationKey: string;
  conversationTitle: string;
  callType: CallType;
  hostUserId: string;
  participantIds: string[];
  participants: CallParticipantSummary[];
  startedAt: string;
  updatedAt: string;
}

export interface IncomingGroupInvite {
  roomId: string;
  conversationKey: string;
  conversationTitle: string;
  callType: CallType;
  fromUser: CallParticipantSummary;
  participantCount: number;
  startedAt: string;
}

export interface ActiveGroupCallSession {
  roomId: string;
  conversationKey: string;
  conversationTitle: string;
  callType: CallType;
  phase: GroupCallPhase;
  startedAt: string;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerMuted: boolean;
  facingMode: "user" | "environment";
  isMinimized: boolean;
  spotlightUserId: string | null;
  permissionError: string | null;
  audioOnlyFallback: boolean;
  incomingInvite: IncomingGroupInvite | null;
  availableMembers: CallParticipantSummary[];
}
