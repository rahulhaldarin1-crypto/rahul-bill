// Shared Web Audio API sound effects, incoming ringtone & gesture unlock controller for GG MESSAGE.
//
// Browser Limitation Note:
// Standard web browsers cannot access private Android/iOS system default ringtone files
// or guarantee background audio/ringing when the site/app is closed or backgrounded.
// Therefore, GG MESSAGE safely unlocks a single AudioContext on first user interaction
// and synthesizes distinct in-app sound effects and incoming call ringtones while the
// storefront/tab is open or active.

import {
  cancelNativeIncomingCallNotification,
  cancelNativeMessageNotification,
  isAndroidNativeBridgeAvailable,
  requestNativeNotificationPermission,
  showNativeIncomingCallNotification,
  showNativeMessageNotification,
} from './nativeAndroidBridge';

const GG_SOUND_MUTED_KEY = 'gg_message_sound_muted';

let sharedAudioCtx: AudioContext | null = null;
let unlockListenersAttached = false;
let activeRingCallId: string | null = null;
let ringIntervalId: number | null = null;
let activeOutgoingCallId: string | null = null;
let outgoingRingIntervalId: number | null = null;
let activeNodes: Array<{ stop?: () => void; disconnect?: () => void }> = [];

let soundsMuted: boolean = (() => {
  try {
    return (
      typeof window !== 'undefined' &&
      window.localStorage.getItem(GG_SOUND_MUTED_KEY) === '1'
    );
  } catch {
    return false;
  }
})();

export function isGgSoundsMuted(): boolean {
  return soundsMuted;
}

export function setGgSoundsMuted(muted: boolean): void {
  soundsMuted = Boolean(muted);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(GG_SOUND_MUTED_KEY, soundsMuted ? '1' : '0');
    }
  } catch {
    // ignore storage restriction errors
  }
  if (soundsMuted) {
    stopGgIncomingRingtone();
  }
}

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

function getRunningContextForSfx(): AudioContext | null {
  if (soundsMuted || typeof window === 'undefined') return null;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
  if (ctx.state !== 'running') return null;
  return ctx;
}

// 1. Incoming message notification chime (pleasant two-note upward double chime)
export function playGgIncomingMessageSound(): void {
  const ctx = getRunningContextForSfx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [
    { offset: 0, freq: 1318.51, dur: 0.085, peak: 0.085 }, // E6
    { offset: 0.095, freq: 1760.0, dur: 0.145, peak: 0.095 }, // A6
  ];

  for (const n of notes) {
    const t0 = now + n.offset;
    const tEnd = t0 + n.dur;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.freq, t0);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(n.peak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(tEnd + 0.015);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore cleanup errors
      }
    };
  }
}

// 2. Outgoing message sent cue (crisp rising soft pop)
export function playGgOutgoingMessageSound(): void {
  const ctx = getRunningContextForSfx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tEnd = now + 0.095;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(783.99, now); // G5
  osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.075); // D6

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.065, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(tEnd + 0.015);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // ignore cleanup errors
    }
  };
}

// 3. Message tap / live open sound (subtle crisp click-chime)
export function playGgMessageTapSound(): void {
  const ctx = getRunningContextForSfx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tEnd = now + 0.055;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1046.5, now); // C6
  osc.frequency.exponentialRampToValueAtTime(1396.91, now + 0.045); // F6

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(tEnd + 0.015);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // ignore cleanup errors
    }
  };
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
  if (soundsMuted) return;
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
  if (soundsMuted) return;

  if (activeRingCallId === callId && ringIntervalId !== null) {
    return;
  }

  stopGgIncomingRingtone();
  activeRingCallId = callId;
  void unlockGgAudio().then(() => {
    if (activeRingCallId === callId && !soundsMuted) {
      playRingtoneBurst();
    }
  });
  playRingtoneBurst();

  ringIntervalId = window.setInterval(() => {
    if (activeRingCallId !== callId || soundsMuted) return;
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

function playOutgoingRingbackBurst(): void {
  if (soundsMuted) return;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
  if (ctx.state !== 'running') return;

  stopCurrentToneBurst();

  const now = ctx.currentTime;
  const duration = 0.85;
  const freqs = [440, 480];

  for (const freq of freqs) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.06, now + 0.03);
    g.gain.setValueAtTime(0.06, now + duration - 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);

    activeNodes.push(osc, g);
  }
}

