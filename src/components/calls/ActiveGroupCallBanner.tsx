import { Phone, Video } from "lucide-react";
import { useGroupCall } from "@/contexts/GroupCallContext";
import type { CallParticipantSummary } from "@/lib/callTypes";

interface ActiveGroupCallBannerProps {
  conversationKey: string;
  availableMembers: CallParticipantSummary[];
}

export const ActiveGroupCallBanner = ({
  conversationKey,
  availableMembers,
}: ActiveGroupCallBannerProps) => {
  const { activeRooms, activeGroupCall, joinGroupCall, toggleMinimize } = useGroupCall();
  const room = activeRooms[conversationKey];
  if (!room) return null;

  const isAlreadyInThisRoom =
    activeGroupCall?.phase === "active" && activeGroupCall.roomId === room.roomId;

  return (
    <div
      data-testid="active-group-call-banner"
      className="shrink-0 px-3.5 sm:px-4 py-2 bg-[#0d0d0d] border-b border-white/10 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
        <div className="min-w-0 flex items-center gap-1.5 text-xs text-white truncate">
          {room.callType === "video" ? (
            <Video className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
          ) : (
            <Phone className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
          )}
          <span className="font-semibold truncate">
            {room.callType === "video" ? "Group video call" : "Group voice call"}
          </span>
          <span className="text-neutral-400 shrink-0">
            · {room.participantIds.length} in call
          </span>
        </div>
      </div>

      {isAlreadyInThisRoom ? (
        <button
          type="button"
          onClick={() => {
            if (activeGroupCall.isMinimized) toggleMinimize();
          }}
          className="h-7 px-3 rounded-lg bg-white/15 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors shrink-0"
        >
          Return
        </button>
      ) : (
        <button
          type="button"
          data-testid="join-group-call-banner-btn"
          onClick={() => void joinGroupCall(room, availableMembers)}
          className="h-7 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-semibold transition-colors shrink-0"
        >
          Join
        </button>
      )}
    </div>
  );
};
