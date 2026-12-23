import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, X } from "lucide-react";
import type { UserProfile } from "@/components/chat/types";

interface ProfileQrModalProps {
  profile: UserProfile;
  onClose: () => void;
}

export function ProfileQrModal({ profile, onClose }: ProfileQrModalProps) {
  const [copied, setCopied] = useState(false);
  const profileUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/profile/${encodeURIComponent(profile.username)}`
      : `https://syroo.app/profile/${encodeURIComponent(profile.username)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profileUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback unavailable
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`QR code for @${profile.username}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs rounded-2xl border border-white/15 bg-[#0a0a0d] p-5 flex flex-col items-center gap-4 text-center"
      >
        <div className="w-full flex items-center justify-between">
          <span className="text-sm font-semibold text-white">Share profile</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR dialog"
            className="h-8 w-8 rounded-lg hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-white shadow-xl">
          <QRCodeSVG
            value={profileUrl}
            size={188}
            bgColor="#ffffff"
            fgColor="#000000"
            level="M"
          />
        </div>

        <div className="space-y-0.5">
          <p className="font-syne text-base font-bold text-white">{profile.full_name}</p>
          <p className="text-xs text-white/55">@{profile.username}</p>
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="w-full h-10 rounded-xl bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors inline-flex items-center justify-center gap-1.5"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? "Link copied" : "Copy profile link"}</span>
        </button>
      </div>
    </div>
  );
}
