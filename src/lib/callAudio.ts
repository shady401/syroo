// Lightweight Web Audio API ringtone & call feedback cues (zero external assets required)

class CallAudioManager {
  private ctx: AudioContext | null = null;
  private loopTimer: ReturnType<typeof setInterval> | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx || this.ctx.state === "closed") {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    gainPeak = 0.08,
    delaySec = 0,
    type: OscillatorType = "sine"
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.04);
    } catch {
      // Ignore autoplay blocks gracefully
    }
  }

  startIncomingRing(): void {
    this.stop();
    const chime = () => {
      this.playTone(587.33, 0.28, 0.09, 0, "sine");
      this.playTone(880, 0.32, 0.07, 0.16, "sine");
      this.playTone(587.33, 0.28, 0.07, 0.56, "sine");
      this.playTone(880, 0.34, 0.06, 0.72, "sine");
    };
    chime();
    this.loopTimer = setInterval(chime, 2600);
  }

  startOutgoingRingback(): void {
    this.stop();
    const tone = () => {
      this.playTone(440, 0.9, 0.045, 0, "sine");
      this.playTone(480, 0.9, 0.045, 0, "sine");
    };
    tone();
    this.loopTimer = setInterval(tone, 3400);
  }

  playConnected(): void {
    this.stop();
    this.playTone(523.25, 0.12, 0.06, 0, "sine");
    this.playTone(659.25, 0.18, 0.06, 0.09, "sine");
  }

  playEnded(): void {
    this.stop();
    this.playTone(420, 0.14, 0.06, 0, "sine");
    this.playTone(300, 0.22, 0.06, 0.11, "sine");
  }

  playBusy(): void {
    this.stop();
    this.playTone(480, 0.18, 0.06, 0, "sine");
    this.playTone(620, 0.18, 0.06, 0, "sine");
    this.playTone(480, 0.18, 0.06, 0.32, "sine");
    this.playTone(620, 0.18, 0.06, 0.32, "sine");
  }

  stop(): void {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }
}

export const callAudio = new CallAudioManager();
