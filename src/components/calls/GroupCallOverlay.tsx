import { useEffect, useRef, useState } from "react";
import {
  Check,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Pin,
  RefreshCw,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { UserAvatar } from "@/components/chat/UserAvatar";
import { useCall } from "@/contexts/CallContext";
import { useGroupCall } from "@/contexts/GroupCallContext";
import { formatCallDuration } from "@/lib/callLogic";
import { getGroupGridClass } from "@/lib/groupCallLogic";
import type { GroupCallParticipant } from "@/lib/groupCallTypes";

function setAudioSinkSafe(el: HTMLMediaElement | null, sinkId: string) {
  if (!el || !sinkId) return;
  const media = el as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };
  if (typeof media.setSinkId === "function") {
    void media.setSinkId(sinkId).catch(() => {});
  }
}

interface ParticipantTileProps {
  participant: GroupCallParticipant;
  stream: MediaStream | null;
  mirrorLocal: boolean;
  speakerMuted: boolean;
  selectedAudioOutputId: string;
  isSpotlight?: boolean;
  compact?: boolean;
  className?: string;
  onSelectSpotlight: () => void;
}

const ParticipantTile = ({
  participant,
  stream,
  mirrorLocal,
  speakerMuted,
  selectedAudioOutputId,
  isSpotlight = false,
  compact = false,
  className = "",
  onSelectSpotlight,
}: ParticipantTileProps) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasLiveVideo =
    Boolean(stream) &&
    !participant.isCameraOff &&
    (participant.isLocal || participant.connectionState === "connected") &&
    (stream?.getVideoTracks().some((t) => t.readyState === "live" && t.enabled) ?? false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.srcObject !== (hasLiveVideo ? stream : null)) {
      v.srcObject = hasLiveVideo ? stream : null;
    }
    if (hasLiveVideo && stream) {
      void v.play().catch(() => {});
    }
  }, [hasLiveVideo, stream]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a || participant.isLocal) return;
    if (a.srcObject !== stream) {
      a.srcObject = stream;
    }
    a.muted = speakerMuted;
    setAudioSinkSafe(a, selectedAudioOutputId);
    if (stream) {
      void a.play().catch(() => {});
    }
  }, [participant.isLocal, selectedAudioOutputId, speakerMuted, stream]);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelectSpotlight}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelectSpotlight();
        }
      }}
      data-testid={`group-tile-${participant.userId}`}
      className={`group relative overflow-hidden rounded-2xl bg-[#0e0e0e] border transition-colors cursor-pointer select-none flex items-center justify-center ${
        isSpotlight
          ? "border-white/35"
          : "border-white/10 hover:border-white/25"
      } ${className}`}
    >
      {/* Hidden persistent audio track for remote participants */}
      {!participant.isLocal && <audio ref={audioRef} autoPlay playsInline className="hidden" />}

      {/* Video element when camera is on */}
      {hasLiveVideo && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={participant.isLocal || speakerMuted}
          className={`w-full h-full object-cover ${
            participant.isLocal && mirrorLocal ? "-scale-x-100" : ""
          }`}
        />
      )}

      {/* Avatar fallback when camera is off / voice call */}
      {!hasLiveVideo && (
        <div className="flex flex-col items-center justify-center gap-2.5 p-4 text-center">
          <div className="relative">
            <UserAvatar
              name={participant.profile.full_name}
              avatarUrl={participant.profile.avatar_url}
              size={compact ? "md" : "xl"}
            />
            {participant.connectionState === "connecting" && !participant.isLocal && (
              <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-black border border-white/20 flex items-center justify-center">
                <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
              </span>
            )}
          </div>
          {!compact && (
            <div className="min-w-0 max-w-full">
              <p className="text-sm font-semibold text-white truncate">
                {participant.isLocal ? "You" : participant.profile.full_name}
              </p>
              {participant.connectionState === "connecting" && !participant.isLocal && (
                <p className="text-[11px] text-neutral-400 mt-0.5">Connecting…</p>
              )}
              {participant.connectionState === "reconnecting" && !participant.isLocal && (
                <p className="text-[11px] text-amber-300 mt-0.5">Reconnecting…</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Top-right pin / spotlight indicator */}
      {isSpotlight && (
        <div className="absolute top-2.5 right-2.5 px-2 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 flex items-center gap-1 text-[10px] font-medium text-white">
          <Pin className="w-3 h-3" />
          <span>Pinned</span>
        </div>
      )}

      {/* Bottom overlay: name + muted indicator */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
        <div className="px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-md border border-white/10 text-xs font-medium text-white truncate max-w-[80%]">
          {participant.isLocal ? "You" : participant.profile.full_name}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {participant.isCameraOff && hasLiveVideo === false && compact && (
            <span className="w-6 h-6 rounded-full bg-black/65 border border-white/10 flex items-center justify-center text-neutral-300">
              <VideoOff className="w-3 h-3" />
            </span>
          )}
          {participant.isMuted && (
            <span className="w-6 h-6 rounded-full bg-red-500/90 flex items-center justify-center text-white">
              <MicOff className="w-3 h-3" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export const GroupCallOverlay = () => {
  const {
    audioOutputs,
    selectedAudioOutputId,
    supportsSinkSelection,
    selectAudioOutput,
  } = useCall();

  const {
    activeGroupCall,
    participants,
    localStream,
    remoteStreams,
    durationSec,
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
  } = useGroupCall();

  const [showParticipants, setShowParticipants] = useState(false);
  const [showSpeakerMenu, setShowSpeakerMenu] = useState(false);

  if (!activeGroupCall) return null;

  // ── Incoming Group Call Screen ───────────────────────────────────────────────
  if (activeGroupCall.phase === "incoming_ringing" && activeGroupCall.incomingInvite) {
    const invite = activeGroupCall.incomingInvite;
    return (
      <div
        data-testid="group-incoming-call-overlay"
        className="fixed inset-0 z-[110] bg-black/95 backdrop-blur-xl flex flex-col items-center justify-between py-12 px-6 text-white"
      >
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-medium text-neutral-200">
            {invite.callType === "video" ? (
              <Video className="w-3.5 h-3.5" />
            ) : (
              <Phone className="w-3.5 h-3.5" />
            )}
            <span>
              Incoming Group {invite.callType === "video" ? "Video" : "Voice"} Call
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight pt-2">
            {invite.conversationTitle}
          </h2>
          <p className="text-sm text-neutral-400">
            {invite.fromUser.full_name} invited you · {invite.participantCount}{" "}
            {invite.participantCount === 1 ? "person" : "people"} in call
          </p>
        </div>

        <div className="relative flex items-center justify-center">
          <span className="absolute w-36 h-36 rounded-full border border-white/15 animate-ping" />
          <span className="absolute w-28 h-28 rounded-full border border-white/25 animate-pulse" />
          <UserAvatar
            name={invite.fromUser.full_name}
            avatarUrl={invite.fromUser.avatar_url}
            size="xl"
          />
        </div>

        <div className="flex items-center justify-center gap-12 sm:gap-16">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              data-testid="group-decline-call-btn"
              onClick={declineGroupInvite}
              aria-label="Decline group call"
              className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-lg transition-transform active:scale-95"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
            <span className="text-xs text-neutral-300">Decline</span>
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              data-testid="group-accept-call-btn"
              onClick={() => void acceptGroupInvite()}
              aria-label="Join group call"
              className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-lg transition-transform active:scale-95"
            >
              {invite.callType === "video" ? (
                <Video className="w-7 h-7" />
              ) : (
                <Phone className="w-7 h-7" />
              )}
            </button>
            <span className="text-xs text-neutral-300">Join</span>
          </div>
        </div>
      </div>
    );
  }

  // ── Minimized Floating Pill ──────────────────────────────────────────────────
  if (activeGroupCall.isMinimized) {
    return (
      <div
        data-testid="group-call-minimized-bar"
        className="fixed top-4 right-4 z-[110] flex items-center gap-2.5 rounded-2xl bg-[#0e0e0e]/95 backdrop-blur-xl border border-white/15 px-3.5 py-2 text-white shadow-2xl"
      >
        <button
          type="button"
          onClick={toggleMinimize}
          className="flex items-center gap-2.5 min-w-0 text-left"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate max-w-[130px]">
              {activeGroupCall.conversationTitle}
            </p>
            <p className="text-[11px] text-neutral-400 tabular-nums">
              {participants.length} in call · {formatCallDuration(durationSec)}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={toggleMute}
          aria-label={activeGroupCall.isMuted ? "Unmute" : "Mute"}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
            activeGroupCall.isMuted
              ? "bg-white text-black"
              : "bg-white/10 text-white hover:bg-white/20"
          }`}
        >
          {activeGroupCall.isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={toggleMinimize}
          aria-label="Expand group call"
          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => void leaveGroupCall()}
          aria-label="Leave group call"
          className="w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center text-white transition-colors"
        >
          <PhoneOff className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  // ── Full-Screen Active Group Call ────────────────────────────────────────────
  const spotlightParticipant = activeGroupCall.spotlightUserId
    ? participants.find((p) => p.userId === activeGroupCall.spotlightUserId) || null
    : null;
  const gridParticipants = spotlightParticipant
    ? participants.filter((p) => p.userId !== spotlightParticipant.userId)
    : participants;

  const participantIdSet = new Set(participants.map((p) => p.userId));
  const invitableMembers = activeGroupCall.availableMembers.filter(
    (m) => !participantIdSet.has(m.id)
  );

  return (
    <div
      data-testid="group-call-active-overlay"
      className="fixed inset-0 z-[110] bg-black text-white flex flex-col overflow-hidden"
    >
      {/* Top Header */}
      <header className="shrink-0 h-14 px-3.5 sm:px-5 flex items-center justify-between gap-3 border-b border-white/10 bg-[#070707]/95 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={toggleMinimize}
            aria-label="Minimize group call"
            title="Minimize"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-neutral-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold truncate">
                {activeGroupCall.conversationTitle}
              </h2>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-medium text-neutral-200 shrink-0">
                {activeGroupCall.callType === "video" ? "Video" : "Voice"}
              </span>
            </div>
            <p className="text-[11px] text-neutral-400 tabular-nums">
              {participants.length} {participants.length === 1 ? "participant" : "participants"} ·{" "}
              {formatCallDuration(durationSec)}
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="group-participants-toggle-btn"
          onClick={() => setShowParticipants((v) => !v)}
          className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0 ${
            showParticipants
              ? "bg-white text-black border-white"
              : "bg-white/[0.06] border-white/12 text-white hover:bg-white/12"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span className="tabular-nums">{participants.length}</span>
        </button>
      </header>

      {/* Main Content Area: Grid + Optional Participants Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div className="flex-1 flex flex-col min-w-0 p-2.5 sm:p-4 gap-2.5 overflow-hidden">
          {spotlightParticipant ? (
            <>
              <div className="flex-1 min-h-0 grid grid-cols-1">
                <ParticipantTile
                  participant={spotlightParticipant}
                  stream={
                    spotlightParticipant.isLocal
                      ? localStream
                      : remoteStreams[spotlightParticipant.userId] || null
                  }
                  mirrorLocal={activeGroupCall.facingMode === "user"}
                  speakerMuted={activeGroupCall.isSpeakerMuted}
                  selectedAudioOutputId={selectedAudioOutputId}
                  isSpotlight
                  onSelectSpotlight={() => setSpotlightUser(null)}
                />
              </div>
              {gridParticipants.length > 0 && (
                <div className="shrink-0 h-28 sm:h-32 flex items-stretch gap-2 overflow-x-auto pb-0.5">
                  {gridParticipants.map((p) => (
                    <div key={p.userId} className="w-36 sm:w-44 shrink-0 h-full grid">
                      <ParticipantTile
                        participant={p}
                        stream={p.isLocal ? localStream : remoteStreams[p.userId] || null}
                        mirrorLocal={activeGroupCall.facingMode === "user"}
                        speakerMuted={activeGroupCall.isSpeakerMuted}
                        selectedAudioOutputId={selectedAudioOutputId}
                        compact
                        onSelectSpotlight={() => setSpotlightUser(p.userId)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className={`flex-1 min-h-0 grid gap-2.5 sm:gap-3 ${getGroupGridClass(participants.length)}`}>
              {participants.map((p, idx) => (
                <ParticipantTile
                  key={p.userId}
                  participant={p}
                  stream={p.isLocal ? localStream : remoteStreams[p.userId] || null}
                  mirrorLocal={activeGroupCall.facingMode === "user"}
                  speakerMuted={activeGroupCall.isSpeakerMuted}
                  selectedAudioOutputId={selectedAudioOutputId}
                  className={participants.length === 3 && idx === 2 ? "col-span-2" : ""}
                  onSelectSpotlight={() => {
                    if (participants.length > 1) setSpotlightUser(p.userId);
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Participants / Invite Drawer */}
        {showParticipants && (
          <aside className="w-full sm:w-80 absolute inset-0 sm:static z-20 bg-[#0a0a0a] border-l border-white/10 flex flex-col">
            <div className="h-12 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
              <span className="text-sm font-semibold">Participants ({participants.length})</span>
              <button
                type="button"
                onClick={() => setShowParticipants(false)}
                aria-label="Close participants"
                className="h-7 w-7 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              <div className="space-y-1.5">
                {participants.map((p) => (
                  <div
                    key={p.userId}
                    className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar
                        name={p.profile.full_name}
                        avatarUrl={p.profile.avatar_url}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">
                          {p.isLocal ? `${p.profile.full_name} (You)` : p.profile.full_name}
                        </p>
                        <p className="text-[10px] text-neutral-400 truncate">
                          {p.isLocal
                            ? "Host / Connected"
                            : p.connectionState === "connected"
                              ? "Connected"
                              : p.connectionState === "reconnecting"
                                ? "Reconnecting…"
                                : "Connecting…"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 text-neutral-400">
                      {p.isMuted ? (
                        <MicOff className="w-3.5 h-3.5 text-red-400" />
                      ) : (
                        <Mic className="w-3.5 h-3.5" />
                      )}
                      {p.isCameraOff ? (
                        <VideoOff className="w-3.5 h-3.5" />
                      ) : (
                        <Video className="w-3.5 h-3.5 text-white" />
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {invitableMembers.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 px-1">
                    Invite to Call
                  </p>
                  <div className="space-y-1">
                    {invitableMembers.map((member) => (
                      <div
                        key={member.id}
                        className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.05] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            name={member.full_name}
                            avatarUrl={member.avatar_url}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-white truncate">
                              {member.full_name}
                            </p>
                            <p className="text-[10px] text-neutral-400 truncate">
                              @{member.username}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void inviteMemberToCall(member)}
                          className="h-7 px-2.5 rounded-lg bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 inline-flex items-center gap-1 shrink-0"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Invite</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Floating Controls */}
      <footer className="shrink-0 py-4 px-4 border-t border-white/10 bg-[#070707]/95 backdrop-blur-md">
        <div className="max-w-lg mx-auto flex items-center justify-center gap-3 sm:gap-4 relative">
          <button
            type="button"
            data-testid="group-toggle-mute-btn"
            onClick={toggleMute}
            aria-label={activeGroupCall.isMuted ? "Unmute microphone" : "Mute microphone"}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              activeGroupCall.isMuted
                ? "bg-white text-black"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            {activeGroupCall.isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <button
            type="button"
            data-testid="group-toggle-camera-btn"
            onClick={() => void toggleCamera()}
            aria-label={activeGroupCall.isCameraOff ? "Turn on camera" : "Turn off camera"}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
              activeGroupCall.isCameraOff
                ? "bg-white text-black"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            {activeGroupCall.isCameraOff ? (
              <VideoOff className="w-5 h-5" />
            ) : (
              <Video className="w-5 h-5" />
            )}
          </button>

          {!activeGroupCall.isCameraOff && (
            <button
              type="button"
              onClick={() => void flipCamera()}
              aria-label="Switch front/back camera"
              title="Switch camera"
              className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          )}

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
              aria-label={activeGroupCall.isSpeakerMuted ? "Unmute speaker" : "Speaker options"}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                activeGroupCall.isSpeakerMuted
                  ? "bg-white text-black"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              {activeGroupCall.isSpeakerMuted ? (
                <VolumeX className="w-5 h-5" />
              ) : (
                <Volume2 className="w-5 h-5" />
              )}
            </button>

            {showSpeakerMenu && (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 w-56 rounded-xl bg-[#111] border border-white/15 p-1.5 shadow-2xl z-30">
                <button
                  type="button"
                  onClick={() => {
                    toggleSpeakerMute();
                    setShowSpeakerMenu(false);
                  }}
                  className="w-full px-3 py-2 rounded-lg text-left text-xs text-white hover:bg-white/10 flex items-center justify-between"
                >
                  <span>{activeGroupCall.isSpeakerMuted ? "Unmute Audio" : "Mute Audio"}</span>
                  {activeGroupCall.isSpeakerMuted && <VolumeX className="w-3.5 h-3.5" />}
                </button>
                <div className="my-1 border-t border-white/10" />
                {audioOutputs.map((dev) => (
                  <button
                    key={dev.deviceId}
                    type="button"
                    onClick={() => {
                      selectAudioOutput(dev.deviceId);
                      setShowSpeakerMenu(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg text-left text-xs text-neutral-200 hover:bg-white/10 flex items-center justify-between gap-2"
                  >
                    <span className="truncate">{dev.label}</span>
                    {selectedAudioOutputId === dev.deviceId && (
                      <Check className="w-3.5 h-3.5 text-white shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="group-leave-call-btn"
            onClick={() => void leaveGroupCall()}
            aria-label="Leave group call"
            className="h-12 px-5 rounded-full bg-red-500 hover:bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors active:scale-95"
          >
            <PhoneOff className="w-4 h-4" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
