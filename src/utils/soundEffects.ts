// Lightweight synthesized Web Audio interaction foley for Unicorn Wrapped 2026

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Unlocks Web Audio synchronously inside a user gesture (required on iOS Safari & mobile Chrome).
 */
export function unlockAudioContext() {
  getCtx();
}

export function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth <= 768 ||
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
  );
}

export function triggerMobileHaptic(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || !isMobileDevice()) return;
  if (typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore on browsers that disallow vibration
  }
}

export function playFoilRustle(enabled: boolean) {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const duration = 0.44;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Synthesize crisp foil-tearing texture: high-frequency noise + rapid mylar micro-snaps ("xẹtttt!")
  let burstGate = 0;
  for (let i = 0; i < bufferSize; i++) {
    const progress = i / bufferSize;
    // Fast punchy attack + jagged rip cadence + sharp tail snap near 78%
    const envelope =
      Math.pow(Math.sin(Math.min(1, progress * 1.15) * Math.PI), 0.72) *
      (progress > 0.74 && progress < 0.88 ? 1.25 : 1.0);

    // Random micro-impulses mimicking foil crimp ridges tearing one by one
    if (Math.random() < 0.045) {
      burstGate = 0.65 + Math.random() * 0.75;
    } else {
      burstGate *= 0.965;
    }

    const white = Math.random() * 2 - 1;
    const prev = i > 0 ? data[i - 1] : 0;
    // Slight differentiation boosts crisp upper-mid/treble tearing edge
    const crisp = white - prev * 0.35;
    data[i] = crisp * envelope * (0.48 + burstGate * 0.55);
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  // High-pass clears muddy bass so the tear sounds thin, metallic, and crisp like Mylar foil
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(1450, now);

  // Fast sweeping bandpass creates the unmistakable upward "xẹt" tearing pitch contour
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(2100, now);
  bp.frequency.exponentialRampToValueAtTime(6800, now + 0.19);
  bp.frequency.exponentialRampToValueAtTime(3600, now + duration);
  bp.Q.value = 1.8;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.46, now + 0.018);
  gain.gain.setValueAtTime(0.38, now + 0.24);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  src.connect(hp);
  hp.connect(bp);
  bp.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
}

export function playSparkleChime(enabled: boolean) {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const freqs = [523.25, 659.25, 783.99, 1046.5];
  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + idx * 0.055;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.46);
  });
}

export function playCardFlip(enabled: boolean) {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(240, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(480, ctx.currentTime + 0.11);

  gain.gain.setValueAtTime(0.06, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.15);
}
