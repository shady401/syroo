import { useState } from "react";
import { Clock, ShieldAlert, LogOut, RefreshCw } from "lucide-react";
import type { UserProfile } from "@/components/chat/types";

interface PendingApprovalPageProps {
  profile: UserProfile;
  onRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
}

const PendingApprovalPage = ({
  profile,
  onRefresh,
  onLogout,
}: PendingApprovalPageProps) => {
  const [refreshing, setRefreshing] = useState(false);
  const isRejected = profile.approval_status === "rejected";

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-black text-white flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="seamless-pattern" />

      <div className="w-full max-w-[420px] relative z-10">
        <div className="flex flex-col items-center text-center mb-8">
          <img
            src="/syroo-logo-full.svg"
            alt="Syroo"
            className="h-11 w-auto select-none"
            draggable={false}
          />
        </div>

        <div className="bg-[#0a0a0a] border border-white/15 rounded-2xl p-6 sm:p-7 space-y-6">
          <div className="flex flex-col items-center text-center">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center border mb-4 ${
                isRejected
                  ? "bg-red-500/10 border-red-500/30 text-red-400"
                  : "bg-white/[0.06] border-white/15 text-white"
              }`}
            >
              {isRejected ? (
                <ShieldAlert className="w-6 h-6" />
              ) : (
                <Clock className="w-6 h-6" />
              )}
            </div>

            <h1 className="text-xl font-semibold tracking-tight text-white">
              {isRejected ? "Account Not Approved" : "Waiting for Admin Approval"}
            </h1>
            <p className="text-sm text-neutral-400 mt-2 leading-relaxed">
              {isRejected
                ? "Your registration request was declined by the Syroo administrator."
                : "Your account has been submitted. Once the Syroo admin approves your request, chat access will unlock automatically."}
            </p>
          </div>

          <div className="rounded-xl bg-black border border-white/10 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-neutral-500">Display Name</span>
              <span className="font-medium text-white truncate">{profile.full_name}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-neutral-500">Username</span>
              <span className="font-medium text-white truncate">@{profile.username}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-neutral-500">Email</span>
              <span className="font-medium text-neutral-300 truncate">{profile.email}</span>
            </div>
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
              <span className="text-neutral-500">Status</span>
              <span
                className={`font-semibold ${
                  isRejected ? "text-red-400" : "text-amber-400"
                }`}
              >
                {isRejected ? "Rejected" : "Pending approval"}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            {!isRejected && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="flex-1 py-2.5 px-4 rounded-xl bg-white text-black font-semibold text-sm hover:bg-neutral-200 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
                <span>{refreshing ? "Checking..." : "Check Status"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className={`${
                isRejected ? "w-full bg-white text-black hover:bg-neutral-200" : "sm:w-auto bg-white/5 text-neutral-300 hover:text-white hover:bg-white/10 border border-white/15"
              } py-2.5 px-4 rounded-xl font-semibold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap`}
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PendingApprovalPage;