export function startGgOutgoingRingtone(callId: string): void {
  if (!callId || typeof window === 'undefined') return;
  initGgAudioUnlock();
  if (soundsMuted) return;

  if (activeOutgoingCallId === callId && outgoingRingIntervalId !== null) {
    return;
  }

  stopGgOutgoingRingtone();
  activeOutgoingCallId = callId;
  void unlockGgAudio().then(() => {
    if (activeOutgoingCallId === callId && !soundsMuted) {
      playOutgoingRingbackBurst();
    }
  });
  playOutgoingRingbackBurst();

  outgoingRingIntervalId = window.setInterval(() => {
    if (activeOutgoingCallId !== callId || soundsMuted) return;
    playOutgoingRingbackBurst();
  }, 3200);
}

export function stopGgOutgoingRingtone(onlyCallId?: string): void {
  if (onlyCallId && activeOutgoingCallId !== onlyCallId) return;
  activeOutgoingCallId = null;
  if (outgoingRingIntervalId !== null) {
    window.clearInterval(outgoingRingIntervalId);
    outgoingRingIntervalId = null;
  }
  stopCurrentToneBurst();
}

// --- Browser System Notification Helpers for Background/Minimized Incoming Calls ---

const activeCallNotifications = new Map<string, Notification>();

export function isGgNotificationSupported(): boolean {
  if (isAndroidNativeBridgeAvailable()) return true;
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    typeof window.Notification === 'function'
  );
}

export function getGgNotificationPermission():
  | NotificationPermission
  | 'unsupported' {
  if (isAndroidNativeBridgeAvailable()) {
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      typeof window.Notification === 'function'
    ) {
      return window.Notification.permission;
    }
    return 'default';
  }
  if (!isGgNotificationSupported()) return 'unsupported';
  try {
    return window.Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export async function requestGgNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (isAndroidNativeBridgeAvailable()) {
    const nativeState = await requestNativeNotificationPermission();
    if (nativeState) return nativeState;
  }
  if (!isGgNotificationSupported()) return 'unsupported';
  try {
    const current = window.Notification.permission;
    if (current === 'granted' || current === 'denied') {
      return current;
    }
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return getGgNotificationPermission();
  }
}

export function isGgWindowInBackground(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.hidden || document.visibilityState === 'hidden') return true;
  try {
    if (typeof document.hasFocus === 'function' && !document.hasFocus()) {
      return true;
    }
  } catch {
    // ignore focus check failure
  }
  return false;
}

export function showGgIncomingCallNotification(
  call: {
    id: string;
    callerName: string;
    callerAvatar?: string;
    mode: 'audio' | 'video';
  },
  onFocus?: () => void
): Notification | null {
  if (isAndroidNativeBridgeAvailable()) {
    showNativeIncomingCallNotification(
      call.id,
      call.callerName || 'Customer',
      call.mode
    );
  }
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    typeof window.Notification !== 'function'
  ) {
    return null;
  }
  try {
    if (window.Notification.permission !== 'granted') return null;

    const existing = activeCallNotifications.get(call.id);
    if (existing) return existing;

    // Close any older call notifications sharing the same tag
    for (const [prevId, prevNotif] of activeCallNotifications.entries()) {
      if (prevId !== call.id) {
        try {
          prevNotif.close();
        } catch {
          // ignore
        }
        activeCallNotifications.delete(prevId);
      }
    }

    const callLabel = call.mode === 'video' ? 'Video Call' : 'Audio Call';
    const title = `Incoming GG MESSAGE ${callLabel}`;
    const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
      body: `${call.callerName || 'Customer'} is calling you. Tap to answer.`,
      icon: call.callerAvatar || '/gg-message-logo.png',
      badge: '/gg-message-192x192.png',
      tag: 'gg-incoming-call',
      requireInteraction: true,
      renotify: true,
      vibrate: [280, 120, 280],
      data: { callId: call.id },
    };

    // Prefer ServiceWorkerRegistration.showNotification (required on Android Chrome / WebAPK)
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg && typeof reg.showNotification === 'function') {
            return reg.showNotification(title, options);
          }
          return undefined;
        })
        .catch(() => undefined);
    }

    const notif = new window.Notification(title, options);

    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore window focus restriction
      }
      try {
        notif.close();
      } catch {
        // ignore close errors
      }
      activeCallNotifications.delete(call.id);
      onFocus?.();
    };

    notif.onclose = () => {
      activeCallNotifications.delete(call.id);
    };

    activeCallNotifications.set(call.id, notif);
    return notif;
  } catch {
    return null;
  }
}

