import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import type { UserProfile } from "@/components/chat/types";
import type {
  ActiveCallSession,
  AudioOutputDevice,
  CallLogRow,
  CallSignalPayload,
  CallStatus,
  CallType,
} from "@/lib/callTypes";
import {
  canStartCall,
  computeMissedCallCount,
  isCallBusyPhase,
  parseIceServers,
  reduceCallPhase,
} from "@/lib/callLogic";
import { isGlobalGroupCallBusy } from "@/lib/groupCallLogic";
import {
  PeerSignalTransport,
  createCallLog,
  deleteCallLog,
  fetchCallLogs,
  sendCallSignal,
  subscribeCallLogs,
  subscribeCallSignals,
  updateCallLog,
} from "@/lib/callService";
import { callAudio } from "@/lib/callAudio";
import { loadDemoStore } from "@/lib/demoStore";
import {
  closeNotificationsByTag,
  getNotificationPermission,
  getNotificationsEnabled,
  requestNotificationPermission,
  showAppNotification,
} from "@/lib/notifications";
import { useToast } from "@/hooks/use-toast";

const RING_TIMEOUT_MS = 35_000;
const INCOMING_SAFETY_TIMEOUT_MS = 40_000;
const RECONNECT_GRACE_MS = 15_000;
const ENDED_DISPLAY_MS = 1_800;

const lastViewedKey = (userId: string) => `syroo_calls_last_viewed_${userId}`;

interface StartCallOptions {
  conversationId?: string | null;
}

interface CallContextValue {
  activeCall: ActiveCallSession | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  callDurationSec: number;
  callLogs: CallLogRow[];
  missedCallCount: number;
  audioOutputs: AudioOutputDevice[];
  selectedAudioOutputId: string;
  supportsSinkSelection: boolean;
  startCall: (peer: UserProfile, callType: CallType, options?: StartCallOptions) => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => Promise<void>;
  endCall: (reason?: string) => Promise<void>;
  toggleMute: () => void;
  toggleCamera: () => Promise<void>;
  flipCamera: () => Promise<void>;
  toggleSpeakerMute: () => void;
  selectAudioOutput: (deviceId: string) => void;
  toggleMinimize: () => void;
  setMinimized: (minimized: boolean) => void;
  toggleSwapPiP: () => void;
  dismissPermissionError: () => void;
  markCallHistoryViewed: () => void;
  removeCallLog: (id: string) => Promise<void>;
  refreshCallLogs: () => Promise<void>;
  isCallHistoryOpen: boolean;
  setCallHistoryOpen: (open: boolean) => void;
}

const CallContext = createContext<CallContextValue | null>(null);

const ICE_SERVERS = parseIceServers({
  turnUrls: import.meta.env.VITE_TURN_URLS as string | undefined,
  turnUsername: import.meta.env.VITE_TURN_USERNAME as string | undefined,
  turnCredential: import.meta.env.VITE_TURN_CREDENTIAL as string | undefined,
});

function buildPeerProfileFromSignal(signal: CallSignalPayload): UserProfile {
  return {
    id: signal.fromUserId,
    username: signal.caller?.username || "user",
    full_name: signal.caller?.full_name || signal.caller?.username || "Syroo User",
    email: "",
    avatar_url: signal.caller?.avatar_url || null,
    is_admin: Boolean(signal.caller?.is_admin),
    approval_status: "approved",
  };
}

function getPermissionErrorMessage(err: unknown, callType: CallType): string {
  const name = (err as { name?: string })?.name || "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return callType === "video"
      ? "Microphone or camera permission was denied. Allow access in browser settings."
      : "Microphone permission was denied. Allow microphone access in browser settings.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return callType === "video"
      ? "No camera or microphone was detected on this device."
      : "No microphone was detected on this device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Your microphone or camera is already in use by another app.";
  }
  return "Could not access microphone/camera. Please check your device permissions.";
}

