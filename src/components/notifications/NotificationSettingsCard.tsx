import React, { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, CheckCircle2, AlertTriangle } from "lucide-react";
import {
  getNotificationPermission,
  getNotificationsEnabled,
  requestNotificationPermission,
  setNotificationsEnabled,
  showAppNotification,
  type NotificationPermissionState,
} from "@/lib/notifications";

export const NotificationSettingsCard: React.FC = () => {
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const [enabled, setEnabled] = useState<boolean>(() => getNotificationsEnabled());
  const [requesting, setRequesting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    const sync = () => {
      setPermission(getNotificationPermission());
      setEnabled(getNotificationsEnabled());
    };
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  const handleAllow = async () => {
    setRequesting(true);
    setFeedback(null);
    const result = await requestNotificationPermission();
    setPermission(result);
    setRequesting(false);

    if (result === "granted") {
      setEnabled(true);
      setFeedback({ type: "ok", msg: "Notifications enabled for calls and messages." });
      showAppNotification(
        {
          title: "Syroo Notifications Enabled",
          body: "You will be alerted for incoming calls and messages.",
          tag: "syroo-notif-enabled",
        },
        true
      );
    } else if (result === "denied") {
      setFeedback({
        type: "err",
        msg: "Notifications are blocked by your browser. Allow them in site settings to enable alerts.",
      });
    }
  };

  const handleToggleEnabled = () => {
    const next = !enabled;
    setNotificationsEnabled(next);
    setEnabled(next);
    setFeedback({
      type: "ok",
      msg: next
        ? "Notifications resumed."
        : "Notifications paused on this device.",
    });
  };

  const handleSendTest = () => {
    setFeedback(null);
    showAppNotification(
      {
        title: "Syroo Test Notification",
        body: "Notifications are working on this device.",
        tag: "syroo-notif-test",
      },
      true
    );
    setFeedback({ type: "ok", msg: "Test notification sent." });
  };

  const isActive = permission === "granted" && enabled;

  return (
    <div
      data-testid="notification-settings-card"
      className="p-4 sm:p-5 rounded-2xl border border-white/10 bg-[#0a0a0a] space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="w-12 h-12 rounded-2xl border border-white/15 bg-white/[0.06] flex items-center justify-center shrink-0">
          {isActive ? (
            <BellRing className="w-5 h-5 text-white" />
          ) : permission === "denied" || (permission === "granted" && !enabled) ? (
            <BellOff className="w-5 h-5 text-neutral-400" />
          ) : (
            <Bell className="w-5 h-5 text-white" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-white">Push & Browser Alerts</h3>
            {isActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-[11px] font-medium text-white">
                <CheckCircle2 className="w-3 h-3" />
                Allowed
              </span>
            )}
            {permission === "granted" && !enabled && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[11px] font-medium text-neutral-400">
                Paused
              </span>
            )}
            {permission === "denied" && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/30 text-[11px] font-medium text-red-400">
                <AlertTriangle className="w-3 h-3" />
                Blocked
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
            {permission === "unsupported"
              ? "This browser does not support system notifications."
              : permission === "denied"
                ? "Notifications are blocked. Open your browser or app site settings, set Notifications to Allow, then refresh."
                : isActive
                  ? "You will receive alerts for incoming voice/video calls and new messages when Syroo is in the background."
                  : permission === "granted"
                    ? "Browser permission is granted, but alerts are paused inside Syroo on this device."
                    : "Allow notifications to get alerts for incoming voice/video calls and new messages while Syroo is in the background."}
          </p>
        </div>
      </div>

      {permission !== "unsupported" && (
        <div className="flex items-center gap-2.5 flex-wrap pt-1">
          {permission === "default" && (
            <button
              type="button"
              data-testid="settings-allow-notifications-btn"
              onClick={() => void handleAllow()}
              disabled={requesting}
              className="h-9 px-4 rounded-xl bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{requesting ? "Requesting..." : "Allow Notifications"}</span>
            </button>
          )}

          {permission === "granted" && (
            <>
              <button
                type="button"
                data-testid="settings-toggle-notifications-btn"
                onClick={handleToggleEnabled}
                className={`h-9 px-4 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap ${
                  enabled
                    ? "border border-white/15 text-neutral-200 hover:bg-white/10"
                    : "bg-white text-black hover:bg-neutral-200"
                }`}
              >
                {enabled ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                <span>{enabled ? "Pause Alerts" : "Resume Alerts"}</span>
              </button>

              {enabled && (
                <button
                  type="button"
                  data-testid="settings-test-notification-btn"
                  onClick={handleSendTest}
                  className="h-9 px-3.5 rounded-xl border border-white/15 text-xs font-medium text-neutral-300 hover:text-white hover:border-white/30 hover:bg-white/5 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>Send Test</span>
                </button>
              )}
            </>
          )}
        </div>
      )}

      {feedback && (
        <p className={`text-xs ${feedback.type === "ok" ? "text-white" : "text-red-400"}`}>
          {feedback.msg}
        </p>
      )}
    </div>
  );
};
