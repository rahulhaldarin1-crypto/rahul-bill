import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';

export interface NativePickedContact {
  name?: string;
  phone: string;
}

export interface NativeLaunchAction {
  action: 'accept_call' | 'open_call' | 'open_thread' | 'open_messages';
  callId?: string;
  threadId?: string;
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
  showMessageNotification?: (
    threadId: string,
    senderName: string,
    previewText: string
  ) => void;
  cancelMessageNotification?: (threadId: string) => void;
  syncSignedInUser?: (userId: string, userName: string) => void;
  clearSignedInUser?: () => void;
  consumePendingLaunchIntent?: () => string;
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
  return Boolean(getBridge()) || Capacitor.isNativePlatform();
}

export function isCapacitorNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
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

let capacitorNotifInitDone = false;

export async function ensureCapacitorNotificationListeners(): Promise<void> {
  if (!Capacitor.isNativePlatform() || capacitorNotifInitDone) return;
  capacitorNotifInitDone = true;

  try {
    await LocalNotifications.createChannel({
      id: 'gg_incoming_calls_v2',
      name: 'Incoming GG MESSAGE Calls',
      description: 'High-priority incoming call notifications',
      importance: 5,
      visibility: 1,
      vibration: true,
    });
  } catch {
    // ignore channel creation failure on non-Android or older OS
  }

  try {
    await LocalNotifications.createChannel({
      id: 'gg_messages_v2',
      name: 'GG MESSAGE Chats',
      description: 'New chat message notifications',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch {
    // ignore channel creation failure
  }

  try {
    await LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (performed) => {
        const extra = (performed?.notification?.extra || {}) as Record<
          string,
          unknown
        >;
        const action = String(extra.ggAction || extra.action || '').trim() as
          | NativeLaunchAction['action']
          | '';
        const callId = extra.callId ? String(extra.callId).trim() : undefined;
        const threadId = extra.threadId
          ? String(extra.threadId).trim()
          : undefined;
        if (!action && !callId && !threadId) return;
        const detail: NativeLaunchAction = {
          action:
            action ||
            (callId ? 'open_call' : threadId ? 'open_thread' : 'open_messages'),
          callId,
          threadId,
        };
        window.dispatchEvent(
          new CustomEvent<NativeLaunchAction>('gg-native-call-intent', {
            detail,
          })
        );
      }
    );
  } catch {
    // ignore local notification listener errors
  }

  try {
    await PushNotifications.addListener(
      'pushNotificationActionPerformed',
      (actionEvent) => {
        const data = (actionEvent?.notification?.data || {}) as Record<
          string,
          unknown
        >;
        const action = String(data.ggAction || data.action || '').trim() as
          | NativeLaunchAction['action']
          | '';
        const callId = data.callId ? String(data.callId).trim() : undefined;
        const threadId = data.threadId ? String(data.threadId).trim() : undefined;
        if (!action && !callId && !threadId) return;
        const detail: NativeLaunchAction = {
          action:
            action ||
            (callId ? 'open_call' : threadId ? 'open_thread' : 'open_messages'),
          callId,
          threadId,
        };
        window.dispatchEvent(
          new CustomEvent<NativeLaunchAction>('gg-native-call-intent', {
            detail,
          })
        );
      }
    );
    await PushNotifications.addListener('registrationError', () => undefined);
  } catch {
    // ignore push setup failure if FCM isn't bundled
  }
}

export function requestNativeNotificationPermission(): Promise<
  NotificationPermission | null
> {
  const bridge = getBridge();
  void ensureCapacitorNotificationListeners();

  if (Capacitor.isNativePlatform()) {
    void LocalNotifications.requestPermissions()
      .then((res) => {
        if (res.display === 'granted') {
          void PushNotifications.checkPermissions()
            .then((pushPerm) => {
              if (pushPerm.receive === 'prompt') {
                return PushNotifications.requestPermissions();
              }
              return pushPerm;
            })
            .catch(() => undefined);
        }
        return res;
      })
      .catch(() => undefined);
  }

  if (!bridge?.requestNotificationPermission) {
    if (Capacitor.isNativePlatform()) {
      return LocalNotifications.requestPermissions()
        .then((res) =>
          res.display === 'granted'
            ? ('granted' as const)
            : res.display === 'denied'
              ? ('denied' as const)
              : ('default' as const)
        )
        .catch(() => null);
    }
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
  if (bridge?.showIncomingCallNotification) {
    try {
      bridge.showIncomingCallNotification(callId, callerName, mode);
      return true;
    } catch {
      // fall through to LocalNotifications
    }
  }
  if (Capacitor.isNativePlatform()) {
    void ensureCapacitorNotificationListeners();
    void LocalNotifications.schedule({
      notifications: [
        {
          id: 4401,
          channelId: 'gg_incoming_calls_v2',
          title: `Incoming GG MESSAGE ${mode === 'video' ? 'Video Call' : 'Audio Call'}`,
          body: `${callerName || 'Customer'} is calling you. Tap to answer.`,
          ongoing: true,
          autoCancel: false,
          extra: {
            ggAction: 'open_call',
            callId,
          },
        },
      ],
    }).catch(() => undefined);
    return true;
  }
  return false;
}

export function cancelNativeIncomingCallNotification(callId?: string): void {
  const bridge = getBridge();
  if (bridge?.cancelIncomingCallNotification) {
    try {
      bridge.cancelIncomingCallNotification(callId || '');
    } catch {
      // ignore
    }
  }
  if (Capacitor.isNativePlatform()) {
    void LocalNotifications.cancel({
      notifications: [{ id: 4401 }],
    }).catch(() => undefined);
  }
}

function hashThreadToNotifId(threadId: string): number {
  let hash = 0;
  for (let i = 0; i < threadId.length; i += 1) {
    hash = (hash * 31 + threadId.charCodeAt(i)) | 0;
  }
  return 5100 + (Math.abs(hash) % 10000);
}

export function showNativeMessageNotification(
  threadId: string,
  senderName: string,
  previewText: string
): boolean {
  const bridge = getBridge();
  if (bridge?.showMessageNotification) {
    try {
      bridge.showMessageNotification(threadId, senderName, previewText);
      return true;
    } catch {
      // fall through to LocalNotifications
    }
  }
  if (Capacitor.isNativePlatform()) {
    void ensureCapacitorNotificationListeners();
    void LocalNotifications.schedule({
      notifications: [
        {
          id: hashThreadToNotifId(threadId),
          channelId: 'gg_messages_v2',
          title: senderName || 'Customer',
          body: previewText || 'Sent a message',
          autoCancel: true,
          extra: {
            ggAction: 'open_thread',
            threadId,
          },
        },
      ],
    }).catch(() => undefined);
    return true;
  }
  return false;
}

export function cancelNativeMessageNotification(threadId?: string): void {
  const bridge = getBridge();
  if (bridge?.cancelMessageNotification) {
    try {
      bridge.cancelMessageNotification(threadId || '');
    } catch {
      // ignore
    }
  }
  if (Capacitor.isNativePlatform() && threadId) {
    void LocalNotifications.cancel({
      notifications: [{ id: hashThreadToNotifId(threadId) }],
    }).catch(() => undefined);
  }
}

export function syncNativeUserSession(userId: string, userName?: string): void {
  const bridge = getBridge();
  void ensureCapacitorNotificationListeners();
  if (!bridge?.syncSignedInUser) return;
  try {
    const cleanId = String(userId || '').trim();
    if (!cleanId) return;
    bridge.syncSignedInUser(cleanId, String(userName || '').trim() || 'Customer');
  } catch {
    // ignore
  }
}

export function clearNativeUserSession(): void {
  const bridge = getBridge();
  if (!bridge?.clearSignedInUser) return;
  try {
    bridge.clearSignedInUser();
  } catch {
    // ignore
  }
}

export function consumePendingNativeLaunchIntent(): NativeLaunchAction | null {
  const bridge = getBridge();
  if (!bridge?.consumePendingLaunchIntent) return null;
  try {
    const raw = bridge.consumePendingLaunchIntent();
    if (!raw || raw === '{}' || raw === 'null') return null;
    const parsed = JSON.parse(raw) as Partial<NativeLaunchAction>;
    if (!parsed || !parsed.action) return null;
    return {
      action: parsed.action,
      callId: parsed.callId ? String(parsed.callId).trim() : undefined,
      threadId: parsed.threadId ? String(parsed.threadId).trim() : undefined,
    };
  } catch {
    return null;
  }
}

type NativeBackHandler = () => boolean;
const nativeBackHandlers: NativeBackHandler[] = [];

export function registerNativeBackHandler(handler: NativeBackHandler): () => void {
  nativeBackHandlers.push(handler);
  return () => {
    const idx = nativeBackHandlers.lastIndexOf(handler);
    if (idx >= 0) {
      nativeBackHandlers.splice(idx, 1);
    }
  };
}

export function initCapacitorBackButtonListener(
  onPressBackAgainToExit: (message: string) => void
): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => undefined;
  }

  let lastRootBackMs = 0;
  let listenerHandle: PluginListenerHandle | null = null;
  let cancelled = false;

  void CapacitorApp.addListener('backButton', () => {
    for (let i = nativeBackHandlers.length - 1; i >= 0; i -= 1) {
      try {
        if (nativeBackHandlers[i]()) {
          lastRootBackMs = 0;
          return;
        }
      } catch {
        // continue checking lower handlers
      }
    }

    const now = Date.now();
    if (lastRootBackMs > 0 && now - lastRootBackMs <= 2000) {
      void CapacitorApp.exitApp();
      return;
    }

    lastRootBackMs = now;
    onPressBackAgainToExit('Press back again to exit');
  })
    .then((handle) => {
      if (cancelled) {
        void handle.remove();
      } else {
        listenerHandle = handle;
      }
    })
    .catch(() => undefined);

  return () => {
    cancelled = true;
    if (listenerHandle) {
      void listenerHandle.remove().catch(() => undefined);
    }
  };
}
