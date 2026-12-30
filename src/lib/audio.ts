let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, durationSec: number, gainPeak = 0.08, delaySec = 0) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export function triggerHaptic(pattern: number | number[], enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined' || !navigator.vibrate) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported platforms
  }
}

export function cueSetStart(sound: boolean, haptics: boolean) {
  if (sound) {
    playTone(660, 0.09, 0.07, 0);
  }
  triggerHaptic(18, haptics);
}

export function cueSetStop(sound: boolean, haptics: boolean) {
  if (sound) {
    playTone(520, 0.08, 0.06, 0);
    playTone(780, 0.11, 0.07, 0.08);
  }
  triggerHaptic([15, 40, 20], haptics);
}

export function cueRestComplete(sound: boolean, haptics: boolean) {
  if (sound) {
    playTone(880, 0.14, 0.09, 0);
    playTone(880, 0.14, 0.09, 0.19);
    playTone(1174.66, 0.24, 0.1, 0.38);
  }
  triggerHaptic([40, 60, 40, 60, 90], haptics);
}
