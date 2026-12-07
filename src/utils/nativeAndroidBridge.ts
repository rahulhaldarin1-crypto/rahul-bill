export interface NativePickedContact {
  name?: string;
  phone: string;
}

interface GgNativeBridgeApi {
  setSpeakerphone?: (enabled: boolean) => void;
  resetAudioRoute?: () => void;
  requestContactsSync?: () => void;
  requestNotificationPermission?: () => void;
  showIncomingCallNotification?: (
    callId: string,
    callerName: string,
    mode: string
  ) => void;
  cancelIncomingCallNotification?: (callId: string) => void;
}

declare global {
  interface Window {
    GgNativeBridge?: GgNativeBridgeApi;
    __ggOnNativeContactsResult?: (json: string, error?: string) => void;
    __ggOnNativeNotificationPermission?: (state: string) => void;
  }
}

function getBridge(): GgNativeBridgeApi | null {
  if (typeof window === 'undefined') return null;
  return window.GgNativeBridge ?? null;
}

export function isAndroidNativeBridgeAvailable(): boolean {
  return Boolean(getBridge());
}

export function setNativeAudioRoute(loudspeaker: boolean): boolean {
  const bridge = getBridge();
  if (!bridge?.setSpeakerphone) return false;
  try {
    bridge.setSpeakerphone(Boolean(loudspeaker));
    return true;
  } catch {
    return false;
  }
}

export function resetNativeAudioRoute(): void {
  const bridge = getBridge();
  if (!bridge?.resetAudioRoute) return;
  try {
    bridge.resetAudioRoute();
  } catch {
    // ignore native audio reset failure
  }
}

export function requestNativeContacts(): Promise<NativePickedContact[] | null> {
  const bridge = getBridge();
  if (!bridge?.requestContactsSync) {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      window.__ggOnNativeContactsResult = undefined;
      reject(new Error('Contact permission request timed out. Please try again.'));
    }, 60_000);

    window.__ggOnNativeContactsResult = (json: string, error?: string) => {
      window.clearTimeout(timeoutId);
      window.__ggOnNativeContactsResult = undefined;
      if (error) {
        reject(new Error(error));
        return;
      }
      try {
        const parsed = JSON.parse(json || '[]') as Array<{
          name?: string;
          phone?: string;
        }>;
        const clean = (Array.isArray(parsed) ? parsed : [])
          .map((item) => ({
            name: item?.name ? String(item.name).trim() : undefined,
            phone: String(item?.phone || '').trim(),
          }))
          .filter((item) => item.phone.replace(/\D/g, '').length >= 7);
        resolve(clean);
      } catch {
        reject(new Error('Could not parse synced phone contacts.'));
      }
    };

    try {
      bridge.requestContactsSync?.();
    } catch (err) {
      window.clearTimeout(timeoutId);
      window.__ggOnNativeContactsResult = undefined;
      reject(
        err instanceof Error
          ? err
          : new Error('Could not open Android contacts permission.')
      );
    }
  });
}

export function requestNativeNotificationPermission(): Promise<
  NotificationPermission | null
> {
  const bridge = getBridge();
  if (!bridge?.requestNotificationPermission) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const timeoutId = window.setTimeout(() => {
      window.__ggOnNativeNotificationPermission = undefined;
      resolve(null);
    }, 20_000);

    window.__ggOnNativeNotificationPermission = (state: string) => {
      window.clearTimeout(timeoutId);
      window.__ggOnNativeNotificationPermission = undefined;
      if (state === 'granted' || state === 'denied' || state === 'default') {
        resolve(state);
      } else {
        resolve(null);
      }
    };

    try {
      bridge.requestNotificationPermission?.();
    } catch {
      window.clearTimeout(timeoutId);
      window.__ggOnNativeNotificationPermission = undefined;
      resolve(null);
    }
  });
}

export function showNativeIncomingCallNotification(
  callId: string,
  callerName: string,
  mode: 'audio' | 'video'
): boolean {
  const bridge = getBridge();
  if (!bridge?.showIncomingCallNotification) return false;
  try {
    bridge.showIncomingCallNotification(callId, callerName, mode);
    return true;
  } catch {
    return false;
  }
}

export function cancelNativeIncomingCallNotification(callId?: string): void {
  const bridge = getBridge();
  if (!bridge?.cancelIncomingCallNotification) return;
  try {
    bridge.cancelIncomingCallNotification(callId || '');
  } catch {
    // ignore
  }
}
