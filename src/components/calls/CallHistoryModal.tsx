import { useEffect, useMemo, useState } from "react";
import {
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { UserAvatar } from "@/components/chat/UserAvatar";
import type { UserProfile } from "@/components/chat/types";
import { useCall } from "@/contexts/CallContext";
import {
  computeCallLogDirection,
  formatCallStatusLabel,
} from "@/lib/callLogic";
import type { CallType } from "@/lib/callTypes";

interface CallHistoryModalProps {
  open: boolean;
  onClose: () => void;
  currentUserId: string;
  profilesMap: Record<string, UserProfile>;
  onlineUserIds: Set<string>;
  onCallUser: (peer: UserProfile, type: CallType) => void;
}

function formatCallTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const timeStr = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === now.toDateString()) {
    return `Today, ${timeStr}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return `Yesterday, ${timeStr}`;
  }
  return `${date.toLocaleDateString([], { month: "short", day: "numeric" })}, ${timeStr}`;
}

export const CallHistoryModal = ({
  open,
  onClose,
  currentUserId,
  profilesMap,
  onlineUserIds,
  onCallUser,
}: CallHistoryModalProps) => {
  const { callLogs, markCallHistoryViewed, removeCallLog, refreshCallLogs } = useCall();
  const [tab, setTab] = useState<"all" | "missed">("all");

  useEffect(() => {
    if (!open) return;
    markCallHistoryViewed();
    void refreshCallLogs();
  }, [open, markCallHistoryViewed, refreshCallLogs]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const filteredLogs = useMemo(() => {
    if (tab === "missed") {
      return callLogs.filter(
        (l) =>
          (l.status === "missed" || l.status === "busy" || l.status === "rejected") &&
          l.callee_id === currentUserId
      );
    }
    return callLogs;
  }, [callLogs, tab, currentUserId]);

  if (!open) return null;

  return (
    <div
      data-testid="call-history-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Call history"
      className="fixed inset-0 z-[99990] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0a0a0a] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[82dvh] animate-message-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div>
            <h2 className="font-syne text-base font-bold text-white leading-tight">Calls</h2>
            <p className="text-xs text-white/45 mt-0.5 tabular-nums">
              {callLogs.length} {callLogs.length === 1 ? "record" : "records"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close call history"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="px-4 pt-3 pb-2 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
            {(
              [
                { id: "all", label: "All Calls" },
                { id: "missed", label: "Missed" },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`h-8 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? "bg-white text-black font-semibold"
                      : "text-white/60 hover:text-white hover:bg-white/[0.06]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-2 pb-3 divide-y divide-white/[0.05]">
          {filteredLogs.length === 0 ? (
            <div className="px-4 py-12 text-center space-y-2">
              <div className="w-11 h-11 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center mx-auto text-white/45">
                <Phone className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-white/75">
                {tab === "missed" ? "No missed calls" : "No calls yet"}
              </p>
              <p className="text-xs text-white/45">
                Open any direct chat to start a voice or video call.
              </p>
            </div>
          ) : (
            filteredLogs.map((log) => {
              const direction = computeCallLogDirection(log, currentUserId);
              const peerId = direction === "outgoing" ? log.callee_id : log.caller_id;
              const peer: UserProfile = profilesMap[peerId] || {
                id: peerId,
                username: "user",
                full_name: "Syroo User",
                email: "",
                avatar_url: null,
                is_admin: false,
                approval_status: "approved",
              };
              const isMissedOrBad =
                log.status === "missed" ||
                log.status === "busy" ||
                log.status === "rejected" ||
                log.status === "failed";
              const isOnline = onlineUserIds.has(peerId);

              return (
                <div
                  key={log.id}
                  className="flex items-center gap-3 px-2.5 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors group"
                >
                  <div className="relative shrink-0">
                    <UserAvatar
                      name={peer.full_name}
                      avatarUrl={peer.avatar_url}
                      size="md"
                    />
                    {isOnline && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#22c55e] ring-2 ring-[#0a0a0a]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm font-semibold truncate ${
                        isMissedOrBad && direction === "incoming" ? "text-red-400" : "text-white"
                      }`}
                    >
                      {peer.full_name}
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5 text-xs text-white/50 truncate">
                      {isMissedOrBad ? (
                        <PhoneMissed className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      ) : direction === "incoming" ? (
                        <PhoneIncoming className="w-3.5 h-3.5 text-[#22c55e] shrink-0" />
                      ) : (
                        <PhoneOutgoing className="w-3.5 h-3.5 text-white/60 shrink-0" />
                      )}
                      <span className="truncate">{formatCallStatusLabel(log, currentUserId)}</span>
                    </div>
                    <p className="text-[11px] text-white/35 mt-0.5 tabular-nums">
                      {formatCallTime(log.started_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCallUser(peer, "voice");
                      }}
                      aria-label={`Voice call ${peer.full_name}`}
                      title="Voice call"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCallUser(peer, "video");
                      }}
                      aria-label={`Video call ${peer.full_name}`}
                      title="Video call"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeCallLog(log.id)}
                      aria-label={`Delete call with ${peer.full_name}`}
                      title="Remove from history"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-white/35 hover:text-red-400 hover:bg-white/10 transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
