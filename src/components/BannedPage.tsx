import { ShieldOff, LogOut, AlertTriangle } from "lucide-react";

interface BannedPageProps {
  userDisplayName: string;
  reason?: string;
  bannedBy?: string;
  onLogout: () => void;
}

const BannedPage = ({ userDisplayName, reason, bannedBy, onLogout }: BannedPageProps) => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-black text-white p-4 relative overflow-hidden">
      <div className="seamless-pattern" />

      <div className="w-full max-w-md relative z-10 text-center">
        <div className="mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl mb-5 bg-[#0a0a0a] border border-red-500/40">
            <ShieldOff className="w-9 h-9 text-red-500" />
          </div>

          <h1 className="text-2xl font-bold text-white mb-2">Access Denied</h1>
          <p className="text-sm text-neutral-400">You have been banned from Syroo</p>
        </div>

        <div className="rounded-2xl p-6 mb-6 text-left bg-[#0a0a0a] border border-white/15">
          <div className="flex items-start gap-3.5">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-neutral-500">Account</p>
                <p className="font-semibold text-white">{userDisplayName}</p>
              </div>

              {bannedBy && (
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-neutral-500">Banned by</p>
                  <p className="font-semibold text-white">{bannedBy}</p>
                </div>
              )}

              {reason && (
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-neutral-500">Reason</p>
                  <p className="font-semibold text-white">{reason}</p>
                </div>
              )}

              <div>
                <p className="text-[11px] uppercase tracking-wider text-neutral-500">Status</p>
                <p className="font-semibold text-red-400">Banned</p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-neutral-500 mb-6">
          If you believe this is a mistake, please contact the Syroo administrator.
        </p>

        <button
          onClick={onLogout}
          className="w-full py-3 rounded-xl font-semibold text-sm bg-white text-black hover:bg-neutral-200 transition-colors flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );
};

export default BannedPage;
