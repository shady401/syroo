import { useState } from "react";
import { Globe, Send, Users, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useSocial } from "@/contexts/SocialContext";
import type { SocialPost } from "@/lib/social/types";
import { SocialAvatar } from "./SocialAvatar";

interface ShareToChatModalProps {
  post: SocialPost;
  onClose: () => void;
}

export function ShareToChatModal({ post, onClose }: ShareToChatModalProps) {
  const { profile } = useAuth();
  const { conversations, profilesList, sharePostToChat } = useSocial();
  const [sendingId, setSendingId] = useState<string | null>(null);

  const handleSend = async (targetId: string | "global") => {
    setSendingId(targetId);
    try {
      await sharePostToChat(post, targetId);
      onClose();
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share to chat"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-[#0c0c10] border border-white/10 rounded-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <h3 className="text-sm font-semibold text-white">Share to Syroo Chat</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="h-8 w-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2 max-h-80 overflow-y-auto flex flex-col gap-1">
          <button
            type="button"
            disabled={Boolean(sendingId)}
            onClick={() => void handleSend("global")}
            className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.06] text-left transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white">
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-white truncate">Global Chat</div>
                <div className="text-[11px] text-white/45">All approved members</div>
              </div>
            </div>
            <Send className="w-4 h-4 text-white/60 shrink-0" />
          </button>

          {conversations.map((conv) => {
            const label =
              conv.type === "group"
                ? conv.name || "Group Chat"
                : profilesList.find(
                    (p) => p.id !== profile?.id && conv.dm_key?.includes(p.id)
                  )?.full_name || "Direct Message";
            const dmUser =
              conv.type === "dm"
                ? profilesList.find((p) => p.id !== profile?.id && conv.dm_key?.includes(p.id))
                : undefined;

            return (
              <button
                key={conv.id}
                type="button"
                disabled={Boolean(sendingId)}
                onClick={() => void handleSend(conv.id)}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.06] text-left transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {dmUser ? (
                    <SocialAvatar profile={dmUser} size="sm" />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white">
                      <Users className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{label}</div>
                    <div className="text-[11px] text-white/45 capitalize">{conv.type}</div>
                  </div>
                </div>
                <Send className="w-4 h-4 text-white/60 shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
