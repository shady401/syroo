import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from "lucide-react";
import { UserAvatar } from "@/components/chat/UserAvatar";
import { useCall } from "@/contexts/CallContext";
import { formatCallDuration } from "@/lib/callLogic";

function setAudioSinkSafe(el: HTMLMediaElement | null, sinkId: string) {
  if (!el || !sinkId) return;
  const media = el as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };
  if (typeof media.setSinkId === "function") {
    void media.setSinkId(sinkId).catch(() => {});
  }
}

export const CallOverlay = () => {
  const {
    activeCall,
    localStream,
    remoteStream,
    callDurationSec,
    audioOutputs,
    selectedAudioOutputId,
    supportsSinkSelection,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
    flipCamera,
    toggleSpeakerMute,
    selectAudioOutput,
    toggleMinimize,
    toggleSwapPiP,
    dismissPermissionError,
  } = useCall();

  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const mainVideoRef = useRef<HTMLVideoElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showSpeakerMenu, setShowSpeakerMenu] = useState(false);

  // Always attach remote audio track to the persistent <audio> element so voice works minimized too
  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;
    if (remoteStream && activeCall?.callType === "voice") {
      audioEl.srcObject = remoteStream;
      void audioEl.play().catch(() => {});
    } else if (remoteStream && activeCall?.callType === "video") {
      // Video element plays remote audio when visible; keep audio element populated when minimized
      audioEl.srcObject = activeCall.isMinimized ? remoteStream : null;
      if (activeCall.isMinimized) {
        void audioEl.play().catch(() => {});
      }
    } else {
      audioEl.srcObject = null;
    }
  }, [remoteStream, activeCall?.callType, activeCall?.isMinimized]);

  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (audioEl) {
      audioEl.muted = Boolean(activeCall?.isSpeakerMuted);
      if (supportsSinkSelection && selectedAudioOutputId) {
        setAudioSinkSafe(audioEl, selectedAudioOutputId);
      }
    }
  }, [activeCall?.isSpeakerMuted, selectedAudioOutputId, supportsSinkSelection]);

  // Attach main & PiP video streams depending on swap state
  useEffect(() => {
    if (!activeCall || activeCall.callType !== "video" || activeCall.isMinimized) return;

    const mainStream = activeCall.isSwappedPiP ? localStream : remoteStream;
    const pipStream = activeCall.isSwappedPiP ? remoteStream : localStream;

    if (mainVideoRef.current) {
      mainVideoRef.current.srcObject = mainStream || null;
      mainVideoRef.current.muted = activeCall.isSwappedPiP
        ? true
        : Boolean(activeCall.isSpeakerMuted);
      if (supportsSinkSelection && selectedAudioOutputId && !activeCall.isSwappedPiP) {
        setAudioSinkSafe(mainVideoRef.current, selectedAudioOutputId);
      }
      if (mainStream) {
        void mainVideoRef.current.play().catch(() => {});
      }
    }

    if (pipVideoRef.current) {
      pipVideoRef.current.srcObject = pipStream || null;
      pipVideoRef.current.muted = !activeCall.isSwappedPiP
        ? true
        : Boolean(activeCall.isSpeakerMuted);
      if (pipStream) {
        void pipVideoRef.current.play().catch(() => {});
      }
    }
  }, [
    activeCall,
    localStream,
    remoteStream,
    selectedAudioOutputId,
    supportsSinkSelection,
  ]);

  useEffect(() => {
    if (!activeCall || activeCall.callType !== "video" || activeCall.phase !== "connected") {
      setControlsVisible(true);
    }
  }, [activeCall]);

  useEffect(() => {
    setShowSpeakerMenu(false);
  }, [activeCall?.callId, activeCall?.isMinimized]);

  // Always mount persistent remote audio sink when in a call
  if (!activeCall) {
    return <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />;
  }

  const isVideo = activeCall.callType === "video";
  const isIncoming = activeCall.phase === "incoming_ringing";
  const isOutgoingRinging = activeCall.phase === "outgoing_ringing";
  const isConnecting = activeCall.phase === "connecting";
  const isConnected = activeCall.phase === "connected";
  const isReconnecting = activeCall.phase === "reconnecting";
  const isEnded = activeCall.phase === "ended";

  const statusText = isEnded
    ? activeCall.endedReason || "Call ended"
    : isIncoming
    ? `Incoming ${isVideo ? "video" : "voice"} call`
    : isOutgoingRinging
    ? "Ringing…"
    : isConnecting
    ? "Connecting…"
    : isReconnecting
    ? "Reconnecting…"
    : formatCallDuration(callDurationSec);

  const hasRemoteVideo =
    Boolean(remoteStream?.getVideoTracks().some((t) => t.readyState === "live" && t.enabled)) &&
    !activeCall.remoteCameraOff;
  const hasLocalVideo =
    Boolean(localStream?.getVideoTracks().some((t) => t.readyState === "live" && t.enabled)) &&
    !activeCall.isCameraOff;

  const mainShowsLocal = isVideo && activeCall.isSwappedPiP;
  const mainHasVideo = mainShowsLocal ? hasLocalVideo : hasRemoteVideo;
  const pipHasVideo = mainShowsLocal ? hasRemoteVideo : hasLocalVideo;

  // ── 1. Minimized Floating Bar (keeps call alive while browsing chats/settings) ──
  if (activeCall.isMinimized && !isIncoming && !isEnded) {
    return (
      <>
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
        <div
          data-testid="call-minimized-bar"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[100020] flex items-center gap-2.5 pl-2.5 pr-2 py-2 rounded-full bg-[#0a0a0a]/95 backdrop-blur-xl border border-white/15 shadow-[0_12px_40px_rgba(0,0,0,0.85)] max-w-[calc(100vw-24px)] animate-message-in"
        >
          <button
            type="button"
            onClick={toggleMinimize}
            className="flex items-center gap-2.5 min-w-0 text-left pr-1"
            aria-label="Return to call"
          >
            <div className="relative shrink-0">
              <UserAvatar
                name={activeCall.peer.full_name}
                avatarUrl={activeCall.peer.avatar_url}
                size="sm"
              />
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#0a0a0a] ${
                  isConnected ? "bg-[#22c55e]" : isReconnecting ? "bg-amber-400" : "bg-white animate-pulse"
                }`}
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate max-w-[120px] sm:max-w-[160px]">
                {activeCall.peer.full_name}
              </p>
              <p className="text-[11px] text-white/60 tabular-nums leading-tight">
                {statusText}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-white/10">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={activeCall.isMuted ? "Unmute microphone" : "Mute microphone"}
              className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors ${
                activeCall.isMuted
                  ? "bg-white text-black"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              {activeCall.isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={toggleMinimize}
              aria-label="Expand call"
              className="h-8 w-8 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void endCall("Call ended")}
              aria-label="End call"
              className="h-8 w-8 rounded-full bg-[#ef4444] text-white hover:bg-red-600 flex items-center justify-center transition-colors"
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </>
    );
  }

  // ── 2. Full-Screen Incoming Call UI ─────────────────────────────────────────
  if (isIncoming) {
    return (
      <>
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
        <div
          data-testid="incoming-call-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Incoming ${activeCall.callType} call from ${activeCall.peer.full_name}`}
          className="fixed inset-0 z-[100020] bg-[#030303]/98 backdrop-blur-2xl flex flex-col items-center justify-between px-6 py-12 sm:py-16 select-none animate-message-in"
        >
          {/* Subtle top badge */}
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs font-medium text-white/80">
              {isVideo ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
              <span>Syroo {isVideo ? "Video" : "Voice"} Call</span>
            </div>
          </div>

          {/* Center Caller Identity with Pulsing Rings */}
          <div className="flex flex-col items-center text-center max-w-sm">
            <div className="relative flex items-center justify-center w-44 h-44 mb-6">
              <span className="absolute inset-0 rounded-full border border-white/15 animate-ping [animation-duration:2.4s]" />
              <span className="absolute inset-4 rounded-full border border-white/20 animate-ping [animation-duration:2.4s] [animation-delay:0.5s]" />
              <div className="relative w-28 h-28 rounded-full ring-2 ring-white/25 overflow-hidden shadow-2xl">
                <UserAvatar
                  name={activeCall.peer.full_name}
                  avatarUrl={activeCall.peer.avatar_url}
                  size="xl"
                  className="!w-28 !h-28 !text-3xl"
                />
              </div>
            </div>

            <h2 className="font-syne text-2xl sm:text-3xl font-bold text-white tracking-tight truncate max-w-[90vw]">
              {activeCall.peer.full_name}
            </h2>
            <p className="text-sm text-white/55 mt-1">@{activeCall.peer.username}</p>
            <p className="text-sm text-white/80 mt-3 font-medium">{statusText}…</p>

            {activeCall.permissionError && (
              <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/35 text-xs text-red-200 max-w-xs">
                {activeCall.permissionError}
              </div>
            )}
          </div>

          {/* Bottom Accept / Decline Controls */}
          <div className="flex items-center justify-center gap-12 sm:gap-16 pb-4">
            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                data-testid="reject-call-btn"
                onClick={() => void rejectCall()}
                aria-label="Decline call"
                className="w-16 h-16 rounded-full bg-[#ef4444] hover:bg-red-600 active:scale-95 text-white flex items-center justify-center shadow-[0_8px_30px_rgba(239,68,68,0.4)] transition-all"
              >
                <PhoneOff className="w-7 h-7" />
              </button>
              <span className="text-xs font-medium text-white/70">Decline</span>
            </div>

            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                data-testid="accept-call-btn"
                onClick={() => void acceptCall()}
                aria-label="Accept call"
                className="w-16 h-16 rounded-full bg-[#22c55e] hover:bg-green-500 active:scale-95 text-black flex items-center justify-center shadow-[0_8px_30px_rgba(34,197,94,0.4)] transition-all"
              >
                {isVideo ? <Video className="w-7 h-7" /> : <Phone className="w-7 h-7" />}
              </button>
              <span className="text-xs font-medium text-white/90">Accept</span>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ── 3. Full-Screen Active / Outgoing / Ended Video Call UI ──────────────────
  if (isVideo) {
    return (
      <>
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
        <div
          data-testid="video-call-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Video call with ${activeCall.peer.full_name}`}
          onClick={() => {
            if (isConnected) setControlsVisible((v) => !v);
            setShowSpeakerMenu(false);
          }}
          className="fixed inset-0 z-[100020] bg-black flex flex-col overflow-hidden select-none"
        >
          {/* Main Full-Viewport Video Surface */}
          <video
            ref={mainVideoRef}
            autoPlay
            playsInline
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
              mainShowsLocal && activeCall.facingMode === "user" ? "-scale-x-100" : ""
            } ${mainHasVideo && !isEnded ? "opacity-100" : "opacity-0"}`}
          />

          {/* Fallback Avatar Layer when main video is unavailable / camera off */}
          {(!mainHasVideo || isEnded) && (
            <div className="absolute inset-0 bg-[#050505] flex flex-col items-center justify-center px-6 text-center">
              <div className="relative flex items-center justify-center w-40 h-40 mb-5">
                {(isOutgoingRinging || isConnecting) && (
                  <>
                    <span className="absolute inset-0 rounded-full border border-white/15 animate-ping [animation-duration:2.2s]" />
                    <span className="absolute inset-3 rounded-full border border-white/20 animate-ping [animation-duration:2.2s] [animation-delay:0.5s]" />
                  </>
                )}
                <UserAvatar
                  name={mainShowsLocal ? "You" : activeCall.peer.full_name}
                  avatarUrl={mainShowsLocal ? null : activeCall.peer.avatar_url}
                  size="xl"
                  className="!w-28 !h-28 !text-3xl ring-2 ring-white/20"
                />
              </div>
              <h2 className="font-syne text-2xl font-bold text-white tracking-tight">
                {mainShowsLocal ? "You" : activeCall.peer.full_name}
              </h2>
              <p className="text-sm text-white/60 mt-1.5 tabular-nums">
                {isConnected && !mainShowsLocal && activeCall.remoteCameraOff
                  ? "Camera is off"
                  : statusText}
              </p>
            </div>
          )}

          {/* Subtle vignette gradients for control legibility */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 to-transparent" />

          {/* Top Bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative z-10 flex items-center justify-between gap-3 px-4 sm:px-6 pt-4 sm:pt-5 transition-all duration-200 ${
              controlsVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-4 pointer-events-none"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={toggleMinimize}
                aria-label="Minimize call"
                className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-white flex items-center justify-center transition-colors shrink-0"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <p className="font-syne text-sm sm:text-base font-bold text-white truncate">
                  {activeCall.peer.full_name}
                </p>
                <div className="flex items-center gap-2 text-xs text-white/70 tabular-nums">
                  {isReconnecting && <WifiOff className="w-3 h-3 text-amber-400" />}
                  <span>{statusText}</span>
                  {activeCall.remoteMuted && isConnected && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/50 border border-white/15 text-[10px] text-white/85">
                      <MicOff className="w-2.5 h-2.5" />
                      Muted
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void flipCamera()}
              disabled={activeCall.audioOnlyFallback || isEnded}
              aria-label="Switch front or back camera"
              title="Switch camera"
              className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 backdrop-blur-md text-white flex items-center justify-center transition-colors shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {/* Permission / Audio-Only Warning Banner */}
          {activeCall.permissionError && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 mx-4 mt-3 self-center flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-black/80 backdrop-blur-md border border-white/15 text-xs text-white/90 max-w-md"
            >
              <span className="flex-1">{activeCall.permissionError}</span>
              <button
                type="button"
                onClick={dismissPermissionError}
                aria-label="Dismiss notice"
                className="text-white/60 hover:text-white p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Picture-in-Picture Local/Remote Preview (tap to swap) */}
          {!isEnded && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleSwapPiP();
              }}
              aria-label="Swap main and preview video"
              className="absolute right-4 sm:right-6 bottom-28 sm:bottom-32 z-20 w-[104px] h-[148px] sm:w-[136px] sm:h-[188px] rounded-2xl overflow-hidden bg-[#111] border border-white/25 shadow-2xl active:scale-95 transition-transform"
            >
              <video
                ref={pipVideoRef}
                autoPlay
                playsInline
                className={`w-full h-full object-cover ${
                  !mainShowsLocal && activeCall.facingMode === "user" ? "-scale-x-100" : ""
                } ${pipHasVideo ? "opacity-100" : "opacity-0"}`}
              />
              {!pipHasVideo && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f0f0f] text-white/60 gap-1.5">
                  <VideoOff className="w-5 h-5" />
                  <span className="text-[10px] font-medium">
                    {mainShowsLocal ? "Remote off" : "Cam off"}
                  </span>
                </div>
              )}
              <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-medium text-white/85">
                {mainShowsLocal ? activeCall.peer.full_name.split(" ")[0] : "You"}
              </span>
            </button>
          )}

          {/* Bottom Floating Control Dock */}
          {!isEnded && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`relative z-20 mt-auto pb-7 sm:pb-9 px-4 flex justify-center transition-all duration-200 ${
                controlsVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6 pointer-events-none"
              }`}
            >
              <div className="relative flex items-center gap-2.5 sm:gap-3.5 px-4 py-3 rounded-full bg-[#0a0a0a]/85 backdrop-blur-xl border border-white/15 shadow-2xl">
                <button
                  type="button"
                  onClick={() => void flipCamera()}
                  disabled={activeCall.audioOnlyFallback}
                  aria-label="Flip camera"
                  className="h-12 w-12 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white flex items-center justify-center transition-colors"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  data-testid="toggle-camera-btn"
                  onClick={() => void toggleCamera()}
                  aria-label={activeCall.isCameraOff ? "Turn camera on" : "Turn camera off"}
                  className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                    activeCall.isCameraOff
                      ? "bg-white text-black"
                      : "bg-white/10 hover:bg-white/20 text-white"
                  }`}
                >
                  {activeCall.isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>

                <button
                  type="button"
                  data-testid="toggle-mute-btn"
                  onClick={toggleMute}
                  aria-label={activeCall.isMuted ? "Unmute microphone" : "Mute microphone"}
                  className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                    activeCall.isMuted
                      ? "bg-white text-black"
                      : "bg-white/10 hover:bg-white/20 text-white"
                  }`}
                >
                  {activeCall.isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (supportsSinkSelection && audioOutputs.length > 1) {
                        setShowSpeakerMenu((v) => !v);
                      } else {
                        toggleSpeakerMute();
                      }
                    }}
                    aria-label={activeCall.isSpeakerMuted ? "Unmute speaker" : "Speaker controls"}
                    className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                      activeCall.isSpeakerMuted
                        ? "bg-white text-black"
                        : "bg-white/10 hover:bg-white/20 text-white"
                    }`}
                  >
                    {activeCall.isSpeakerMuted ? (
                      <VolumeX className="w-5 h-5" />
                    ) : (
                      <Volume2 className="w-5 h-5" />
                    )}
                  </button>

                  {showSpeakerMenu && (
                    <div className="absolute bottom-full right-0 mb-3 w-56 rounded-2xl bg-[#0a0a0a] border border-white/15 shadow-2xl overflow-hidden py-1">
                      <p className="px-3 py-1.5 text-[10px] uppercase tracking-wider text-white/45 font-semibold">
                        Audio Output
                      </p>
                      {audioOutputs.map((dev) => (
                        <button
                          key={dev.deviceId}
                          type="button"
                          onClick={() => {
                            selectAudioOutput(dev.deviceId);
                            setShowSpeakerMenu(false);
                          }}
                          className="w-full px-3 py-2 text-left text-xs text-white hover:bg-white/10 flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{dev.label}</span>
                          {selectedAudioOutputId === dev.deviceId && (
                            <Check className="w-3.5 h-3.5 text-white shrink-0" />
                          )}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          toggleSpeakerMute();
                          setShowSpeakerMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs text-white/75 hover:bg-white/10 border-t border-white/10"
                      >
                        {activeCall.isSpeakerMuted ? "Unmute Speaker" : "Mute Speaker"}
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="end-call-btn"
                  onClick={() => void endCall("Call ended")}
                  aria-label="End call"
                  className="h-12 w-14 rounded-full bg-[#ef4444] hover:bg-red-600 active:scale-95 text-white flex items-center justify-center shadow-[0_6px_24px_rgba(239,68,68,0.45)] transition-all"
                >
                  <PhoneOff className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </>
    );
  }

  // ── 4. Full-Screen Active / Outgoing / Ended Voice Call UI ──────────────────
  return (
    <>
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <div
        data-testid="voice-call-overlay"
        role="dialog"
        aria-modal="true"
        aria-label={`Voice call with ${activeCall.peer.full_name}`}
        onClick={() => setShowSpeakerMenu(false)}
        className="fixed inset-0 z-[100020] bg-[#040404]/98 backdrop-blur-2xl flex flex-col items-center justify-between px-6 py-8 sm:py-12 select-none animate-message-in"
      >
        {/* Top Bar */}
        <div className="w-full max-w-lg flex items-center justify-between">
          <button
            type="button"
            onClick={toggleMinimize}
            disabled={isEnded}
            aria-label="Minimize call"
            className="h-10 w-10 rounded-full bg-white/[0.08] hover:bg-white/15 disabled:opacity-40 text-white flex items-center justify-center transition-colors"
          >
            <Minimize2 className="w-4 h-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-medium text-white/75">
            {isReconnecting ? (
              <WifiOff className="w-3 h-3 text-amber-400" />
            ) : (
              <Phone className="w-3 h-3" />
            )}
            <span>{isReconnecting ? "Reconnecting" : "Syroo Voice"}</span>
          </div>

          <div className="w-10" aria-hidden="true" />
        </div>

        {/* Center Peer Identity & Live Timer */}
        <div className="flex flex-col items-center text-center">
          <div className="relative flex items-center justify-center w-48 h-48 mb-6">
            {(isOutgoingRinging || isConnecting) && (
              <>
                <span className="absolute inset-0 rounded-full border border-white/15 animate-ping [animation-duration:2.3s]" />
                <span className="absolute inset-4 rounded-full border border-white/20 animate-ping [animation-duration:2.3s] [animation-delay:0.55s]" />
              </>
            )}
            {isConnected && (
              <span className="absolute inset-6 rounded-full border border-[#22c55e]/35 animate-pulse" />
            )}
            <div className="relative w-32 h-32 rounded-full ring-2 ring-white/20 overflow-hidden shadow-2xl">
              <UserAvatar
                name={activeCall.peer.full_name}
                avatarUrl={activeCall.peer.avatar_url}
                size="xl"
                className="!w-32 !h-32 !text-4xl"
              />
            </div>
          </div>

          <h2 className="font-syne text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {activeCall.peer.full_name}
          </h2>
          <p className="text-sm text-white/50 mt-1">@{activeCall.peer.username}</p>

          <p
            data-testid="call-status-text"
            className={`mt-4 text-lg font-medium tabular-nums ${
              isEnded
                ? "text-white/55"
                : isReconnecting
                ? "text-amber-300"
                : isConnected
                ? "text-white"
                : "text-white/75"
            }`}
          >
            {statusText}
          </p>

          {activeCall.remoteMuted && isConnected && (
            <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] border border-white/10 text-xs text-white/75">
              <MicOff className="w-3.5 h-3.5" />
              <span>{activeCall.peer.full_name.split(" ")[0]} is muted</span>
            </div>
          )}

          {activeCall.permissionError && (
            <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-white/[0.07] border border-white/15 text-xs text-white/85 max-w-xs">
              {activeCall.permissionError}
            </div>
          )}
        </div>

        {/* Bottom Dock */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative flex items-center gap-5 sm:gap-7 pb-4"
        >
          {/* Speaker Control */}
          <div className="flex flex-col items-center gap-2 relative">
            <button
              type="button"
              data-testid="toggle-speaker-btn"
              onClick={() => {
                if (supportsSinkSelection && audioOutputs.length > 1) {
                  setShowSpeakerMenu((v) => !v);
                } else {
                  toggleSpeakerMute();
                }
              }}
              disabled={isEnded}
              aria-label={activeCall.isSpeakerMuted ? "Unmute speaker" : "Speaker controls"}
              className={`h-14 w-14 rounded-full flex items-center justify-center transition-colors disabled:opacity-40 ${
                activeCall.isSpeakerMuted
                  ? "bg-white text-black"
                  : "bg-white/10 hover:bg-white/20 text-white"
              }`}
            >
              {activeCall.isSpeakerMuted ? (
                <VolumeX className="w-6 h-6" />
              ) : (
                <Volume2 className="w-6 h-6" />
              )}
            </button>
            <span className="text-[11px] text-white/60 inline-flex items-center gap-0.5">
              {activeCall.isSpeakerMuted ? "Muted" : "Speaker"}
              {supportsSinkSelection && audioOutputs.length > 1 && (
                <ChevronDown className="w-3 h-3" />
              )}
            </span>

            {showSpeakerMenu && (
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-56 rounded-2xl bg-[#0a0a0a] border border-white/15 shadow-2xl overflow-hidden py-1 z-30">
                <p className="px-3 py-1.5 text-[10px] uppercase tracking-wider text-white/45 font-semibold">
                  Audio Output
                </p>
                {audioOutputs.map((dev) => (
                  <button
                    key={dev.deviceId}
                    type="button"
                    onClick={() => {
                      selectAudioOutput(dev.deviceId);
                      setShowSpeakerMenu(false);
                    }}
                    className="w-full px-3 py-2 text-left text-xs text-white hover:bg-white/10 flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{dev.label}</span>
                    {selectedAudioOutputId === dev.deviceId && (
                      <Check className="w-3.5 h-3.5 text-white shrink-0" />
                    )}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    toggleSpeakerMute();
                    setShowSpeakerMenu(false);
                  }}
                  className="w-full px-3 py-2 text-left text-xs text-white/75 hover:bg-white/10 border-t border-white/10"
                >
                  {activeCall.isSpeakerMuted ? "Unmute Speaker" : "Mute Speaker"}
                </button>
              </div>
            )}
          </div>

          {/* Mute Control */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              data-testid="toggle-mute-btn"
              onClick={toggleMute}
              disabled={isEnded}
              aria-label={activeCall.isMuted ? "Unmute microphone" : "Mute microphone"}
              className={`h-14 w-14 rounded-full flex items-center justify-center transition-colors disabled:opacity-40 ${
                activeCall.isMuted
                  ? "bg-white text-black"
                  : "bg-white/10 hover:bg-white/20 text-white"
              }`}
            >
              {activeCall.isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>
            <span className="text-[11px] text-white/60">
              {activeCall.isMuted ? "Unmute" : "Mute"}
            </span>
          </div>

          {/* End Call */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              data-testid="end-call-btn"
              onClick={() => void endCall("Call ended")}
              disabled={isEnded}
              aria-label="End call"
              className="h-14 w-16 rounded-full bg-[#ef4444] hover:bg-red-600 active:scale-95 disabled:opacity-40 text-white flex items-center justify-center shadow-[0_8px_28px_rgba(239,68,68,0.4)] transition-all"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
            <span className="text-[11px] text-white/60">End</span>
          </div>
        </div>
      </div>
    </>
  );
};
