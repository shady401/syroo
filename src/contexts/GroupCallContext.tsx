import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useCall } from "@/contexts/CallContext";
import type { CallParticipantSummary, CallType } from "@/lib/callTypes";
import { isCallBusyPhase, parseIceServers } from "@/lib/callLogic";
import { callAudio } from "@/lib/callAudio";
import {
  closeNotificationsByTag,
  getNotificationPermission,
  getNotificationsEnabled,
  requestNotificationPermission,
  showAppNotification,
} from "@/lib/notifications";
import { useToast } from "@/hooks/use-toast";
import type {
  ActiveGroupCallSession,
  GroupCallParticipant,
  GroupCallRoomSummary,
  GroupCallSignalPayload,
} from "@/lib/groupCallTypes";
import {
  MAX_GROUP_CALL_PARTICIPANTS,
  canJoinGroupCall,
  isGroupCallBusyPhase,
  pruneStaleGroupRooms,
  removeGroupParticipant,
  removeGroupRoomSummary,
  setGlobalGroupCallBusy,
  shouldInitiateOffer,
  upsertGroupParticipant,
  upsertGroupRoomSummary,
} from "@/lib/groupCallLogic";
import {
  GroupRoomTransport,
  broadcastGroupLobbySignal,
  sendGroupInboxInvite,
  subscribeGroupCallLobby,
} from "@/lib/groupCallService";

const ANNOUNCE_INTERVAL_MS = 8_000;
const STALE_PRUNE_INTERVAL_MS = 5_000;
const INCOMING_RING_TIMEOUT_MS = 35_000;

interface StartGroupCallParams {
  conversationKey: string;
  conversationTitle: string;
  callType: CallType;
  members: CallParticipantSummary[];
}

interface GroupCallContextValue {
  activeGroupCall: ActiveGroupCallSession | null;
  participants: GroupCallParticipant[];
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  durationSec: number;
  activeRooms: Record<string, GroupCallRoomSummary>;
  startGroupCall: (params: StartGroupCallParams) => Promise<void>;
  joinGroupCall: (room: GroupCallRoomSummary, availableMembers?: CallParticipantSummary[]) => Promise<void>;
  acceptGroupInvite: () => Promise<void>;
  declineGroupInvite: () => void;
  leaveGroupCall: () => Promise<void>;
  inviteMemberToCall: (member: CallParticipantSummary) => Promise<void>;
  toggleMute: () => void;
  toggleCamera: () => Promise<void>;
  flipCamera: () => Promise<void>;
  toggleSpeakerMute: () => void;
  toggleMinimize: () => void;
  setSpotlightUser: (userId: string | null) => void;
  dismissPermissionError: () => void;
}

const GroupCallContext = createContext<GroupCallContextValue | null>(null);

const ICE_SERVERS = parseIceServers({
  turnUrls: import.meta.env.VITE_TURN_URLS as string | undefined,
  turnUsername: import.meta.env.VITE_TURN_USERNAME as string | undefined,
  turnCredential: import.meta.env.VITE_TURN_CREDENTIAL as string | undefined,
});

function toParticipantSummary(p: {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  is_admin?: boolean;
}): CallParticipantSummary {
  return {
    id: p.id,
    username: p.username,
    full_name: p.full_name || p.username,
    avatar_url: p.avatar_url ?? null,
    is_admin: Boolean(p.is_admin),
  };
}

