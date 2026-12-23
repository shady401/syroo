import { Shield, Lock, Eye, Ban } from "lucide-react";
import type {
  PrivacyPreferences,
  ProfileVisibility,
  VisibilityScope,
} from "@/lib/preferences/userPreferences";
import type { UserProfile } from "@/components/chat/types";

interface PrivacyAndSafetyCardProps {
  privacy: PrivacyPreferences;
  blockedProfiles: UserProfile[];
  onChange: (next: PrivacyPreferences) => void;
  onUnblock: (userId: string) => void;
}

const SCOPES: { id: VisibilityScope; label: string }[] = [
  { id: "everyone", label: "Everyone" },
  { id: "followers", label: "Followers" },
  { id: "nobody", label: "Nobody" },
];

export function PrivacyAndSafetyCard({
  privacy,
  blockedProfiles,
  onChange,
  onUnblock,
}: PrivacyAndSafetyCardProps) {
  const update = (patch: Partial<PrivacyPreferences>) => {
    onChange({ ...privacy, ...patch });
  };

  return (
    <div
      data-testid="privacy-settings-card"
      className="p-4 sm:p-5 rounded-2xl border border-white/10 bg-[#0a0a0a] space-y-6"
    >
      {/* Profile Visibility */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Eye className="w-4 h-4 text-neutral-400" />
          Profile Visibility
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(["public", "private"] as ProfileVisibility[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => update({ profileVisibility: mode })}
              className={`h-10 rounded-xl border text-xs font-medium capitalize transition-colors ${
                privacy.profileVisibility === mode
                  ? "bg-white text-black border-white font-semibold"
                  : "bg-black/40 border-white/10 text-neutral-300 hover:border-white/30"
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {/* Message, Call, Last Seen scopes */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <ScopePicker
          label="Who can message"
          value={privacy.whoCanMessage}
          onChange={(whoCanMessage) => update({ whoCanMessage })}
        />
        <ScopePicker
          label="Who can call"
          value={privacy.whoCanCall}
          onChange={(whoCanCall) => update({ whoCanCall })}
        />
        <ScopePicker
          label="Last seen"
          value={privacy.lastSeenVisibility}
          onChange={(lastSeenVisibility) => update({ lastSeenVisibility })}
        />
      </div>

      {/* Toggles */}
      <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07]">
        <ToggleRow
          label="Show online status"
          description="Let members see when you are active."
          checked={privacy.showOnlineStatus}
          onToggle={() => update({ showOnlineStatus: !privacy.showOnlineStatus })}
        />
        <ToggleRow
          label="Send read receipts"
          description="Show blue/seen indicators when you read messages."
          checked={privacy.sendReadReceipts}
          onToggle={() => update({ sendReadReceipts: !privacy.sendReadReceipts })}
        />
        <ToggleRow
          label="Login alerts"
          description="Flag new sign-in activity on your account."
          checked={privacy.loginAlerts}
          onToggle={() => update({ loginAlerts: !privacy.loginAlerts })}
        />
      </div>

      {/* Blocked Users */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Ban className="w-4 h-4 text-neutral-400" />
          Blocked Users ({blockedProfiles.length})
        </div>
        {blockedProfiles.length === 0 ? (
          <p className="text-xs text-neutral-500">You have not blocked anyone.</p>
        ) : (
          <div className="space-y-2">
            {blockedProfiles.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-black/50 border border-white/10"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{p.full_name}</p>
                  <p className="text-[11px] text-neutral-400 truncate">@{p.username}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onUnblock(p.id)}
                  className="px-3 py-1.5 rounded-lg border border-white/15 text-[11px] font-medium text-white hover:bg-white hover:text-black transition-colors shrink-0"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Honest security status notice */}
      <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-start gap-2.5">
        <Lock className="w-4 h-4 text-neutral-400 shrink-0 mt-0.5" />
        <p className="text-[11px] text-neutral-400 leading-relaxed">
          Traffic is encrypted in transit over HTTPS/WSS. Standard server-backed chats are{" "}
          <strong className="text-neutral-200 font-medium">not</strong> end-to-end encrypted; avoid
          sending highly sensitive secrets in shared channels. Use{" "}
          <Shield className="w-3 h-3 inline -mt-0.5 mx-0.5 text-neutral-300" />
          Reports on any profile to alert moderators.
        </p>
      </div>
    </div>
  );
}

function ScopePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: VisibilityScope;
  onChange: (next: VisibilityScope) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-neutral-300">{label}</p>
      <div className="grid grid-cols-3 gap-1">
        {SCOPES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onChange(s.id)}
            className={`h-8 rounded-lg border text-[11px] font-medium transition-colors ${
              value === s.id
                ? "bg-white text-black border-white font-semibold"
                : "bg-black/40 border-white/10 text-neutral-400 hover:text-white hover:border-white/25"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="py-3 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-medium text-white">{label}</p>
        <p className="text-[11px] text-neutral-500 mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onToggle}
        className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
          checked ? "bg-white" : "bg-white/15"
        }`}
      >
        <span
          className={`absolute top-1 left-1 h-4 w-4 rounded-full transition-transform ${
            checked ? "translate-x-5 bg-black" : "translate-x-0 bg-neutral-300"
          }`}
        />
      </button>
    </div>
  );
}
