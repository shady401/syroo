import { Check, Palette, Volume2 } from "lucide-react";
import {
  ACCENT_HEX,
  THEME_META,
  type AccentId,
  type AppearancePreferences,
  type BubbleStyleId,
  type ChatThemeId,
  type FontChoiceId,
  type NotificationSoundId,
  type WallpaperId,
} from "@/lib/preferences/userPreferences";

interface AppearanceSettingsCardProps {
  appearance: AppearancePreferences;
  onPatch: (patch: Partial<AppearancePreferences>) => void;
}

const BUBBLE_OPTIONS: { id: BubbleStyleId; label: string; sentRadius: string; recvRadius: string }[] = [
  { id: "rounded", label: "Rounded", sentRadius: "rounded-2xl rounded-br-md", recvRadius: "rounded-2xl rounded-bl-md" },
  { id: "classic", label: "Classic", sentRadius: "rounded-xl", recvRadius: "rounded-xl" },
  { id: "sharp", label: "Sharp", sentRadius: "rounded-md", recvRadius: "rounded-md" },
];

const WALLPAPER_OPTIONS: { id: WallpaperId; label: string }[] = [
  { id: "doodle", label: "Doodle" },
  { id: "none", label: "Solid" },
  { id: "grid", label: "Grid" },
  { id: "aurora", label: "Aurora" },
];

const FONT_OPTIONS: { id: FontChoiceId; label: string; sampleClass: string }[] = [
  { id: "syne", label: "Syne + Sans", sampleClass: "font-sans" },
  { id: "system", label: "System", sampleClass: "font-sans" },
  { id: "mono", label: "Mono", sampleClass: "font-mono" },
];

const SOUND_OPTIONS: { id: NotificationSoundId; label: string }[] = [
  { id: "chime", label: "Chime" },
  { id: "pop", label: "Pop" },
  { id: "silent", label: "Silent" },
];

export function AppearanceSettingsCard({ appearance, onPatch }: AppearanceSettingsCardProps) {
  const activeAccent = ACCENT_HEX[appearance.accent];
  const activeTheme = THEME_META[appearance.theme];
  const activeBubble = BUBBLE_OPTIONS.find((b) => b.id === appearance.bubbleStyle) || BUBBLE_OPTIONS[0];

  const update = (patch: Partial<AppearancePreferences>) => {
    onPatch(patch);
  };

  return (
    <div
      data-testid="appearance-settings-card"
      className="p-4 sm:p-5 rounded-2xl border border-white/10 bg-[#0a0a0a] space-y-6"
    >
      {/* Live Mini Chat Preview */}
      <div
        className="rounded-xl border p-4 space-y-3 transition-colors"
        style={{
          backgroundColor: activeTheme.bg,
          borderColor: activeTheme.border,
          color: activeTheme.text,
          backgroundImage:
            appearance.wallpaper === "aurora"
              ? "radial-gradient(circle at 20% 20%, rgba(56,189,248,0.16), transparent 55%), radial-gradient(circle at 80% 80%, rgba(167,139,250,0.16), transparent 55%)"
              : appearance.wallpaper === "grid"
              ? "linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)"
              : undefined,
          backgroundSize: appearance.wallpaper === "grid" ? "20px 20px" : undefined,
        }}
      >
        <div className="flex items-center justify-between text-[11px] opacity-60">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Palette className="w-3.5 h-3.5" />
            Live chat preview
          </span>
          <span className="capitalize">{activeTheme.label} · {activeBubble.label}</span>
        </div>

        <div className="space-y-2">
          <div className="flex justify-start">
            <div
              className={`px-3.5 py-2 text-xs max-w-[80%] border ${activeBubble.recvRadius}`}
              style={{
                backgroundColor: activeTheme.isLight ? "#e5e7eb" : "#141418",
                borderColor: activeTheme.border,
                color: activeTheme.text,
              }}
            >
              Hey! Ready for tonight’s voice hang?
            </div>
          </div>
          <div className="flex justify-end">
            <div
              className={`px-3.5 py-2 text-xs font-medium max-w-[80%] ${activeBubble.sentRadius}`}
              style={{
                backgroundColor: activeAccent.primary,
                color: activeAccent.fg,
              }}
            >
              Joining in 2 minutes. Love this theme.
            </div>
          </div>
        </div>
      </div>

      {/* Themes */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-neutral-300">Theme</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(Object.keys(THEME_META) as ChatThemeId[]).map((id) => {
            const meta = THEME_META[id];
            const selected = appearance.theme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => update({ theme: id })}
                className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                  selected ? "border-white bg-white/10" : "border-white/10 bg-black/40 hover:border-white/25"
                }`}
              >
                <span
                  className="w-6 h-6 rounded-lg border border-white/20 shrink-0"
                  style={{ backgroundColor: meta.bg }}
                />
                <span className="text-xs font-medium text-white truncate">{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Accent Colors */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-neutral-300">Accent Color</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(ACCENT_HEX) as AccentId[]).map((id) => {
            const meta = ACCENT_HEX[id];
            const selected = appearance.accent === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => update({ accent: id })}
                className={`h-9 px-3 rounded-xl border inline-flex items-center gap-2 text-xs font-medium transition-colors ${
                  selected ? "border-white bg-white/10 text-white" : "border-white/10 text-neutral-300 hover:border-white/30"
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0"
                  style={{ backgroundColor: meta.primary }}
                >
                  {selected && <Check className="w-2.5 h-2.5" style={{ color: meta.fg }} />}
                </span>
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bubble Style & Wallpaper */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-neutral-300">Bubble Style</p>
          <div className="grid grid-cols-3 gap-1.5">
            {BUBBLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ bubbleStyle: opt.id })}
                className={`h-9 rounded-lg border text-xs font-medium transition-colors ${
                  appearance.bubbleStyle === opt.id
                    ? "bg-white text-black border-white"
                    : "bg-black/40 border-white/10 text-neutral-300 hover:border-white/30"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-neutral-300">Wallpaper</p>
          <div className="grid grid-cols-4 gap-1.5">
            {WALLPAPER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ wallpaper: opt.id })}
                className={`h-9 rounded-lg border text-xs font-medium transition-colors ${
                  appearance.wallpaper === opt.id
                    ? "bg-white text-black border-white"
                    : "bg-black/40 border-white/10 text-neutral-300 hover:border-white/30"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Font & Sound */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <p className="text-xs font-medium text-neutral-300">Font Style</p>
          <div className="grid grid-cols-3 gap-1.5">
            {FONT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ font: opt.id })}
                className={`h-9 rounded-lg border text-xs font-medium transition-colors ${opt.sampleClass} ${
                  appearance.font === opt.id
                    ? "bg-white text-black border-white"
                    : "bg-black/40 border-white/10 text-neutral-300 hover:border-white/30"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-neutral-300 inline-flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5" />
            Notification Sound
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {SOUND_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ notificationSound: opt.id })}
                className={`h-9 rounded-lg border text-xs font-medium transition-colors ${
                  appearance.notificationSound === opt.id
                    ? "bg-white text-black border-white"
                    : "bg-black/40 border-white/10 text-neutral-300 hover:border-white/30"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
