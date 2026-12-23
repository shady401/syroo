import { useState } from "react";
import { Flag, X } from "lucide-react";
import { submitUserReport } from "@/lib/safety/safetyStore";
import type { UserProfile } from "@/components/chat/types";

interface ReportUserModalProps {
  reporterId: string;
  target: UserProfile;
  onClose: () => void;
  onSubmitted: () => void;
}

const REPORT_REASONS = [
  "Spam or scam",
  "Harassment or bullying",
  "Impersonation",
  "Inappropriate content",
  "Safety concern",
];

export function ReportUserModal({
  reporterId,
  target,
  onClose,
  onSubmitted,
}: ReportUserModalProps) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitUserReport({
      reporterId,
      targetUserId: target.id,
      targetUsername: target.username,
      reason,
      details,
    });
    if ("error" in res) {
      setError(res.error);
      return;
    }
    onSubmitted();
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Report @${target.username}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0a0a0d] p-5 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-red-400" />
            <h3 className="text-sm font-semibold text-white">Report @{target.username}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="h-8 w-8 rounded-lg hover:bg-white/10 text-white/70 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-neutral-300">Reason</label>
          <div className="flex flex-col gap-1.5">
            {REPORT_REASONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setReason(opt)}
                className={`text-left px-3 py-2 rounded-xl border text-xs transition-colors ${
                  reason === opt
                    ? "bg-white/10 border-white/40 text-white font-medium"
                    : "bg-black/40 border-white/10 text-neutral-400 hover:text-white"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="report-details" className="text-xs font-medium text-neutral-300">
            Details (optional)
          </label>
          <textarea
            id="report-details"
            rows={3}
            maxLength={500}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Share context to help moderators review..."
            className="w-full rounded-xl bg-black border border-white/15 px-3 py-2 text-xs text-white placeholder:text-neutral-600 focus:border-white outline-none resize-none"
          />
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-xl border border-white/15 text-xs text-neutral-300 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-9 px-4 rounded-xl bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition-colors"
          >
            Submit report
          </button>
        </div>
      </form>
    </div>
  );
}
