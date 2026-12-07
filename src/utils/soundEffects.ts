// Lightweight synthesized Web Audio foley & ambient synth fallback for Unicorn Wrapped 2026

let audioCtx: AudioContext | null = null;
let ambientMasterGain: GainNode | null = null;
let ambientTimer: number | null = null;
let ambientActive = false;
let ambientDucked = false;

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

const CHORD_PROGRESSION = [
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 329.63], // G6
  [164.81, 196.0, 246.94, 293.66], // Em7
  [220.0, 261.63, 329.63, 392.0], // Am7
];

const PULSE_ARP = [523.25, 659.25, 783.99, 659.25, 587.33, 783.99, 880.0, 783.99];

/**
 * Starts a subtle uplifting Web Audio ambient synth pulse as instant fade-in / fallback
 * when the YouTube iframe is still buffering or blocked by browser autoplay/network rules.
 */
export function startAmbientMusic(ducked = false) {
  const ctx = getCtx();
  if (!ctx) return;

  ambientDucked = ducked;
  if (ambientActive) {
    setAmbientMusicDucked(ducked);
    return;
  }

  ambientActive = true;
  if (!ambientMasterGain) {
    ambientMasterGain = ctx.createGain();
    ambientMasterGain.connect(ctx.destination);
  }

  const now = ctx.currentTime;
  const targetVol = ducked ? 0.0001 : 0.095;
  ambientMasterGain.gain.cancelScheduledValues(now);
  ambientMasterGain.gain.setValueAtTime(Math.max(0.0001, ambientMasterGain.gain.value), now);
  ambientMasterGain.gain.exponentialRampToValueAtTime(targetVol, now + 0.9);

  let step = 0;

  const scheduleStep = () => {
    if (!ambientActive || !audioCtx || !ambientMasterGain) return;
    const t = audioCtx.currentTime;

    // Warm synth pad chord every 8 eighth-notes (~2.03s at ~118 BPM)
    if (step % 8 === 0) {
      const chord = CHORD_PROGRESSION[Math.floor(step / 8) % CHORD_PROGRESSION.length];
      chord.forEach((freq) => {
        if (!audioCtx || !ambientMasterGain) return;
        const osc = audioCtx.createOscillator();
        const filter = audioCtx.createBiquadFilter();
        const env = audioCtx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(920, t);

        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.16, t + 0.35);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 2.05);

        osc.connect(filter);
        filter.connect(env);
        env.connect(ambientMasterGain);

        osc.start(t);
        osc.stop(t + 2.08);
      });
    }

    // Soft rhythmic sparkle pulse every 254ms
    const arpFreq = PULSE_ARP[step % PULSE_ARP.length];
    const pluck = audioCtx.createOscillator();
    const pluckEnv = audioCtx.createGain();
    pluck.type = 'sine';
    pluck.frequency.setValueAtTime(arpFreq, t);

    pluckEnv.gain.setValueAtTime(0.0001, t);
    pluckEnv.gain.exponentialRampToValueAtTime(step % 2 === 0 ? 0.11 : 0.055, t + 0.02);
    pluckEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

    pluck.connect(pluckEnv);
    pluckEnv.connect(ambientMasterGain);
    pluck.start(t);
    pluck.stop(t + 0.25);

    step += 1;
  };

  scheduleStep();
  ambientTimer = window.setInterval(scheduleStep, 254);
}

export function setAmbientMusicDucked(ducked: boolean) {
  ambientDucked = ducked;
  if (!ambientActive || !audioCtx || !ambientMasterGain) return;
  const now = audioCtx.currentTime;
  const targetVol = ducked ? 0.0001 : 0.095;
  ambientMasterGain.gain.cancelScheduledValues(now);
  ambientMasterGain.gain.setValueAtTime(Math.max(0.0001, ambientMasterGain.gain.value), now);
  ambientMasterGain.gain.exponentialRampToValueAtTime(targetVol, now + 0.45);
}

export function stopAmbientMusic() {
  ambientActive = false;
  if (ambientTimer !== null) {
    window.clearInterval(ambientTimer);
    ambientTimer = null;
  }
  if (audioCtx && ambientMasterGain) {
    const now = audioCtx.currentTime;
    ambientMasterGain.gain.cancelScheduledValues(now);
    ambientMasterGain.gain.setValueAtTime(Math.max(0.0001, ambientMasterGain.gain.value), now);
    ambientMasterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
  }
}

export function isAmbientDucked() {
  return ambientDucked;
}

export function playFoilRustle(enabled: boolean) {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const duration = 0.36;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < bufferSize; i++) {
    const env = Math.sin((i / bufferSize) * Math.PI);
    data[i] = (Math.random() * 2 - 1) * env * 0.4;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(2800, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(5200, ctx.currentTime + duration);
  filter.Q.value = 1.4;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.24, ctx.currentTime + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start();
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