export function closeGgIncomingCallNotification(callId?: string): void {
  cancelNativeIncomingCallNotification(callId);
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) =>
        reg?.getNotifications
          ? reg.getNotifications({ tag: 'gg-incoming-call' })
          : []
      )
      .then((list) => {
        for (const n of list || []) {
          try {
            const notifCallId = (n.data as { callId?: string } | undefined)?.callId;
            if (!callId || !notifCallId || notifCallId === callId) {
              n.close();
            }
          } catch {
            // ignore
          }
        }
      })
      .catch(() => undefined);
  }

  if (callId) {
    const notif = activeCallNotifications.get(callId);
    if (notif) {
      try {
        notif.close();
      } catch {
        // ignore
      }
      activeCallNotifications.delete(callId);
    }
    return;
  }
  for (const [, notif] of activeCallNotifications.entries()) {
    try {
      notif.close();
    } catch {
      // ignore
    }
  }
  activeCallNotifications.clear();
}

const activeMessageNotifications = new Map<string, Notification>();

export function showGgIncomingMessageNotification(
  payload: {
    threadId: string;
    senderName: string;
    senderAvatar?: string;
    previewText: string;
    peerId?: string;
    connectionId?: string;
  },
  onOpenThread?: () => void
): Notification | null {
  const safeSender = String(payload.senderName || 'Customer').trim() || 'Customer';
  const safePreview =
    String(payload.previewText || '').trim().slice(0, 140) || 'New message';

  if (isAndroidNativeBridgeAvailable()) {
    showNativeMessageNotification(
      payload.threadId,
      safeSender,
      safePreview,
      payload.peerId,
      payload.connectionId
    );
  }

  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    typeof window.Notification !== 'function'
  ) {
    return null;
  }

  try {
    if (window.Notification.permission !== 'granted') return null;

    const existing = activeMessageNotifications.get(payload.threadId);
    if (existing) {
      try {
        existing.close();
      } catch {
        // ignore
      }
      activeMessageNotifications.delete(payload.threadId);
    }

    const tag = `gg-msg-${payload.threadId}`;
    const options: NotificationOptions & { renotify?: boolean } = {
      body: safePreview,
      icon: payload.senderAvatar || '/gg-message-logo.png',
      badge: '/gg-message-192x192.png',
      tag,
      renotify: true,
      data: { threadId: payload.threadId },
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg && typeof reg.showNotification === 'function') {
            return reg.showNotification(safeSender, options);
          }
          return undefined;
        })
        .catch(() => undefined);
    }

    const notif = new window.Notification(safeSender, options);
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      try {
        notif.close();
      } catch {
        // ignore
      }
      activeMessageNotifications.delete(payload.threadId);
      onOpenThread?.();
    };
    notif.onclose = () => {
      activeMessageNotifications.delete(payload.threadId);
    };
    activeMessageNotifications.set(payload.threadId, notif);
    return notif;
  } catch {
    return null;
  }
}

export function closeGgIncomingMessageNotification(threadId?: string): void {
  cancelNativeMessageNotification(threadId);
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => (reg?.getNotifications ? reg.getNotifications() : []))
      .then((list) => {
        for (const n of list || []) {
          try {
            const nThread = (n.data as { threadId?: string } | undefined)?.threadId;
            if (n.tag?.startsWith('gg-msg-') && (!threadId || nThread === threadId)) {
              n.close();
            }
          } catch {
            // ignore
          }
        }
      })
      .catch(() => undefined);
  }
  if (threadId) {
    const existing = activeMessageNotifications.get(threadId);
    if (existing) {
      try {
        existing.close();
      } catch {
        // ignore
      }
      activeMessageNotifications.delete(threadId);
    }
    return;
  }
  for (const [, notif] of activeMessageNotifications.entries()) {
    try {
      notif.close();
    } catch {
      // ignore
    }
  }
  activeMessageNotifications.clear();
}
