import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, Copy, Download, Play } from "lucide-react";

const VIDEO_PATH = "/syroo-ad.mp4";

export default function Promo() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${VIDEO_PATH}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in some embedded contexts
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-black text-white flex flex-col">
      <header className="sticky top-0 z-30 h-14 border-b border-white/10 bg-[#050505]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/syroo-logo.svg" alt="Syroo" className="w-7 h-7 rounded-lg shrink-0" />
            <span className="font-syne text-sm font-bold tracking-tight text-white">Syroo</span>
            <span className="text-neutral-600 select-none" aria-hidden="true">/</span>
            <span className="text-xs sm:text-sm font-medium text-neutral-300 truncate">
              Promo Video
            </span>
          </div>

          <Link
            to="/"
            className="h-9 px-3.5 rounded-lg bg-white/[0.08] border border-white/15 text-xs font-medium text-white hover:bg-white/15 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Syroo</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-syne text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2.5">
              <Play className="w-5 h-5 fill-white shrink-0" />
              <span>Syroo Feature Showcase</span>
            </h1>
            <p className="text-xs sm:text-sm text-white/55">
              44s Animated Motion-Graphics Ad (1280×720, H.264 MP4, stereo 120 BPM score) · Feed &amp; Stories, Reels, Explore, Chat &amp; Calls, 25 Games, Moderation &amp; PWA.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="h-10 px-4 rounded-xl bg-white/[0.08] border border-white/15 text-xs font-semibold text-white hover:bg-white/15 transition-colors inline-flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Copied link" : "Copy Video Link"}</span>
            </button>
            <a
              href={VIDEO_PATH}
              download="syroo-ad.mp4"
              className="h-10 px-4 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download MP4</span>
            </a>
          </div>
        </div>

        <div className="w-full rounded-2xl overflow-hidden bg-[#0a0a0a] border border-white/15 shadow-2xl aspect-video">
          <video
            src={VIDEO_PATH}
            controls
            playsInline
            preload="metadata"
            className="w-full h-full object-contain bg-black"
          >
            Your browser does not support embedded MP4 playback.{" "}
            <a href={VIDEO_PATH} download="syroo-ad.mp4" className="underline">
              Download syroo-ad.mp4
            </a>
            .
          </video>
        </div>
      </main>
    </div>
  );
}
