import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  LogIn,
  MessageSquare,
  Monitor,
  Share,
  Smartphone,
  Wifi,
  Zap,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { usePWAInstall } from "@/contexts/PWAContext";
import { getPlatformInstallSteps, type PwaPlatform } from "@/lib/pwaLogic";
import { PWAInstallGuideModal } from "@/components/pwa/PWAInstallCard";

const DownloadPage = () => {
  const { user, profile } = useAuth();
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [activePlatform, setActivePlatform] = useState<PwaPlatform>(platform);
  const [installing, setInstalling] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const steps = getPlatformInstallSteps(activePlatform);
  const isSignedIn = Boolean(user && profile);

  const handlePrimaryInstall = async () => {
    setStatusMessage(null);
    if (isInstallable) {
      setInstalling(true);
      const outcome = await install();
      setInstalling(false);
      if (outcome === "accepted") {
        setStatusMessage("Syroo has been installed on your device.");
      } else if (outcome === "unavailable") {
        setShowGuideModal(true);
      }
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <div className="min-h-[100dvh] w-full bg-black text-white flex flex-col relative overflow-x-hidden">
      <div className="seamless-pattern" />

      {/* Top Public Navigation Bar */}
      <header className="sticky top-0 z-30 h-14 shrink-0 border-b border-white/10 bg-[#050505]/95 backdrop-blur-md">
        <div className="max-w-4xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/syroo-logo.svg" alt="Syroo" className="w-7 h-7 rounded-lg shrink-0" />
            <span className="font-syne text-sm font-bold tracking-tight text-white">Syroo</span>
            <span className="text-neutral-600 select-none" aria-hidden="true">/</span>
            <span className="text-xs sm:text-sm font-medium text-neutral-300 truncate">
              Download App
            </span>
          </div>

          <Link
            to={isSignedIn ? "/" : "/auth"}
            className="h-9 px-3.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {isSignedIn ? (
              <>
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Open Chat</span>
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </>
            )}
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-14 space-y-8">
        {/* Hero Install Card */}
        <section className="rounded-3xl border border-white/15 bg-[#0a0a0a]/95 p-6 sm:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <img
              src="/pwa-192x192.png"
              alt="Syroo App Icon"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-white/15 shrink-0"
            />
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-syne text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  Install Syroo on your device
                </h1>
              </div>
              <p className="text-sm text-neutral-400 max-w-xl leading-relaxed">
                Install the Syroo Progressive Web App directly from your browser — no app store
                required and no login needed to download.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {isInstalled ? (
              <div
                data-testid="download-pwa-installed-badge"
                className="h-11 px-5 rounded-xl bg-white/10 border border-white/20 text-sm font-semibold text-white inline-flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Syroo is installed on this device</span>
              </div>
            ) : (
              <button
                type="button"
                data-testid="download-pwa-install-btn"
                onClick={() => void handlePrimaryInstall()}
                disabled={installing}
                className="h-11 px-5 rounded-xl bg-white text-black text-sm font-semibold hover:bg-neutral-200 disabled:opacity-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>
                  {installing
                    ? "Opening install prompt..."
                    : isInstallable
                      ? "Install Syroo App"
                      : "Download & Install Syroo"}
                </span>
              </button>
            )}

            <Link
              to={isSignedIn ? "/settings" : "/auth"}
              className="h-11 px-4 rounded-xl border border-white/15 text-sm font-medium text-neutral-300 hover:text-white hover:border-white/30 hover:bg-white/5 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <span>{isSignedIn ? "Account Settings" : "Sign In or Create Account"}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {statusMessage && (
            <p className="text-xs text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{statusMessage}</span>
            </p>
          )}

          {/* Compact Value Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10">
            <div className="rounded-xl bg-black/70 border border-white/10 p-3.5 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Smartphone className="w-3.5 h-3.5 text-neutral-300" />
                <span>Standalone Window</span>
              </div>
              <p className="text-xs text-neutral-400">
                Launches full-screen from your home screen or desktop dock without browser bars.
              </p>
            </div>
            <div className="rounded-xl bg-black/70 border border-white/10 p-3.5 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Zap className="w-3.5 h-3.5 text-neutral-300" />
                <span>Instant Updates</span>
              </div>
              <p className="text-xs text-neutral-400">
                Always stays up to date automatically via the background service worker.
              </p>
            </div>
            <div className="rounded-xl bg-black/70 border border-white/10 p-3.5 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Wifi className="w-3.5 h-3.5 text-neutral-300" />
                <span>Offline Shell Ready</span>
              </div>
              <p className="text-xs text-neutral-400">
                Core app assets are cached locally for fast loads even on flaky mobile networks.
              </p>
            </div>
          </div>
        </section>

        {/* Device Installation Steps */}
        <section className="rounded-3xl border border-white/10 bg-[#0a0a0a]/90 p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-white">How to install by device</h2>
              <p className="text-xs text-neutral-400 mt-1">
                If your browser does not show the automatic install popup, follow these 3 quick steps.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black border border-white/10 w-full sm:w-auto">
              {(
                [
                  { id: "android", label: "Android", icon: Smartphone },
                  { id: "ios", label: "iOS", icon: Share },
                  { id: "desktop", label: "Desktop", icon: Monitor },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = activePlatform === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivePlatform(item.id)}
                    className={`h-9 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                      active
                        ? "bg-white text-black font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {steps.map((step, idx) => (
              <li
                key={step.title}
                className="rounded-2xl border border-white/10 bg-black/70 p-4 space-y-2"
              >
                <span className="w-7 h-7 rounded-full bg-white text-black text-xs font-bold inline-flex items-center justify-center tabular-nums">
                  {idx + 1}
                </span>
                <h3 className="text-sm font-semibold text-white">{step.title}</h3>
                <p className="text-xs text-neutral-400 leading-relaxed">{step.detail}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <PWAInstallGuideModal
        open={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        initialPlatform={activePlatform}
      />
    </div>
  );
};

export default DownloadPage;
