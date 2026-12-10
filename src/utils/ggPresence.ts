export const GG_ONLINE_STALE_MS = 90_000;

export interface PresencePeerLike {
  isOnline?: boolean;
  lastSeen?: string;
}

export function extractCoreSubscriberDigits(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const compact = trimmed.replace(/[\s().-]/g, '');
  const hasPlus = compact.startsWith('+');
  let digits = compact.replace(/\D/g, '');
  if (digits.length < 6) return '';

  if (!hasPlus && digits.startsWith('00') && digits.length >= 10) {
    digits = digits.slice(2);
  }

  if (
    (hasPlus && compact.startsWith('+880') && digits.length >= 9) ||
    (digits.startsWith('880') && digits.length >= 11)
  ) {
    digits = digits.slice(3);
  } else if (
    (hasPlus && compact.startsWith('+91') && digits.length >= 8) ||
    (digits.startsWith('91') && digits.length >= 11)
  ) {
    digits = digits.slice(2);
  }

  digits = digits.replace(/^0+/, '');
  return digits.length >= 6 ? digits : '';
}

export function normalizeContactDigitsKey(raw?: string | null): string {
  const core = extractCoreSubscriberDigits(raw);
  if (core) return core;
  const digits = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length < 6) return '';
  return digits;
}

export function isPeerCurrentlyOnline(
  peer?: PresencePeerLike | null,
  nowMs = Date.now()
): boolean {
  if (!peer?.isOnline) return false;
  if (!peer.lastSeen) return true;
  const lastSeenMs = Date.parse(peer.lastSeen);
  if (!Number.isFinite(lastSeenMs)) return Boolean(peer.isOnline);
  return nowMs - lastSeenMs < GG_ONLINE_STALE_MS;
}

export function formatPeerLastSeen(
  peer?: PresencePeerLike | null,
  nowMs = Date.now()
): { online: boolean; label: string } {
  if (isPeerCurrentlyOnline(peer, nowMs)) {
    return { online: true, label: 'Active now' };
  }

  const rawLastSeen = String(peer?.lastSeen || '').trim();
  if (!rawLastSeen) {
    return { online: false, label: '' };
  }

  const dt = new Date(rawLastSeen);
  if (Number.isNaN(dt.getTime())) {
    return { online: false, label: '' };
  }

  const timeStr = dt.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  const nowDate = new Date(nowMs);
  const startOfToday = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  ).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const targetDayStart = new Date(
    dt.getFullYear(),
    dt.getMonth(),
    dt.getDate()
  ).getTime();

  if (targetDayStart === startOfToday) {
    return { online: false, label: `Last seen today at ${timeStr}` };
  }
  if (targetDayStart === startOfYesterday) {
    return { online: false, label: `Last seen yesterday at ${timeStr}` };
  }

  const sameYear = dt.getFullYear() === nowDate.getFullYear();
  const dateStr = dt.toLocaleDateString([], {
    day: '2-digit',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  return { online: false, label: `Last seen ${dateStr} at ${timeStr}` };
}
