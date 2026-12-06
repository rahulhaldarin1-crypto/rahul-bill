// Shared Web Audio API incoming ringtone & gesture unlock controller for GG MESSAGE.
// Ensures in-app incoming calls play a clear audible chime without double-ringing across overlays.

let sharedAudioCtx: AudioContext | null = null;
let unlockListenersAttached = false;
let activeRingCallId: string | null = null;
let ringIntervalId: number | null = null;
let activeNodes: Array<{ stop?: () => void; disconnect?: () => void }> = [];

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext || w.webkitAudioContext || null;
}

function getOrCreateAudioContext(): AudioContext | null {
  if (sharedAudioCtx) return sharedAudioCtx;
  const Ctor = getAudioContextClass();
  if (!Ctor) return null;
  try {
    sharedAudioCtx = new Ctor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function isGgAudioUnlocked(): boolean {
  return Boolean(sharedAudioCtx && sharedAudioCtx.state === 'running');
}

export async function unlockGgAudio(): Promise<boolean> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'running') return true;
  try {
    await ctx.resume();
    return String(ctx.state) === 'running';
  } catch {
    return false;
  }
}

export function initGgAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockListenersAttached) return;
  unlockListenersAttached = true;

  const handleFirstGesture = () => {
    void unlockGgAudio().then((running) => {
      if (running) {
        window.removeEventListener('pointerdown', handleFirstGesture);
        window.removeEventListener('touchstart', handleFirstGesture);
        window.removeEventListener('keydown', handleFirstGesture);
        window.removeEventListener('click', handleFirstGesture);
      }
    });
  };

  window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
  window.addEventListener('touchstart', handleFirstGesture, { passive: true });
  window.addEventListener('keydown', handleFirstGesture, { passive: true });
  window.addEventListener('click', handleFirstGesture, { passive: true });
}

function stopCurrentToneBurst(): void {
  for (const node of activeNodes) {
    try {
      node.stop?.();
    } catch {
      // ignore already-stopped nodes
    }
    try {
      node.disconnect?.();
    } catch {
      // ignore disconnect errors
    }
  }
  activeNodes = [];
}

function playRingtoneBurst(): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
  if (ctx.state !== 'running') return;

  stopCurrentToneBurst();

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.connect(ctx.destination);
  activeNodes.push(master);

  // Two-pulse pleasant marimba/bell phone chime: (G5+B5) -> (D6+G6)
  const pulses = [
    { start: 0.0, dur: 0.36, freqs: [783.99, 987.77] },
    { start: 0.42, dur: 0.46, freqs: [1174.66, 1567.98] },
  ];

  for (const pulse of pulses) {
    const t0 = now + pulse.start;
    const tEnd = t0 + pulse.dur;

    for (const freq of pulse.freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(tEnd + 0.02);

      activeNodes.push(osc, g);
    }
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([260, 140, 260]);
    }
  } catch {
    // ignore unsupported vibrate errors
  }
}

export function startGgIncomingRingtone(callId: string): void {
  if (!callId || typeof window === 'undefined') return;
  initGgAudioUnlock();

  if (activeRingCallId === callId && ringIntervalId !== null) {
    return;
  }

  stopGgIncomingRingtone();
  activeRingCallId = callId;
  void unlockGgAudio().then(() => {
    if (activeRingCallId === callId) {
      playRingtoneBurst();
    }
  });
  playRingtoneBurst();

  ringIntervalId = window.setInterval(() => {
    if (activeRingCallId !== callId) return;
    playRingtoneBurst();
  }, 2100);
}

export function stopGgIncomingRingtone(onlyCallId?: string): void {
  if (onlyCallId && activeRingCallId !== onlyCallId) return;
  activeRingCallId = null;
  if (ringIntervalId !== null) {
    window.clearInterval(ringIntervalId);
    ringIntervalId = null;
  }
  stopCurrentToneBurst();
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {
    // ignore
  }
}
