const SOUND_MUTED_KEY = "syroo_games_muted_v1";

class GameSoundManager {
  private ctx: AudioContext | null = null;

  isMuted(): boolean {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(SOUND_MUTED_KEY) === "1";
    } catch {
      return false;
    }
  }

  setMuted(muted: boolean): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(SOUND_MUTED_KEY, muted ? "1" : "0");
    } catch {
      // ignore
    }
  }

  private tone(freq: number, dur: number, gainPeak = 0.05, delay = 0, type: OscillatorType = "triangle"): void {
    if (typeof window === "undefined" || this.isMuted()) return;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!this.ctx || this.ctx.state === "closed") this.ctx = new AC();
      if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // ignore autoplay issues
    }
  }

  playInvite(): void {
    this.tone(523.25, 0.14, 0.05, 0, "sine");
    this.tone(659.25, 0.16, 0.05, 0.1, "sine");
    this.tone(783.99, 0.22, 0.05, 0.2, "sine");
  }

  playMove(): void {
    this.tone(420, 0.07, 0.04, 0, "triangle");
  }

  playScore(): void {
    this.tone(587.33, 0.09, 0.05, 0, "sine");
    this.tone(880, 0.16, 0.05, 0.08, "sine");
  }

  playWin(): void {
    this.tone(523.25, 0.14, 0.06, 0, "triangle");
    this.tone(659.25, 0.14, 0.06, 0.11, "triangle");
    this.tone(783.99, 0.14, 0.06, 0.22, "triangle");
    this.tone(1046.5, 0.35, 0.07, 0.33, "sine");
  }

  playError(): void {
    this.tone(220, 0.12, 0.045, 0, "sawtooth");
    this.tone(180, 0.14, 0.04, 0.09, "sawtooth");
  }

  playGo(): void {
    this.tone(880, 0.18, 0.065, 0, "sine");
  }
}

export const gameSound = new GameSoundManager();
