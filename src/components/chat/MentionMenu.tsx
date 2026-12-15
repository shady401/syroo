import React from "react";
import { AtSign, Users } from "lucide-react";
import type { MentionCandidate } from "@/lib/chatLogic";
import { UserAvatar } from "./UserAvatar";

interface MentionMenuProps {
  candidates: MentionCandidate[];
  activeIndex: number;
  conversationTitle: string;
  onSelect: (candidate: MentionCandidate) => void;
  onHoverIndex: (index: number) => void;
}

export const MentionMenu: React.FC<MentionMenuProps> = ({
  candidates,
  activeIndex,
  conversationTitle,
  onSelect,
  onHoverIndex,
}) => {
  if (candidates.length === 0) return null;

  return (
    <div
      data-testid="mention-menu"
      role="listbox"
      aria-label="Mention members"
      className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-[9999] w-[calc(100%-24px)] max-w-2xl rounded-2xl overflow-hidden border border-white/15 bg-[#0a0a0a] shadow-2xl"
    >
      <div className="px-3.5 py-2 border-b border-white/10 bg-[#121212] flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-white/80 tracking-widest uppercase">
          <AtSign className="w-3 h-3" />
          <span>Mention in {conversationTitle}</span>
        </span>
        <span className="text-[10px] text-neutral-500 hidden sm:inline">
          ↑↓ to navigate · Enter to select
        </span>
      </div>

      <div className="p-1.5 max-h-60 overflow-y-auto space-y-0.5">
        {candidates.map((item, idx) => {
          const isSelected = idx === activeIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={isSelected}
              data-testid={`mention-option-${item.handle}`}
              onMouseDown={(e) => {
                // Keep focus on the textarea when clicking an option on desktop
                e.preventDefault();
              }}
              onClick={() => onSelect(item)}
              onMouseEnter={() => onHoverIndex(idx)}
              className={`w-full text-left px-3 py-2 rounded-xl flex items-center gap-3 transition-colors ${
                isSelected ? "bg-white/15 text-white" : "text-neutral-200 hover:bg-white/10"
              }`}
            >
              {item.type === "all" ? (
                <div className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
              ) : (
                <div className="relative shrink-0">
                  <UserAvatar name={item.label} avatarUrl={item.avatarUrl} size="xs" className="w-8 h-8" />
                  {item.isOnline && (
                    <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-[#22c55e] ring-2 ring-[#0a0a0a]" />
                  )}
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold text-white truncate">
                    {item.type === "all" ? "@all" : item.label}
                  </span>
                  {item.isAdmin && (
                    <span className="text-[10px] text-neutral-400 shrink-0">· Admin</span>
                  )}
                </div>
                <p className="text-[11px] text-neutral-400 truncate">{item.subtitle}</p>
              </div>

              <span className="font-mono text-[11px] text-neutral-400 shrink-0">
                @{item.handle}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