export const GroupCallProvider = ({ children }: { children: ReactNode }) => {
  const { profile } = useAuth();
  const { activeCall } = useCall();
  const { toast } = useToast();

  const [activeGroupCall, setActiveGroupCall] = useState<ActiveGroupCallSession | null>(null);
  const [participants, setParticipants] = useState<GroupCallParticipant[]>([]);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [durationSec, setDurationSec] = useState(0);
  const [activeRooms, setActiveRooms] = useState<Record<string, GroupCallRoomSummary>>({});

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;
  const sessionRef = useRef<ActiveGroupCallSession | null>(null);
  sessionRef.current = activeGroupCall;
  const participantsRef = useRef<GroupCallParticipant[]>([]);
  participantsRef.current = participants;
  const localStreamRef = useRef<MediaStream | null>(null);

  const transportRef = useRef<GroupRoomTransport | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const announceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const incomingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notificationRef = useRef<Notification | null>(null);

  const userId = profile?.id ?? null;

  // Keep global busy flag in sync for CallContext 1:1 conflict prevention
  useEffect(() => {
    const busy = Boolean(activeGroupCall && isGroupCallBusyPhase(activeGroupCall.phase));
    setGlobalGroupCallBusy(busy);
    return () => {
      if (busy) setGlobalGroupCallBusy(false);
    };
  }, [activeGroupCall]);

  const closeGroupNotification = useCallback(() => {
    if (notificationRef.current) {
      try {
        notificationRef.current.close();
      } catch {
        // ignore
      }
      notificationRef.current = null;
    }
    void closeNotificationsByTag("syroo-group-incoming-call");
  }, []);

  const clearTimers = useCallback(() => {
    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (announceTimerRef.current) {
      clearInterval(announceTimerRef.current);
      announceTimerRef.current = null;
    }
    if (incomingTimerRef.current) {
      clearTimeout(incomingTimerRef.current);
      incomingTimerRef.current = null;
    }
  }, []);

  const closePeerConnection = useCallback((remoteUserId: string) => {
    const pc = peersRef.current.get(remoteUserId);
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        pc.close();
      } catch {
        // ignore
      }
      peersRef.current.delete(remoteUserId);
    }
    pendingIceRef.current.delete(remoteUserId);
    setRemoteStreams((prev) => {
      if (!(remoteUserId in prev)) return prev;
      const copy = { ...prev };
      delete copy[remoteUserId];
      return copy;
    });
  }, []);

  const teardownAllMedia = useCallback(() => {
    clearTimers();
    closeGroupNotification();
    callAudio.stop();

    for (const remoteId of Array.from(peersRef.current.keys())) {
      closePeerConnection(remoteId);
    }
    peersRef.current.clear();
    pendingIceRef.current.clear();

    if (transportRef.current) {
      transportRef.current.dispose();
      transportRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStreams({});
    setParticipants([]);
    setDurationSec(0);
  }, [clearTimers, closeGroupNotification, closePeerConnection]);

  const acquireGroupMedia = useCallback(
    async (
      callType: CallType,
      facingMode: "user" | "environment" = "user"
    ): Promise<{ stream: MediaStream; audioOnlyFallback: boolean }> => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera and microphone access is not supported in this browser.");
      }

      if (callType === "video") {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
          });
          return { stream, audioOnlyFallback: false };
        } catch (err) {
          const domErr = err as DOMException | undefined;
          if (domErr?.name === "NotFoundError" || domErr?.name === "OverconstrainedError") {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
              video: false,
            });
            toast({
              title: "Camera unavailable — joined with audio only.",
            });
            return { stream: audioOnly, audioOnlyFallback: true };
          }
          throw err;
        }
      }

      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      return { stream: audioStream, audioOnlyFallback: false };
    },
    [toast]
  );

  const sendRoomSignal = useCallback(async (partial: Omit<GroupCallSignalPayload, "roomId" | "conversationKey" | "conversationTitle" | "callType" | "fromUserId" | "sentAt">) => {
    const sess = sessionRef.current;
    const me = profileRef.current;
    if (!sess || !me || !transportRef.current) return;
    await transportRef.current.send({
      ...partial,
      roomId: sess.roomId,
      conversationKey: sess.conversationKey,
      conversationTitle: sess.conversationTitle,
      callType: sess.callType,
      fromUserId: me.id,
      sentAt: new Date().toISOString(),
    });
  }, []);

  const announceActiveRoom = useCallback(() => {
    const sess = sessionRef.current;
    const me = profileRef.current;
    if (!sess || !me || sess.phase !== "active") return;
    const list = participantsRef.current;
    const participantIds = list.map((p) => p.userId);
    const summaries = list.map((p) => p.profile);
    const nowIso = new Date().toISOString();

    const summary: GroupCallRoomSummary = {
      roomId: sess.roomId,
      conversationKey: sess.conversationKey,
      conversationTitle: sess.conversationTitle,
      callType: sess.callType,
      hostUserId: me.id,
      participantIds: participantIds.length > 0 ? participantIds : [me.id],
      participants: summaries.length > 0 ? summaries : [toParticipantSummary(me)],
      startedAt: sess.startedAt,
      updatedAt: nowIso,
    };

    setActiveRooms((prev) => upsertGroupRoomSummary(prev, summary));
    void broadcastGroupLobbySignal({
      kind: "group_room_announce",
      roomId: summary.roomId,
      conversationKey: summary.conversationKey,
      conversationTitle: summary.conversationTitle,
      callType: summary.callType,
      fromUserId: me.id,
      participantIds: summary.participantIds,
      participants: summary.participants,
      startedAt: summary.startedAt,
      sentAt: nowIso,
    });
  }, []);

  const createMeshPeerConnection = useCallback(
    (remoteUserId: string, remoteSummary: CallParticipantSummary): RTCPeerConnection => {
      const existing = peersRef.current.get(remoteUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: ICE_SERVERS,
        iceCandidatePoolSize: 2,
      });
      peersRef.current.set(remoteUserId, pc);

      // Attach local tracks immediately
      const stream = localStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });
      }

      // Ensure participant entry exists
      setParticipants((prev) =>
        upsertGroupParticipant(prev, {
          userId: remoteUserId,
          profile: remoteSummary,
          isMuted: false,
          isCameraOff: sessionRef.current?.callType !== "video",
          connectionState: "connecting",
          joinedAt: new Date().toISOString(),
          isLocal: false,
        })
      );

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        void sendRoomSignal({
          kind: "group_ice",
          toUserId: remoteUserId,
          candidate: event.candidate.toJSON(),
        });
      };

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (!remoteStream) return;
        setRemoteStreams((prev) => ({
          ...prev,
          [remoteUserId]: remoteStream,
        }));
      };

      const updateState = () => {
        const state = pc.connectionState;
        const iceState = pc.iceConnectionState;
        let mapped: "connecting" | "connected" | "reconnecting" = "connecting";
        if (state === "connected" || iceState === "connected" || iceState === "completed") {
          mapped = "connected";
        } else if (state === "disconnected" || state === "failed" || iceState === "disconnected" || iceState === "failed") {
          mapped = "reconnecting";
          const me = profileRef.current;
          if (me && shouldInitiateOffer(me.id, remoteUserId) && (state === "failed" || iceState === "failed")) {
            void (async () => {
              try {
                const offer = await pc.createOffer({ iceRestart: true });
                await pc.setLocalDescription(offer);
                await sendRoomSignal({
                  kind: "group_offer",
                  toUserId: remoteUserId,
                  sdp: offer,
                  isRestart: true,
                });
              } catch {
                // ignore restart error
              }
            })();
          }
        }

        setParticipants((prev) =>
          prev.map((p) => (p.userId === remoteUserId ? { ...p, connectionState: mapped } : p))
        );
      };

      pc.onconnectionstatechange = updateState;
      pc.oniceconnectionstatechange = updateState;

      return pc;
    },
    [sendRoomSignal]
  );

  const flushPendingIce = useCallback(async (remoteUserId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(remoteUserId);
    if (!queued || queued.length === 0) return;
    pendingIceRef.current.delete(remoteUserId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale candidate
      }
    }
  }, []);

  const initiateOfferToPeer = useCallback(
    async (remoteUserId: string, remoteSummary: CallParticipantSummary) => {
      const pc = createMeshPeerConnection(remoteUserId, remoteSummary);
      try {
        if (pc.signalingState !== "stable") return;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendRoomSignal({
          kind: "group_offer",
          toUserId: remoteUserId,
          sdp: offer,
        });
      } catch (err) {
        console.warn("[GroupCall] offer error:", err);
      }
    },
    [createMeshPeerConnection, sendRoomSignal]
  );

  const handleRoomSignal = useCallback(
    async (signal: GroupCallSignalPayload) => {
      const sess = sessionRef.current;
      const me = profileRef.current;
      if (!sess || !me || signal.roomId !== sess.roomId) return;
      if (signal.fromUserId === me.id) return;

      const remoteSummary: CallParticipantSummary = signal.participant || {
        id: signal.fromUserId,
        username: "member",
        full_name: "Member",
        avatar_url: null,
      };

      if (signal.kind === "group_join") {
        // Enforce room cap gracefully
        if (
          participantsRef.current.length >= MAX_GROUP_CALL_PARTICIPANTS &&
          !participantsRef.current.some((p) => p.userId === signal.fromUserId)
        ) {
          return;
        }
        callAudio.playConnected();
        setParticipants((prev) =>
          upsertGroupParticipant(prev, {
            userId: signal.fromUserId,
            profile: remoteSummary,
            isMuted: Boolean(signal.muted),
            isCameraOff: Boolean(signal.cameraOff ?? sess.callType !== "video"),
            connectionState: "connecting",
            joinedAt: signal.sentAt,
            isLocal: false,
          })
        );

        // Broadcast our current media state back so the newcomer knows our mic/cam status
        void sendRoomSignal({
          kind: "group_media_state",
          toUserId: signal.fromUserId,
          participant: toParticipantSummary(me),
          muted: sess.isMuted,
          cameraOff: sess.isCameraOff,
        });

        // Deterministic glare-free offer initiation
        if (shouldInitiateOffer(me.id, signal.fromUserId)) {
          await initiateOfferToPeer(signal.fromUserId, remoteSummary);
        } else {
          // Ensure peer connection is prepared while waiting for offer
          createMeshPeerConnection(signal.fromUserId, remoteSummary);
        }
        return;
      }

      if (signal.kind === "group_offer" && signal.sdp) {
        const pc = createMeshPeerConnection(signal.fromUserId, remoteSummary);
        try {
          if (pc.signalingState !== "stable" && !signal.isRestart) {
            return;
          }
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          await flushPendingIce(signal.fromUserId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendRoomSignal({
            kind: "group_answer",
            toUserId: signal.fromUserId,
            sdp: answer,
          });
        } catch (err) {
          console.warn("[GroupCall] handle offer error:", err);
        }
        return;
      }

      if (signal.kind === "group_answer" && signal.sdp) {
        const pc = peersRef.current.get(signal.fromUserId);
        if (!pc) return;
        try {
          if (pc.signalingState !== "have-local-offer") return;
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          await flushPendingIce(signal.fromUserId, pc);
        } catch (err) {
          console.warn("[GroupCall] handle answer error:", err);
        }
        return;
      }

      if (signal.kind === "group_ice" && signal.candidate) {
        const pc = peersRef.current.get(signal.fromUserId);
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } catch {
            // ignore stale candidate
          }
        } else {
          const list = pendingIceRef.current.get(signal.fromUserId) || [];
          list.push(signal.candidate);
          pendingIceRef.current.set(signal.fromUserId, list);
        }
        return;
      }

      if (signal.kind === "group_media_state") {
        setParticipants((prev) => {
          const exists = prev.some((p) => p.userId === signal.fromUserId);
          if (!exists && signal.participant) {
            return upsertGroupParticipant(prev, {
              userId: signal.fromUserId,
              profile: signal.participant,
              isMuted: Boolean(signal.muted),
              isCameraOff: Boolean(signal.cameraOff),
              connectionState: "connecting",
              joinedAt: signal.sentAt,
              isLocal: false,
            });
          }
          return prev.map((p) =>
            p.userId === signal.fromUserId
              ? {
                  ...p,
                  profile: signal.participant || p.profile,
                  isMuted: signal.muted ?? p.isMuted,
                  isCameraOff: signal.cameraOff ?? p.isCameraOff,
                }
              : p
          );
        });
        // If we haven't connected yet and we win the tie-breaker, initiate offer
        if (
          !peersRef.current.has(signal.fromUserId) &&
          shouldInitiateOffer(me.id, signal.fromUserId)
        ) {
          await initiateOfferToPeer(signal.fromUserId, signal.participant || remoteSummary);
        }
        return;
      }

      if (signal.kind === "group_leave") {
        closePeerConnection(signal.fromUserId);
        setParticipants((prev) => removeGroupParticipant(prev, signal.fromUserId));
        setActiveGroupCall((prev) =>
          prev && prev.spotlightUserId === signal.fromUserId
            ? { ...prev, spotlightUserId: null }
            : prev
        );
      }
    },
    [closePeerConnection, createMeshPeerConnection, flushPendingIce, initiateOfferToPeer, sendRoomSignal]
  );

  const enterRoomSession = useCallback(
    async (params: {
      roomId: string;
      conversationKey: string;
      conversationTitle: string;
      callType: CallType;
      startedAt: string;
      availableMembers: CallParticipantSummary[];
      inviteMembers?: CallParticipantSummary[];
    }) => {
      const me = profileRef.current;
      if (!me) {
        toast({ title: "Sign in to join group calls.", variant: "destructive" });
        return;
      }

      const guard = canJoinGroupCall({
        isOneToOneBusy: Boolean(activeCallRef.current && isCallBusyPhase(activeCallRef.current.phase)),
        groupPhase: sessionRef.current?.phase || "idle",
        currentParticipantCount: activeRooms[params.conversationKey]?.participantIds.length ?? 0,
      });
      if (!guard.ok) {
        toast({ title: guard.reason || "Cannot join group call right now.", variant: "destructive" });
        return;
      }

      if (getNotificationPermission() === "default" && getNotificationsEnabled()) {
        void requestNotificationPermission();
      }

      clearTimers();
      closeGroupNotification();
      callAudio.stop();

      let stream: MediaStream;
      let audioOnlyFallback = false;
      try {
        const res = await acquireGroupMedia(params.callType, "user");
        stream = res.stream;
        audioOnlyFallback = res.audioOnlyFallback;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Could not access microphone/camera. Please allow browser permissions.";
        toast({ title: "Permission required", description: message, variant: "destructive" });
        setActiveGroupCall(null);
        return;
      }

      localStreamRef.current = stream;
      setLocalStream(stream);

      const meSummary = toParticipantSummary(me);
      const isCamOff = params.callType !== "video" || audioOnlyFallback;

      const session: ActiveGroupCallSession = {
        roomId: params.roomId,
        conversationKey: params.conversationKey,
        conversationTitle: params.conversationTitle,
        callType: params.callType,
        phase: "active",
        startedAt: params.startedAt,
        isMuted: false,
        isCameraOff: isCamOff,
        isSpeakerMuted: false,
        facingMode: "user",
        isMinimized: false,
        spotlightUserId: null,
        permissionError: null,
        audioOnlyFallback,
        incomingInvite: null,
        availableMembers: params.availableMembers,
      };
      sessionRef.current = session;
      setActiveGroupCall(session);

      setParticipants([
        {
          userId: me.id,
          profile: meSummary,
          isMuted: false,
          isCameraOff: isCamOff,
          connectionState: "connected",
          joinedAt: new Date().toISOString(),
          isLocal: true,
        },
      ]);

      // Start duration timer
      const startedMs = new Date(params.startedAt).getTime();
      setDurationSec(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
      durationTimerRef.current = setInterval(() => {
        setDurationSec(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
      }, 1000);

      // Connect room transport
      const transport = new GroupRoomTransport(params.roomId, me.id, (sig) => {
        void handleRoomSignal(sig);
      });
      transportRef.current = transport;

      // Announce join to existing peers inside the room
      await transport.send({
        kind: "group_join",
        roomId: params.roomId,
        conversationKey: params.conversationKey,
        conversationTitle: params.conversationTitle,
        callType: params.callType,
        fromUserId: me.id,
        participant: meSummary,
        muted: false,
        cameraOff: isCamOff,
        startedAt: params.startedAt,
        sentAt: new Date().toISOString(),
      });

      callAudio.playConnected();

      // Announce room to lobby so other members see the live "Join Call" banner
      announceActiveRoom();
      announceTimerRef.current = setInterval(announceActiveRoom, ANNOUNCE_INTERVAL_MS);

      // Ring invited group members if this user started the call
      if (params.inviteMembers && params.inviteMembers.length > 0) {
        const invitePayload: GroupCallSignalPayload = {
          kind: "group_invite",
          roomId: params.roomId,
          conversationKey: params.conversationKey,
          conversationTitle: params.conversationTitle,
          callType: params.callType,
          fromUserId: me.id,
          participant: meSummary,
          participantIds: [me.id],
          startedAt: params.startedAt,
          sentAt: new Date().toISOString(),
        };
        for (const member of params.inviteMembers) {
          if (member.id === me.id) continue;
          void sendGroupInboxInvite(member.id, invitePayload);
        }
      }
    },
    [
      acquireGroupMedia,
      activeRooms,
      announceActiveRoom,
      clearTimers,
      closeGroupNotification,
      handleRoomSignal,
      toast,
    ]
  );

  const startGroupCall = useCallback(
    async ({ conversationKey, conversationTitle, callType, members }: StartGroupCallParams) => {
      const me = profileRef.current;
      if (!me) {
        toast({ title: "Sign in to start a group call.", variant: "destructive" });
        return;
      }
      // If a room is already live in this conversation, join it instead of spawning a duplicate
      const existingRoom = activeRooms[conversationKey];
      if (existingRoom && existingRoom.participantIds.length > 0) {
        await enterRoomSession({
          roomId: existingRoom.roomId,
          conversationKey,
          conversationTitle,
          callType: existingRoom.callType,
          startedAt: existingRoom.startedAt,
          availableMembers: members,
        });
        return;
      }

      const roomId = `grp_${crypto.randomUUID()}`;
      const startedAt = new Date().toISOString();
      await enterRoomSession({
        roomId,
        conversationKey,
        conversationTitle,
        callType,
        startedAt,
        availableMembers: members,
        inviteMembers: members.filter((m) => m.id !== me.id),
      });
    },
    [activeRooms, enterRoomSession, toast]
  );

  const joinGroupCall = useCallback(
    async (room: GroupCallRoomSummary, availableMembers: CallParticipantSummary[] = []) => {
      await enterRoomSession({
        roomId: room.roomId,
        conversationKey: room.conversationKey,
        conversationTitle: room.conversationTitle,
        callType: room.callType,
        startedAt: room.startedAt,
        availableMembers,
      });
    },
    [enterRoomSession]
  );

  const acceptGroupInvite = useCallback(async () => {
    const invite = sessionRef.current?.incomingInvite;
    if (!invite) return;
    // Reset phase to idle so enterRoomSession guard passes
    sessionRef.current = null;
    setActiveGroupCall(null);
    await enterRoomSession({
      roomId: invite.roomId,
      conversationKey: invite.conversationKey,
      conversationTitle: invite.conversationTitle,
      callType: invite.callType,
      startedAt: invite.startedAt,
      availableMembers: activeGroupCall?.availableMembers || [],
    });
  }, [activeGroupCall?.availableMembers, enterRoomSession]);

  const declineGroupInvite = useCallback(() => {
    clearTimers();
    closeGroupNotification();
    callAudio.stop();
    setActiveGroupCall(null);
  }, [clearTimers, closeGroupNotification]);

  const leaveGroupCall = useCallback(async () => {
    const sess = sessionRef.current;
    const me = profileRef.current;
    const wasLast = participantsRef.current.length <= 1;

    if (sess && me && sess.phase === "active") {
      try {
        await sendRoomSignal({
          kind: "group_leave",
          participant: toParticipantSummary(me),
        });
      } catch {
        // ignore
      }

      if (wasLast) {
        setActiveRooms((prev) => removeGroupRoomSummary(prev, sess.conversationKey, sess.roomId));
        void broadcastGroupLobbySignal({
          kind: "group_room_end",
          roomId: sess.roomId,
          conversationKey: sess.conversationKey,
          conversationTitle: sess.conversationTitle,
          callType: sess.callType,
          fromUserId: me.id,
          sentAt: new Date().toISOString(),
        });
      } else {
        // Update lobby count minus self
        const remaining = participantsRef.current.filter((p) => p.userId !== me.id);
        void broadcastGroupLobbySignal({
          kind: "group_room_announce",
          roomId: sess.roomId,
          conversationKey: sess.conversationKey,
          conversationTitle: sess.conversationTitle,
          callType: sess.callType,
          fromUserId: me.id,
          participantIds: remaining.map((p) => p.userId),
          participants: remaining.map((p) => p.profile),
          startedAt: sess.startedAt,
          sentAt: new Date().toISOString(),
        });
      }
      callAudio.playEnded();
    }

    teardownAllMedia();
    setActiveGroupCall(null);
  }, [sendRoomSignal, teardownAllMedia]);

  const inviteMemberToCall = useCallback(
    async (member: CallParticipantSummary) => {
      const sess = sessionRef.current;
      const me = profileRef.current;
      if (!sess || !me || sess.phase !== "active") return;
      await sendGroupInboxInvite(member.id, {
        kind: "group_invite",
        roomId: sess.roomId,
        conversationKey: sess.conversationKey,
        conversationTitle: sess.conversationTitle,
        callType: sess.callType,
        fromUserId: me.id,
        participant: toParticipantSummary(me),
        participantIds: participantsRef.current.map((p) => p.userId),
        startedAt: sess.startedAt,
        sentAt: new Date().toISOString(),
      });
      toast({ title: `Invited ${member.full_name} to the call.` });
    },
    [toast]
  );

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    const sess = sessionRef.current;
    const me = profileRef.current;
    if (!sess || !me) return;
    const nextMuted = !sess.isMuted;
    if (stream) {
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    setActiveGroupCall((prev) => (prev ? { ...prev, isMuted: nextMuted } : prev));
    setParticipants((prev) =>
      prev.map((p) => (p.userId === me.id ? { ...p, isMuted: nextMuted } : p))
    );
    void sendRoomSignal({
      kind: "group_media_state",
      participant: toParticipantSummary(me),
      muted: nextMuted,
      cameraOff: sess.isCameraOff,
    });
  }, [sendRoomSignal]);

  const toggleCamera = useCallback(async () => {
    const stream = localStreamRef.current;
    const sess = sessionRef.current;
    const me = profileRef.current;
    if (!stream || !sess || !me) return;

    const existingVideoTracks = stream.getVideoTracks();
    const nextOff = !sess.isCameraOff;

    if (existingVideoTracks.length === 0 && !nextOff) {
      // Upgrade audio-only participant to video dynamically
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: sess.facingMode }, width: { ideal: 640 }, height: { ideal: 480 } },
        });
        const newTrack = videoStream.getVideoTracks()[0];
        if (!newTrack) return;
        stream.addTrack(newTrack);
        for (const [remoteId, pc] of peersRef.current.entries()) {
          pc.addTrack(newTrack, stream);
          if (shouldInitiateOffer(me.id, remoteId)) {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            void sendRoomSignal({ kind: "group_offer", toUserId: remoteId, sdp: offer });
          }
        }
        setLocalStream(new MediaStream(stream.getTracks()));
      } catch {
        toast({ title: "Could not turn on camera.", variant: "destructive" });
        return;
      }
    } else {
      existingVideoTracks.forEach((t) => {
        t.enabled = !nextOff;
      });
    }

    setActiveGroupCall((prev) => (prev ? { ...prev, isCameraOff: nextOff, audioOnlyFallback: false } : prev));
    setParticipants((prev) =>
      prev.map((p) => (p.userId === me.id ? { ...p, isCameraOff: nextOff } : p))
    );
    void sendRoomSignal({
      kind: "group_media_state",
      participant: toParticipantSummary(me),
      muted: sess.isMuted,
      cameraOff: nextOff,
    });
  }, [sendRoomSignal, toast]);

  const flipCamera = useCallback(async () => {
    const stream = localStreamRef.current;
    const sess = sessionRef.current;
    if (!stream || !sess || sess.isCameraOff) return;
    const nextFacing = sess.facingMode === "user" ? "environment" : "user";
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: nextFacing }, width: { ideal: 640 }, height: { ideal: 480 } },
      });
      const newTrack = nextStream.getVideoTracks()[0];
      if (!newTrack) return;
      const oldTrack = stream.getVideoTracks()[0];
      if (oldTrack) {
        stream.removeTrack(oldTrack);
        oldTrack.stop();
      }
      stream.addTrack(newTrack);

      // Replace video sender across every active mesh peer connection
      for (const pc of peersRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) {
          await sender.replaceTrack(newTrack);
        }
      }
      setLocalStream(new MediaStream(stream.getTracks()));
      setActiveGroupCall((prev) => (prev ? { ...prev, facingMode: nextFacing } : prev));
    } catch {
      toast({ title: "Could not switch camera on this device.", variant: "destructive" });
    }
  }, [toast]);

  const toggleSpeakerMute = useCallback(() => {
    setActiveGroupCall((prev) => (prev ? { ...prev, isSpeakerMuted: !prev.isSpeakerMuted } : prev));
  }, []);

  const toggleMinimize = useCallback(() => {
    setActiveGroupCall((prev) => (prev ? { ...prev, isMinimized: !prev.isMinimized } : prev));
  }, []);

  const setSpotlightUser = useCallback((userId: string | null) => {
    setActiveGroupCall((prev) =>
      prev
        ? { ...prev, spotlightUserId: prev.spotlightUserId === userId ? null : userId }
        : prev
    );
  }, []);

  const dismissPermissionError = useCallback(() => {
    setActiveGroupCall((prev) => (prev ? { ...prev, permissionError: null } : prev));
  }, []);

  // Subscribe to global lobby announcements and targeted group invites
  useEffect(() => {
    if (!userId) return;
    const unsubscribe = subscribeGroupCallLobby(userId, (signal) => {
      if (signal.kind === "group_room_announce") {
        const room: GroupCallRoomSummary = {
          roomId: signal.roomId,
          conversationKey: signal.conversationKey,
          conversationTitle: signal.conversationTitle,
          callType: signal.callType,
          hostUserId: signal.fromUserId,
          participantIds: signal.participantIds || [signal.fromUserId],
          participants: signal.participants || (signal.participant ? [signal.participant] : []),
          startedAt: signal.startedAt || signal.sentAt,
          updatedAt: signal.sentAt,
        };
        setActiveRooms((prev) => upsertGroupRoomSummary(prev, room));
        return;
      }

      if (signal.kind === "group_room_end") {
        setActiveRooms((prev) => removeGroupRoomSummary(prev, signal.conversationKey, signal.roomId));
        return;
      }

      if (signal.kind === "group_invite") {
        // Ignore if already busy in either a 1:1 call or a group call
        if (
          (activeCallRef.current && isCallBusyPhase(activeCallRef.current.phase)) ||
          (sessionRef.current && isGroupCallBusyPhase(sessionRef.current.phase))
        ) {
          return;
        }
        const fromUser: CallParticipantSummary = signal.participant || {
          id: signal.fromUserId,
          username: "member",
          full_name: "Syroo Member",
          avatar_url: null,
        };
        setActiveGroupCall({
          roomId: signal.roomId,
          conversationKey: signal.conversationKey,
          conversationTitle: signal.conversationTitle,
          callType: signal.callType,
          phase: "incoming_ringing",
          startedAt: signal.startedAt || signal.sentAt,
          isMuted: false,
          isCameraOff: signal.callType !== "video",
          isSpeakerMuted: false,
          facingMode: "user",
          isMinimized: false,
          spotlightUserId: null,
          permissionError: null,
          audioOnlyFallback: false,
          incomingInvite: {
            roomId: signal.roomId,
            conversationKey: signal.conversationKey,
            conversationTitle: signal.conversationTitle,
            callType: signal.callType,
            fromUser,
            participantCount: signal.participantIds?.length ?? 1,
            startedAt: signal.startedAt || signal.sentAt,
          },
          availableMembers: [],
        });

        callAudio.startIncomingRing();
        if (document.visibilityState !== "visible" || !document.hasFocus()) {
          const notif = showAppNotification({
            title: `${signal.conversationTitle} · Group ${signal.callType === "video" ? "Video" : "Voice"} Call`,
            body: `${fromUser.full_name} invited you to join`,
            icon: "/pwa-192x192.png",
            tag: "syroo-group-incoming-call",
            requireInteraction: true,
          });
          if (notif) notificationRef.current = notif;
        }

        if (incomingTimerRef.current) clearTimeout(incomingTimerRef.current);
        incomingTimerRef.current = setTimeout(() => {
          if (sessionRef.current?.phase === "incoming_ringing" && sessionRef.current.roomId === signal.roomId) {
            callAudio.stop();
            closeGroupNotification();
            setActiveGroupCall(null);
          }
        }, INCOMING_RING_TIMEOUT_MS);
      }
    });

    const pruneTimer = setInterval(() => {
      setActiveRooms((prev) => pruneStaleGroupRooms(prev, Date.now()));
    }, STALE_PRUNE_INTERVAL_MS);

    return () => {
      unsubscribe();
      clearInterval(pruneTimer);
    };
  }, [closeGroupNotification, userId]);

  // Cleanup on tab close / logout
  useEffect(() => {
    const handleUnload = () => {
      const sess = sessionRef.current;
      const me = profileRef.current;
      if (sess && me && sess.phase === "active" && transportRef.current) {
        transportRef.current.sendBeaconFallback({
          kind: "group_leave",
          roomId: sess.roomId,
          conversationKey: sess.conversationKey,
          conversationTitle: sess.conversationTitle,
          callType: sess.callType,
          fromUserId: me.id,
          participant: toParticipantSummary(me),
          sentAt: new Date().toISOString(),
        });
      }
    };
    window.addEventListener("beforeunload", handleUnload);
    window.addEventListener("pagehide", handleUnload);
    return () => {
      window.removeEventListener("beforeunload", handleUnload);
      window.removeEventListener("pagehide", handleUnload);
    };
  }, []);

  useEffect(() => {
    if (!userId && sessionRef.current) {
      teardownAllMedia();
      setActiveGroupCall(null);
    }
  }, [userId, teardownAllMedia]);

  return (
    <GroupCallContext.Provider
      value={{
        activeGroupCall,
        participants,
        localStream,
        remoteStreams,
        durationSec,
        activeRooms,
        startGroupCall,
        joinGroupCall,
        acceptGroupInvite,
        declineGroupInvite,
        leaveGroupCall,
        inviteMemberToCall,
        toggleMute,
        toggleCamera,
        flipCamera,
        toggleSpeakerMute,
        toggleMinimize,
        setSpotlightUser,
        dismissPermissionError,
      }}
    >
      {children}
    </GroupCallContext.Provider>
  );
};

export const useGroupCall = () => {
  const ctx = useContext(GroupCallContext);
  if (!ctx) {
    throw new Error("useGroupCall must be used within a GroupCallProvider");
  }
  return ctx;
};