export const CallProvider = ({ children }: { children: ReactNode }) => {
  const { profile } = useAuth();
  const { toast } = useToast();
  const userId = profile?.id || "";

  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [callDurationSec, setCallDurationSec] = useState(0);
  const [callLogs, setCallLogs] = useState<CallLogRow[]>([]);
  const [lastViewedAt, setLastViewedAt] = useState<string | null>(null);
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputDevice[]>([]);
  const [selectedAudioOutputId, setSelectedAudioOutputId] = useState<string>("default");
  const [isCallHistoryOpen, setCallHistoryOpen] = useState(false);

  const activeCallRef = useRef<ActiveCallSession | null>(null);
  const profileRef = useRef<UserProfile | null>(profile);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const transportRef = useRef<PeerSignalTransport | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const iceQueueRef = useRef<RTCIceCandidateInit[]>([]);
  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iceRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endedResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const notificationRef = useRef<Notification | null>(null);
  const hasAttemptedIceRestartRef = useRef(false);
  const connectedAtMsRef = useRef<number | null>(null);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const supportsSinkSelection = useMemo(() => {
    if (typeof document === "undefined") return false;
    return typeof (HTMLMediaElement.prototype as unknown as { setSinkId?: unknown }).setSinkId === "function";
  }, []);

  const refreshAudioOutputs = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices
        .filter((d) => d.kind === "audiooutput")
        .map((d, idx) => ({
          deviceId: d.deviceId || `output-${idx}`,
          label: d.label || (idx === 0 ? "Default Speaker" : `Speaker ${idx + 1}`),
        }));
      setAudioOutputs(outputs);
    } catch {
      // ignore
    }
  }, []);

  const refreshCallLogs = useCallback(async () => {
    if (!userId) {
      setCallLogs([]);
      return;
    }
    const rows = await fetchCallLogs(userId);
    setCallLogs(rows);
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setLastViewedAt(null);
      setCallLogs([]);
      return;
    }
    try {
      setLastViewedAt(localStorage.getItem(lastViewedKey(userId)));
    } catch {
      setLastViewedAt(null);
    }
    void refreshCallLogs();
    return subscribeCallLogs(userId, () => {
      void refreshCallLogs();
    });
  }, [userId, refreshCallLogs]);

  const missedCallCount = useMemo(
    () => (userId ? computeMissedCallCount(callLogs, userId, lastViewedAt) : 0),
    [callLogs, userId, lastViewedAt]
  );

  const markCallHistoryViewed = useCallback(() => {
    if (!userId) return;
    const now = new Date().toISOString();
    setLastViewedAt(now);
    try {
      localStorage.setItem(lastViewedKey(userId), now);
    } catch {
      // ignore
    }
  }, [userId]);

  const clearTimers = useCallback(() => {
    if (ringTimerRef.current) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (iceRestartTimerRef.current) {
      clearTimeout(iceRestartTimerRef.current);
      iceRestartTimerRef.current = null;
    }
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }
  }, []);

  const closeNotification = useCallback(() => {
    if (notificationRef.current) {
      try {
        notificationRef.current.close();
      } catch {
        // ignore
      }
      notificationRef.current = null;
    }
    void closeNotificationsByTag("syroo-incoming-call");
  }, []);

  const stopMediaTracks = useCallback(() => {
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
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      remoteStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
  }, []);

  const cleanupPeerConnection = useCallback(() => {
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (transportRef.current) {
      transportRef.current.dispose();
      transportRef.current = null;
    }
    iceQueueRef.current = [];
    hasAttemptedIceRestartRef.current = false;
  }, []);

  const startDurationTimer = useCallback(() => {
    if (durationIntervalRef.current) return;
    if (!connectedAtMsRef.current) {
      connectedAtMsRef.current = Date.now();
    }
    setCallDurationSec(Math.floor((Date.now() - connectedAtMsRef.current) / 1000));
    durationIntervalRef.current = setInterval(() => {
      if (connectedAtMsRef.current) {
        setCallDurationSec(Math.floor((Date.now() - connectedAtMsRef.current) / 1000));
      }
    }, 1000);
  }, []);

  const finalizeCall = useCallback(
    async (
      finalStatus: CallStatus,
      reason: string,
      opts?: { notifyPeer?: boolean; signalKind?: "end" | "reject" | "timeout" }
    ) => {
      const current = activeCallRef.current;
      clearTimers();
      closeNotification();
      callAudio.stop();

      if (finalStatus === "busy") {
        callAudio.playBusy();
      } else if (current && current.phase !== "idle" && current.phase !== "ended") {
        callAudio.playEnded();
      }

      if (current && opts?.notifyPeer !== false && current.peer?.id && profileRef.current) {
        const signal: CallSignalPayload = {
          kind: opts?.signalKind || "end",
          callId: current.callId,
          conversationId: current.conversationId,
          fromUserId: profileRef.current.id,
          toUserId: current.peer.id,
          callType: current.callType,
          sentAt: new Date().toISOString(),
          reason,
        };
        if (transportRef.current) {
          void transportRef.current.send(signal).catch(() => {});
        } else {
          void sendCallSignal(signal).catch(() => {});
        }
      }

      const duration =
        connectedAtMsRef.current !== null
          ? Math.max(0, Math.floor((Date.now() - connectedAtMsRef.current) / 1000))
          : 0;

      cleanupPeerConnection();
      stopMediaTracks();
      connectedAtMsRef.current = null;

      if (current) {
        const endedAt = new Date().toISOString();
        void updateCallLog(current.callId, {
          status: finalStatus,
          ended_at: endedAt,
          duration_seconds: duration,
          ended_reason: reason,
        }).then(() => {
          void refreshCallLogs();
        });

        setActiveCall((prev) =>
          prev && prev.callId === current.callId
            ? { ...prev, phase: "ended", endedReason: reason, isMinimized: false }
            : prev
        );

        if (endedResetTimerRef.current) {
          clearTimeout(endedResetTimerRef.current);
        }
        endedResetTimerRef.current = setTimeout(() => {
          setActiveCall((prev) => (prev?.callId === current.callId ? null : prev));
          setCallDurationSec(0);
        }, ENDED_DISPLAY_MS);
      } else {
        setActiveCall(null);
        setCallDurationSec(0);
      }
    },
    [clearTimers, closeNotification, cleanupPeerConnection, stopMediaTracks, refreshCallLogs]
  );

  const finalizeCallRef = useRef(finalizeCall);
  useEffect(() => {
    finalizeCallRef.current = finalizeCall;
  }, [finalizeCall]);

  const acquireLocalMedia = useCallback(
    async (
      callType: CallType,
      facingMode: "user" | "environment"
    ): Promise<{ stream: MediaStream; audioOnlyFallback: boolean }> => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Media devices API unavailable");
      }

      if (callType === "video") {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
          });
          void refreshAudioOutputs();
          return { stream, audioOnlyFallback: false };
        } catch {
          // Graceful fallback: continue with audio-only if camera denied/unavailable
          const audioStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            video: false,
          });
          void refreshAudioOutputs();
          return { stream: audioStream, audioOnlyFallback: true };
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      void refreshAudioOutputs();
      return { stream, audioOnlyFallback: false };
    },
    [refreshAudioOutputs]
  );

  const flushIceQueue = useCallback(async (pc: RTCPeerConnection) => {
    if (!pc.remoteDescription) return;
    const queued = [...iceQueueRef.current];
    iceQueueRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidates
      }
    }
  }, []);

  const triggerIceRestart = useCallback(async () => {
    const current = activeCallRef.current;
    const pc = pcRef.current;
    const me = profileRef.current;
    if (!current || !pc || !me || current.direction !== "outgoing") return;
    if (pc.signalingState === "closed") return;
    try {
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      const signal: CallSignalPayload = {
        kind: "offer",
        callId: current.callId,
        conversationId: current.conversationId,
        fromUserId: me.id,
        toUserId: current.peer.id,
        callType: current.callType,
        sentAt: new Date().toISOString(),
        sdp: offer,
        isRestart: true,
      };
      await transportRef.current?.send(signal);
    } catch {
      // ignore
    }
  }, []);

  const createPeerConnection = useCallback(
    (callId: string, peerId: string, callType: CallType, conversationId: string | null) => {
      if (pcRef.current) return pcRef.current;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS, iceCandidatePoolSize: 2 });
      pcRef.current = pc;

      const incomingStream = new MediaStream();
      remoteStreamRef.current = incomingStream;
      setRemoteStream(incomingStream);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.onicecandidate = (event) => {
        if (!event.candidate || !profileRef.current) return;
        const payload: CallSignalPayload = {
          kind: "ice_candidate",
          callId,
          conversationId,
          fromUserId: profileRef.current.id,
          toUserId: peerId,
          callType,
          sentAt: new Date().toISOString(),
          candidate: event.candidate.toJSON(),
        };
        void transportRef.current?.send(payload).catch(() => {});
      };

      pc.ontrack = (event) => {
        if (!remoteStreamRef.current) {
          remoteStreamRef.current = new MediaStream();
        }
        const existingTracks = remoteStreamRef.current.getTracks();
        if (!existingTracks.some((t) => t.id === event.track.id)) {
          remoteStreamRef.current.addTrack(event.track);
        }
        // Trigger React state update with a fresh wrapper reference so <video>/<audio> re-attaches
        setRemoteStream(new MediaStream(remoteStreamRef.current.getTracks()));
      };

      const handleConnected = () => {
        if (ringTimerRef.current) {
          clearTimeout(ringTimerRef.current);
          ringTimerRef.current = null;
        }
        if (reconnectTimerRef.current) {
          clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = null;
        }
        if (iceRestartTimerRef.current) {
          clearTimeout(iceRestartTimerRef.current);
          iceRestartTimerRef.current = null;
        }
        hasAttemptedIceRestartRef.current = false;

        const current = activeCallRef.current;
        if (!current || current.callId !== callId) return;
        const wasConnected = current.phase === "connected" || current.phase === "reconnecting";
        const answeredAt = current.answeredAt || new Date().toISOString();

        if (!wasConnected) {
          callAudio.playConnected();
          connectedAtMsRef.current = Date.now();
          void updateCallLog(callId, { status: "accepted", answered_at: answeredAt });
        }
        startDurationTimer();
        setActiveCall((prev) =>
          prev && prev.callId === callId
            ? {
                ...prev,
                phase: reduceCallPhase(prev.phase, prev.phase === "reconnecting" ? "reconnected" : "connected"),
                answeredAt,
              }
            : prev
        );
      };

      const handleDisconnect = () => {
        const current = activeCallRef.current;
        if (!current || current.callId !== callId) return;
        if (current.phase === "ended" || current.phase === "idle") return;

        setActiveCall((prev) =>
          prev && prev.callId === callId
            ? { ...prev, phase: reduceCallPhase(prev.phase, "disconnect") }
            : prev
        );

        if (!iceRestartTimerRef.current && current.direction === "outgoing" && !hasAttemptedIceRestartRef.current) {
          iceRestartTimerRef.current = setTimeout(() => {
            iceRestartTimerRef.current = null;
            hasAttemptedIceRestartRef.current = true;
            void triggerIceRestart();
          }, 1500);
        }

        if (!reconnectTimerRef.current) {
          reconnectTimerRef.current = setTimeout(() => {
            reconnectTimerRef.current = null;
            void finalizeCallRef.current("failed", "Connection lost", {
              notifyPeer: true,
              signalKind: "end",
            });
          }, RECONNECT_GRACE_MS);
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === "connected") {
          handleConnected();
        } else if (state === "disconnected") {
          handleDisconnect();
        } else if (state === "failed") {
          const current = activeCallRef.current;
          if (current?.direction === "outgoing" && !hasAttemptedIceRestartRef.current) {
            hasAttemptedIceRestartRef.current = true;
            void triggerIceRestart();
            handleDisconnect();
          } else {
            void finalizeCallRef.current("failed", "Network connection failed", {
              notifyPeer: true,
              signalKind: "end",
            });
          }
        }
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === "connected" || state === "completed") {
          handleConnected();
        } else if (state === "disconnected") {
          handleDisconnect();
        }
      };

      return pc;
    },
    [startDurationTimer, triggerIceRestart]
  );

  const showIncomingNotification = useCallback((callerName: string, callType: CallType) => {
    if (document.visibilityState === "visible" && document.hasFocus()) return;
    closeNotification();
    const notif = showAppNotification({
      title: `Incoming ${callType === "video" ? "Video" : "Voice"} Call`,
      body: `${callerName} is calling you on Syroo`,
      icon: "/pwa-192x192.png",
      tag: "syroo-incoming-call",
      requireInteraction: true,
    });
    if (notif) notificationRef.current = notif;
  }, [closeNotification]);

  const lookupProfile = useCallback(async (targetId: string, signal: CallSignalPayload): Promise<UserProfile> => {
    if (!isSupabaseConfigured) {
      const store = loadDemoStore();
      const found = store.profiles.find((p) => p.id === targetId);
      if (found) return found;
    } else {
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", targetId)
        .maybeSingle();
      if (data) return data as UserProfile;
    }
    return buildPeerProfileFromSignal(signal);
  }, []);

  const handleIncomingSignal = useCallback(
    async (signal: CallSignalPayload) => {
      const me = profileRef.current;
      if (!me) return;
      const current = activeCallRef.current;

      if (signal.kind === "invite") {
        // Busy check: prevent multiple simultaneous calls (1:1 or group)
        if ((current && isCallBusyPhase(current.phase)) || isGlobalGroupCallBusy()) {
          if (current && current.callId === signal.callId) return;
          void sendCallSignal({
            kind: "busy",
            callId: signal.callId,
            conversationId: signal.conversationId,
            fromUserId: me.id,
            toUserId: signal.fromUserId,
            callType: signal.callType,
            sentAt: new Date().toISOString(),
            reason: "busy",
          }).catch(() => {});
          // Record missed/busy call on our log too
          void createCallLog({
            id: signal.callId,
            conversation_id: signal.conversationId,
            caller_id: signal.fromUserId,
            callee_id: me.id,
            call_type: signal.callType,
            status: "busy",
            started_at: signal.sentAt,
            answered_at: null,
            ended_at: new Date().toISOString(),
            duration_seconds: 0,
            ended_reason: "busy",
          }).then(() => void refreshCallLogs());
          return;
        }

        if (endedResetTimerRef.current) {
          clearTimeout(endedResetTimerRef.current);
          endedResetTimerRef.current = null;
        }

        const peer = await lookupProfile(signal.fromUserId, signal);
        // Re-check busy status after async lookup
        if (activeCallRef.current && isCallBusyPhase(activeCallRef.current.phase)) {
          return;
        }

        const session: ActiveCallSession = {
          callId: signal.callId,
          conversationId: signal.conversationId,
          callType: signal.callType,
          direction: "incoming",
          peer,
          phase: "incoming_ringing",
          startedAt: signal.sentAt,
          answeredAt: null,
          endedReason: null,
          isMuted: false,
          isCameraOff: signal.callType === "voice",
          isSpeakerMuted: false,
          facingMode: "user",
          remoteMuted: false,
          remoteCameraOff: signal.callType === "voice",
          isMinimized: false,
          isSwappedPiP: false,
          permissionError: null,
          audioOnlyFallback: false,
        };
        activeCallRef.current = session;
        setActiveCall(session);
        setCallDurationSec(0);
        callAudio.startIncomingRing();
        showIncomingNotification(peer.full_name, signal.callType);

        // Acknowledge ringing
        void sendCallSignal({
          kind: "ringing",
          callId: signal.callId,
          conversationId: signal.conversationId,
          fromUserId: me.id,
          toUserId: signal.fromUserId,
          callType: signal.callType,
          sentAt: new Date().toISOString(),
        }).catch(() => {});

        // Safety auto-miss timeout if caller disconnects abruptly
        ringTimerRef.current = setTimeout(() => {
          if (
            activeCallRef.current?.callId === signal.callId &&
            activeCallRef.current.phase === "incoming_ringing"
          ) {
            void finalizeCallRef.current("missed", "Missed call", {
              notifyPeer: false,
            });
          }
        }, INCOMING_SAFETY_TIMEOUT_MS);
        return;
      }

      // All subsequent signals must match the active call
      if (!current || current.callId !== signal.callId) return;

      switch (signal.kind) {
        case "ringing": {
          // Confirmed delivered to peer
          break;
        }
        case "busy": {
          toast({ title: `${current.peer.full_name} is busy on another call.` });
          await finalizeCallRef.current("busy", "User busy", { notifyPeer: false });
          break;
        }
        case "reject": {
          toast({ title: `${current.peer.full_name} declined the call.` });
          await finalizeCallRef.current("rejected", "Call declined", { notifyPeer: false });
          break;
        }
        case "timeout": {
          await finalizeCallRef.current("missed", "Missed call", { notifyPeer: false });
          break;
        }
        case "end": {
          await finalizeCallRef.current(
            current.answeredAt ? "ended" : "missed",
            signal.reason || (current.answeredAt ? "Call ended" : "Missed call"),
            { notifyPeer: false }
          );
          break;
        }
        case "accept": {
          if (current.direction !== "outgoing") return;
          callAudio.stop();
          if (ringTimerRef.current) {
            clearTimeout(ringTimerRef.current);
            ringTimerRef.current = null;
          }
          setActiveCall((prev) =>
            prev && prev.callId === current.callId
              ? { ...prev, phase: reduceCallPhase(prev.phase, "accept") }
              : prev
          );
          const pc = createPeerConnection(
            current.callId,
            current.peer.id,
            current.callType,
            current.conversationId
          );
          try {
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: current.callType === "video",
            });
            await pc.setLocalDescription(offer);
            await transportRef.current?.send({
              kind: "offer",
              callId: current.callId,
              conversationId: current.conversationId,
              fromUserId: me.id,
              toUserId: current.peer.id,
              callType: current.callType,
              sentAt: new Date().toISOString(),
              sdp: offer,
            });
            // Sync initial media state
            void transportRef.current?.send({
              kind: "media_state",
              callId: current.callId,
              conversationId: current.conversationId,
              fromUserId: me.id,
              toUserId: current.peer.id,
              callType: current.callType,
              sentAt: new Date().toISOString(),
              muted: current.isMuted,
              cameraOff: current.isCameraOff,
            });
          } catch {
            await finalizeCallRef.current("failed", "Could not establish connection");
          }
          break;
        }
        case "offer": {
          if (!signal.sdp) return;
          const pc = createPeerConnection(
            current.callId,
            current.peer.id,
            current.callType,
            current.conversationId
          );
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            await flushIceQueue(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await transportRef.current?.send({
              kind: "answer",
              callId: current.callId,
              conversationId: current.conversationId,
              fromUserId: me.id,
              toUserId: current.peer.id,
              callType: current.callType,
              sentAt: new Date().toISOString(),
              sdp: answer,
            });
          } catch {
            await finalizeCallRef.current("failed", "Failed to answer call");
          }
          break;
        }
        case "answer": {
          if (!signal.sdp || !pcRef.current) return;
          try {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            await flushIceQueue(pcRef.current);
          } catch {
            // ignore duplicate/out-of-order answers
          }
          break;
        }
        case "ice_candidate": {
          if (!signal.candidate) return;
          const pc = pcRef.current;
          if (!pc || !pc.remoteDescription) {
            iceQueueRef.current.push(signal.candidate);
            return;
          }
          try {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } catch {
            // ignore invalid/stale candidates
          }
          break;
        }
        case "media_state": {
          setActiveCall((prev) =>
            prev && prev.callId === current.callId
              ? {
                  ...prev,
                  remoteMuted:
                    typeof signal.muted === "boolean" ? signal.muted : prev.remoteMuted,
                  remoteCameraOff:
                    typeof signal.cameraOff === "boolean" ? signal.cameraOff : prev.remoteCameraOff,
                }
              : prev
          );
          break;
        }
      }
    },
    [
      createPeerConnection,
      flushIceQueue,
      lookupProfile,
      refreshCallLogs,
      showIncomingNotification,
      toast,
    ]
  );

  // Subscribe to per-user call signaling inbox across the entire app
  useEffect(() => {
    if (!userId) return;
    return subscribeCallSignals(userId, (signal) => {
      void handleIncomingSignal(signal);
    });
  }, [userId, handleIncomingSignal]);

  // Best-effort hangup on tab close / reload so peer doesn't stay stuck
  useEffect(() => {
    const onUnload = () => {
      const current = activeCallRef.current;
      const me = profileRef.current;
      if (!current || !me || !isCallBusyPhase(current.phase)) return;
      transportRef.current?.sendBeaconFallback({
        kind: "end",
        callId: current.callId,
        conversationId: current.conversationId,
        fromUserId: me.id,
        toUserId: current.peer.id,
        callType: current.callType,
        sentAt: new Date().toISOString(),
        reason: "Disconnected",
      });
      stopMediaTracks();
      cleanupPeerConnection();
    };
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("pagehide", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("pagehide", onUnload);
    };
  }, [cleanupPeerConnection, stopMediaTracks]);

  // Clean up on logout
  useEffect(() => {
    if (!userId && activeCallRef.current) {
      clearTimers();
      closeNotification();
      callAudio.stop();
      cleanupPeerConnection();
      stopMediaTracks();
      setActiveCall(null);
      setCallDurationSec(0);
    }
  }, [userId, clearTimers, closeNotification, cleanupPeerConnection, stopMediaTracks]);

  const startCall = useCallback(
    async (peer: UserProfile, callType: CallType, options?: StartCallOptions) => {
      const me = profileRef.current;
      if (!me) {
        toast({ title: "Sign in to place calls.", variant: "destructive" });
        return;
      }
      const guard = canStartCall(activeCallRef.current?.phase || "idle", peer.id, me.id);
      if (!guard.ok) {
        toast({ title: guard.reason || "Cannot place call right now.", variant: "destructive" });
        return;
      }
      if (isGlobalGroupCallBusy()) {
        toast({ title: "Leave your group call before placing a direct call.", variant: "destructive" });
        return;
      }

      if (getNotificationPermission() === "default" && getNotificationsEnabled()) {
        void requestNotificationPermission();
      }

      if (endedResetTimerRef.current) {
        clearTimeout(endedResetTimerRef.current);
        endedResetTimerRef.current = null;
      }

      const callId = crypto.randomUUID();
      const startedAt = new Date().toISOString();
      const conversationId = options?.conversationId ?? null;

      let stream: MediaStream;
      let audioOnlyFallback = false;
      try {
        const res = await acquireLocalMedia(callType, "user");
        stream = res.stream;
        audioOnlyFallback = res.audioOnlyFallback;
        localStreamRef.current = stream;
        setLocalStream(stream);
      } catch (err) {
        const message = getPermissionErrorMessage(err, callType);
        toast({ title: "Cannot start call", description: message, variant: "destructive" });
        return;
      }

      const session: ActiveCallSession = {
        callId,
        conversationId,
        callType,
        direction: "outgoing",
        peer,
        phase: "outgoing_ringing",
        startedAt,
        answeredAt: null,
        endedReason: null,
        isMuted: false,
        isCameraOff: callType === "voice" || audioOnlyFallback,
        isSpeakerMuted: false,
        facingMode: "user",
        remoteMuted: false,
        remoteCameraOff: callType === "voice",
        isMinimized: false,
        isSwappedPiP: false,
        permissionError: audioOnlyFallback
          ? "Camera unavailable — continuing as voice call."
          : null,
        audioOnlyFallback,
      };
      activeCallRef.current = session;
      setActiveCall(session);
      setCallDurationSec(0);
      connectedAtMsRef.current = null;

      transportRef.current = new PeerSignalTransport(peer.id);

      await createCallLog({
        id: callId,
        conversation_id: conversationId,
        caller_id: me.id,
        callee_id: peer.id,
        call_type: callType,
        status: "ringing",
        started_at: startedAt,
        answered_at: null,
        ended_at: null,
        duration_seconds: 0,
        ended_reason: null,
      });
      void refreshCallLogs();

      callAudio.startOutgoingRingback();

      await transportRef.current.send({
        kind: "invite",
        callId,
        conversationId,
        fromUserId: me.id,
        toUserId: peer.id,
        callType,
        sentAt: startedAt,
        caller: {
          id: me.id,
          username: me.username,
          full_name: me.full_name,
          avatar_url: me.avatar_url,
          is_admin: me.is_admin,
        },
      });

      ringTimerRef.current = setTimeout(() => {
        if (
          activeCallRef.current?.callId === callId &&
          activeCallRef.current.phase === "outgoing_ringing"
        ) {
          toast({ title: `${peer.full_name} didn't answer.` });
          void finalizeCallRef.current("missed", "No answer", {
            notifyPeer: true,
            signalKind: "timeout",
          });
        }
      }, RING_TIMEOUT_MS);
    },
    [acquireLocalMedia, refreshCallLogs, toast]
  );

  const acceptCall = useCallback(async () => {
    const current = activeCallRef.current;
    const me = profileRef.current;
    if (!current || !me || current.phase !== "incoming_ringing") return;

    closeNotification();
    callAudio.stop();
    if (ringTimerRef.current) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }

    let stream: MediaStream;
    let audioOnlyFallback = false;
    try {
      const res = await acquireLocalMedia(current.callType, current.facingMode);
      stream = res.stream;
      audioOnlyFallback = res.audioOnlyFallback;
      localStreamRef.current = stream;
      setLocalStream(stream);
    } catch (err) {
      const message = getPermissionErrorMessage(err, current.callType);
      setActiveCall((prev) =>
        prev && prev.callId === current.callId
          ? { ...prev, permissionError: message }
          : prev
      );
      toast({ title: "Permission required", description: message, variant: "destructive" });
      return;
    }

    transportRef.current = new PeerSignalTransport(current.peer.id);
    createPeerConnection(
      current.callId,
      current.peer.id,
      current.callType,
      current.conversationId
    );

    const answeredAt = new Date().toISOString();
    setActiveCall((prev) =>
      prev && prev.callId === current.callId
        ? {
            ...prev,
            phase: "connecting",
            answeredAt,
            audioOnlyFallback,
            isCameraOff: current.callType === "voice" || audioOnlyFallback,
            permissionError: audioOnlyFallback
              ? "Camera unavailable — continuing as voice call."
              : null,
          }
        : prev
    );

    await updateCallLog(current.callId, { status: "accepted", answered_at: answeredAt });
    await transportRef.current.send({
      kind: "accept",
      callId: current.callId,
      conversationId: current.conversationId,
      fromUserId: me.id,
      toUserId: current.peer.id,
      callType: current.callType,
      sentAt: answeredAt,
    });
    void transportRef.current.send({
      kind: "media_state",
      callId: current.callId,
      conversationId: current.conversationId,
      fromUserId: me.id,
      toUserId: current.peer.id,
      callType: current.callType,
      sentAt: new Date().toISOString(),
      muted: false,
      cameraOff: current.callType === "voice" || audioOnlyFallback,
    });
  }, [acquireLocalMedia, closeNotification, createPeerConnection, toast]);

  const rejectCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current || current.phase !== "incoming_ringing") return;
    await finalizeCall("rejected", "Declined", {
      notifyPeer: true,
      signalKind: "reject",
    });
  }, [finalizeCall]);

  const endCall = useCallback(
    async (reason = "Call ended") => {
      const current = activeCallRef.current;
      if (!current) return;
      const status: CallStatus = current.answeredAt ? "ended" : "missed";
      await finalizeCall(status, reason, {
        notifyPeer: true,
        signalKind: "end",
      });
    },
    [finalizeCall]
  );

  const toggleMute = useCallback(() => {
    const current = activeCallRef.current;
    const me = profileRef.current;
    if (!current || !me) return;
    const nextMuted = !current.isMuted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setActiveCall((prev) => (prev ? { ...prev, isMuted: nextMuted } : prev));
    void transportRef.current?.send({
      kind: "media_state",
      callId: current.callId,
      conversationId: current.conversationId,
      fromUserId: me.id,
      toUserId: current.peer.id,
      callType: current.callType,
      sentAt: new Date().toISOString(),
      muted: nextMuted,
      cameraOff: current.isCameraOff,
    });
  }, []);

  const toggleCamera = useCallback(async () => {
    const current = activeCallRef.current;
    const me = profileRef.current;
    if (!current || !me) return;
    const videoTracks = localStreamRef.current?.getVideoTracks() || [];

    if (videoTracks.length === 0) {
      // Allow enabling video mid-call if user originally joined audio-only fallback
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: current.facingMode },
          audio: false,
        });
        const newVideoTrack = camStream.getVideoTracks()[0];
        if (!newVideoTrack) return;
        if (localStreamRef.current) {
          localStreamRef.current.addTrack(newVideoTrack);
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
          const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === "video");
          if (sender) {
            await sender.replaceTrack(newVideoTrack);
          } else {
            pcRef.current?.addTrack(newVideoTrack, localStreamRef.current);
          }
        }
        setActiveCall((prev) =>
          prev ? { ...prev, isCameraOff: false, audioOnlyFallback: false, permissionError: null } : prev
        );
        void transportRef.current?.send({
          kind: "media_state",
          callId: current.callId,
          conversationId: current.conversationId,
          fromUserId: me.id,
          toUserId: current.peer.id,
          callType: current.callType,
          sentAt: new Date().toISOString(),
          muted: current.isMuted,
          cameraOff: false,
        });
      } catch (err) {
        toast({
          title: "Camera unavailable",
          description: getPermissionErrorMessage(err, "video"),
          variant: "destructive",
        });
      }
      return;
    }

    const nextOff = !current.isCameraOff;
    videoTracks.forEach((t) => {
      t.enabled = !nextOff;
    });
    setActiveCall((prev) => (prev ? { ...prev, isCameraOff: nextOff } : prev));
    void transportRef.current?.send({
      kind: "media_state",
      callId: current.callId,
      conversationId: current.conversationId,
      fromUserId: me.id,
      toUserId: current.peer.id,
      callType: current.callType,
      sentAt: new Date().toISOString(),
      muted: current.isMuted,
      cameraOff: nextOff,
    });
  }, [toast]);

  const flipCamera = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current || current.callType !== "video" || !localStreamRef.current) return;
    const nextFacing = current.facingMode === "user" ? "environment" : "user";
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const newTrack = nextStream.getVideoTracks()[0];
      if (!newTrack) return;
      newTrack.enabled = !current.isCameraOff;

      const oldTracks = localStreamRef.current.getVideoTracks();
      oldTracks.forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      localStreamRef.current.addTrack(newTrack);
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));

      const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === "video");
      if (sender) {
        await sender.replaceTrack(newTrack);
      }

      setActiveCall((prev) => (prev ? { ...prev, facingMode: nextFacing } : prev));
    } catch {
      toast({ title: "Could not switch camera on this device." });
    }
  }, [toast]);

  const toggleSpeakerMute = useCallback(() => {
    setActiveCall((prev) => (prev ? { ...prev, isSpeakerMuted: !prev.isSpeakerMuted } : prev));
  }, []);

  const selectAudioOutput = useCallback((deviceId: string) => {
    setSelectedAudioOutputId(deviceId);
    setActiveCall((prev) => (prev ? { ...prev, isSpeakerMuted: false } : prev));
  }, []);

  const toggleMinimize = useCallback(() => {
    setActiveCall((prev) => (prev ? { ...prev, isMinimized: !prev.isMinimized } : prev));
  }, []);

  const setMinimized = useCallback((minimized: boolean) => {
    setActiveCall((prev) => (prev ? { ...prev, isMinimized: minimized } : prev));
  }, []);

  const toggleSwapPiP = useCallback(() => {
    setActiveCall((prev) => (prev ? { ...prev, isSwappedPiP: !prev.isSwappedPiP } : prev));
  }, []);

  const dismissPermissionError = useCallback(() => {
    setActiveCall((prev) => (prev ? { ...prev, permissionError: null } : prev));
  }, []);

  const removeCallLog = useCallback(
    async (id: string) => {
      await deleteCallLog(id);
      await refreshCallLogs();
    },
    [refreshCallLogs]
  );

  return (
    <CallContext.Provider
      value={{
        activeCall,
        localStream,
        remoteStream,
        callDurationSec,
        callLogs,
        missedCallCount,
        audioOutputs,
        selectedAudioOutputId,
        supportsSinkSelection,
        startCall,
        acceptCall,
        rejectCall,
        endCall,
        toggleMute,
        toggleCamera,
        flipCamera,
        toggleSpeakerMute,
        selectAudioOutput,
        toggleMinimize,
        setMinimized,
        toggleSwapPiP,
        dismissPermissionError,
        markCallHistoryViewed,
        removeCallLog,
        refreshCallLogs,
        isCallHistoryOpen,
        setCallHistoryOpen,
      }}
    >
      {children}
    </CallContext.Provider>
  );
};

export const useCall = () => {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error("useCall must be used within a CallProvider");
  }
  return ctx;
};
