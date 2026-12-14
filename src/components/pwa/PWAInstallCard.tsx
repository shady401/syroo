import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Monitor,
  Share,
  Smartphone,
  WifiOff,
  X,
} from "lucide-react";
import { useOnlineStatus, usePWAInstall } from "@/contexts/PWAContext";
import { getPlatformInstallSteps, type PwaPlatform } from "@/lib/pwaLogic";

interface PWAInstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  initialPlatform: PwaPlatform;
}

export const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({
  open,
  onClose,
  initialPlatform,
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<PwaPlatform>(initialPlatform);

  if (!open) return null;

  const steps = getPlatformInstallSteps(selectedPlatform);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0a0a0a] p-5 sm:p-6 text-white shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Syroo"
              className="w-10 h-10 rounded-xl border border-white/15 shrink-0"
            />
            <div className="min-w-0">
              <h3 id="pwa-install-guide-title" className="text-base font-semibold text-white">
                Install Syroo App
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Add Syroo to your device for standalone full-screen access.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="w-8 h-8 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Platform Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black border border-white/10">
          {(
            [
              { id: "android", label: "Android", icon: Smartphone },
              { id: "ios", label: "iOS", icon: Share },
              { id: "desktop", label: "Desktop", icon: Monitor },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = selectedPlatform === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedPlatform(item.id)}
                className={`h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                  active ? "bg-white text-black font-semibold" : "text-neutral-400 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Step-by-step Instructions */}
        <ol className="space-y-3">
          {steps.map((step, idx) => (
            <li
              key={step.title}
              className="flex items-start gap-3 rounded-xl border border-white/10 bg-black/70 p-3"
            >
              <span className="w-6 h-6 rounded-full bg-white text-black text-xs font-bold flex items-center justify-center shrink-0 tabular-nums mt-0.5">
                {idx + 1}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">{step.title}</p>
                <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-10 rounded-xl bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors"
        >
          Done
        </button>
      </div>
    </div>
  );
};

interface PWAInstallCardProps {
  testId?: string;
  showDownloadPageLink?: boolean;
}

export const PWAInstallCard: React.FC<PWAInstallCardProps> = ({
  testId = "settings-pwa-install-btn",
  showDownloadPageLink = true,
}) => {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [installing, setInstalling] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleInstallClick = async () => {
    setFeedback(null);
    if (isInstallable) {
      setInstalling(true);
      const outcome = await install();
      setInstalling(false);
      if (outcome === "accepted") {
        setFeedback("Syroo has been installed on your device.");
      } else if (outcome === "unavailable") {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <div className="p-4 sm:p-5 rounded-2xl border border-white/10 bg-[#0a0a0a] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <img
            src="/pwa-192x192.png"
            alt="Syroo App Icon"
            className="w-14 h-14 rounded-2xl border border-white/15 shrink-0"
          />

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-white">Syroo App (PWA)</h3>
              {isInstalled && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-[11px] font-medium text-white">
                  <CheckCircle2 className="w-3 h-3" />
                  Installed
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
              {isInstalled
                ? "Syroo is running as an installed standalone app on this device."
                : "Download Syroo directly to your home screen or desktop for instant full-screen launch and offline asset caching."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap pt-1">
          {!isInstalled && (
            <button
              type="button"
              data-testid={testId}
              onClick={() => void handleInstallClick()}
              disabled={installing}
              className="h-9 px-4 rounded-xl bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {installing
                  ? "Opening install prompt..."
                  : isInstallable
                    ? "Install Syroo App"
                    : "Download / Install App"}
              </span>
            </button>
          )}

          {showDownloadPageLink && (
            <Link
              to="/download"
              className="h-9 px-3.5 rounded-xl border border-white/15 text-xs font-medium text-neutral-300 hover:text-white hover:border-white/30 hover:bg-white/5 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Public Download Page</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {feedback && <p className="text-xs text-white">{feedback}</p>}
      </div>

      <PWAInstallGuideModal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        initialPlatform={platform}
      />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className="fixed bottom-16 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-white/20 bg-[#0a0a0a]/95 px-3 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-md"
    >
      <WifiOff className="w-3.5 h-3.5 text-neutral-300 shrink-0" />
      <span>Offline mode — showing cached app shell</span>
    </div>
  );
};
