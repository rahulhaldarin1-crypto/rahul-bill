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

export type NativeAudioRouteMode = 'earpiece' | 'speaker' | 'bluetooth';

interface GgNativeBridgeApi {
  setSpeakerphone?: (enabled: boolean) => void;
  setAudioRouteMode?: (mode: NativeAudioRouteMode) => void;
  isBluetoothAudioAvailable?: () => boolean;
  getCurrentAudioRoute?: () => string;
  setActiveCallContinuity?: (active: boolean, isVideo?: boolean) => void;
  resetAudioRoute?: () => void;
  setProximitySensorEnabled?: (enabled: boolean) => void;
  requestStartupPermissions?: () => void;
  requestContactsSync?: () => void;
  fetchGrantedContactsSilent?: () => void;
  requestSimPhoneNumber?: () => void;
  isIgnoringBatteryOptimizations?: () => boolean;
  requestIgnoreBatteryOptimizations?: () => void;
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
    previewText: string,
    peerId?: string,
    connectionId?: string
  ) => void;
  cancelMessageNotification?: (threadId: string) => void;
  syncSignedInUser?: (userId: string, userName: string) => void;
  clearSignedInUser?: () => void;
  getSignedInUserId?: () => string;
  consumePendingLaunchIntent?: () => string;
  getAppVersionInfo?: () => string;
  openExternalUrl?: (url: string) => boolean;
  clearWebCacheAndReload?: (targetUrl: string) => void;
  downloadAndInstallApk?: (apkUrl: string, versionName: string) => boolean;
  installPendingApk?: () => boolean;
  canRequestPackageInstalls?: () => boolean;
}

declare global {
  interface Window {
    GgNativeBridge?: GgNativeBridgeApi;
    __ggOnNativeContactsResult?: (json: string, error?: string) => void;
    __ggOnNativeNotificationPermission?: (state: string) => void;
    __ggOnNativeStartupPermissionsResult?: (json: string) => void;
    __ggOnNativeSimPhoneResult?: (phone: string, error?: string) => void;
    __ggOnNativeProximityState?: (isNear: boolean) => void;
    __ggOnNativeApkUpdateStatus?: (json: string) => void;
    __ggOnNativeAudioRouteChanged?: (json: string) => void;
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
  if (bridge?.setAudioRouteMode) {
    try {
      bridge.setAudioRouteMode(loudspeaker ? 'speaker' : 'earpiece');
      return true;
    } catch {
      // fall through
    }
  }
  if (!bridge?.setSpeakerphone) return false;
  try {
    bridge.setSpeakerphone(Boolean(loudspeaker));
    return true;
  } catch {
    return false;
  }
}

export function setNativeAudioRouteMode(mode: NativeAudioRouteMode): boolean {
  const bridge = getBridge();
  if (bridge?.setAudioRouteMode) {
    try {
      bridge.setAudioRouteMode(mode);
      return true;
    } catch {
      // fall through
    }
  }
  if (mode !== 'bluetooth' && bridge?.setSpeakerphone) {
    try {
      bridge.setSpeakerphone(mode === 'speaker');
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function isNativeBluetoothAvailable(): boolean {
  const bridge = getBridge();
  if (!bridge?.isBluetoothAudioAvailable) return false;
  try {
    return Boolean(bridge.isBluetoothAudioAvailable());
  } catch {
    return false;
  }
}

export function subscribeNativeAudioRouteState(
  onUpdate: (state: { bluetoothAvailable: boolean; route: NativeAudioRouteMode }) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const prevHandler = window.__ggOnNativeAudioRouteChanged;
  window.__ggOnNativeAudioRouteChanged = (json: string) => {
    try {
      const parsed = JSON.parse(json || '{}') as {
        bluetoothAvailable?: boolean;
        route?: string;
      };
      const rawRoute = String(parsed.route || '').trim();
      const route: NativeAudioRouteMode =
        rawRoute === 'bluetooth' || rawRoute === 'speaker' ? rawRoute : 'earpiece';
      onUpdate({
        bluetoothAvailable: Boolean(parsed.bluetoothAvailable),
        route,
      });
    } catch {
      // ignore malformed native audio route event
    }
  };
  return () => {
    window.__ggOnNativeAudioRouteChanged = prevHandler;
  };
}

export function setNativeActiveCallContinuity(
  active: boolean,
  isVideo = false
): void {
  const bridge = getBridge();
  if (!bridge?.setActiveCallContinuity) return;
  try {
    bridge.setActiveCallContinuity(Boolean(active), Boolean(isVideo));
  } catch {
    // ignore native continuity failure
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

export function setNativeProximitySensorEnabled(enabled: boolean): boolean {
  const bridge = getBridge();
  if (!bridge?.setProximitySensorEnabled) return false;
  try {
    bridge.setProximitySensorEnabled(Boolean(enabled));
    return true;
  } catch {
    return false;
  }
}

export function subscribeProximitySensorState(
  onNearChange: (isNear: boolean) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;

  const prevHandler = window.__ggOnNativeProximityState;
  window.__ggOnNativeProximityState = (isNear: boolean) => {
    onNearChange(Boolean(isNear));
  };

  let webSensor: {
    near?: boolean;
    addEventListener?: (evt: string, fn: () => void) => void;
    removeEventListener?: (evt: string, fn: () => void) => void;
    start?: () => void;
    stop?: () => void;
  } | null = null;
  let onWebReading: (() => void) | null = null;

  try {
    const ProximityCtor = (
      window as unknown as {
        ProximitySensor?: new (opts?: { frequency?: number }) => typeof webSensor;
      }
    ).ProximitySensor;
    if (typeof ProximityCtor === 'function') {
      const sensor = new ProximityCtor({ frequency: 5 });
      if (sensor && typeof sensor.start === 'function') {
        webSensor = sensor;
        onWebReading = () => {
          onNearChange(Boolean(sensor.near));
        };
        sensor.addEventListener?.('reading', onWebReading);
        sensor.start();
      }
    }
  } catch {
    // Web ProximitySensor is optional/experimental
  }

  return () => {
    if (window.__ggOnNativeProximityState) {
      window.__ggOnNativeProximityState = prevHandler;
    }
    if (webSensor) {
      try {
        if (onWebReading) {
          webSensor.removeEventListener?.('reading', onWebReading);
        }
        webSensor.stop?.();
      } catch {
        // ignore web sensor stop error
      }
    }
    onNearChange(false);
  };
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

export function fetchGrantedNativeContactsSilent(): Promise<NativePickedContact[] | null> {
  const bridge = getBridge();
  if (!bridge?.fetchGrantedContactsSilent) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const timeoutId = window.setTimeout(() => {
      window.__ggOnNativeContactsResult = undefined;
      resolve(null);
    }, 10_000);

    window.__ggOnNativeContactsResult = (json: string, error?: string) => {
      window.clearTimeout(timeoutId);
      window.__ggOnNativeContactsResult = undefined;
      if (error) {
        resolve(null);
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
        resolve(null);
      }
    };

    try {
      bridge.fetchGrantedContactsSilent?.();
    } catch {
      window.clearTimeout(timeoutId);
      window.__ggOnNativeContactsResult = undefined;
      resolve(null);
    }
  });
}

export interface StartupPermissionResult {
  notifications: 'granted' | 'denied';
  contacts: 'granted' | 'denied';
}

export function requestStartupAppPermissions(): Promise<StartupPermissionResult | null> {
  const bridge = getBridge();
  void ensureCapacitorNotificationListeners();

  if (bridge?.requestStartupPermissions) {
    return new Promise((resolve) => {
      const timeoutId = window.setTimeout(() => {
        window.__ggOnNativeStartupPermissionsResult = undefined;
        resolve(null);
      }, 30_000);

      window.__ggOnNativeStartupPermissionsResult = (json: string) => {
        window.clearTimeout(timeoutId);
        window.__ggOnNativeStartupPermissionsResult = undefined;
        try {
          const parsed = JSON.parse(json || '{}') as Partial<StartupPermissionResult>;
          resolve({
            notifications: parsed.notifications === 'granted' ? 'granted' : 'denied',
            contacts: parsed.contacts === 'granted' ? 'granted' : 'denied',
          });
        } catch {
          resolve(null);
        }
      };

      try {
        bridge.requestStartupPermissions?.();
      } catch {
        window.clearTimeout(timeoutId);
        window.__ggOnNativeStartupPermissionsResult = undefined;
        resolve(null);
      }
    });
  }

  if (Capacitor.isNativePlatform()) {
    return LocalNotifications.requestPermissions()
      .then((res) => ({
        notifications: (res.display === 'granted' ? 'granted' : 'denied') as 'granted' | 'denied',
        contacts: 'denied' as const,
      }))
      .catch(() => null);
  }

  return Promise.resolve(null);
}

export function requestNativeSimPhoneNumber(): Promise<string | null> {
  const bridge = getBridge();
  if (!bridge?.requestSimPhoneNumber) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const timeoutId = window.setTimeout(() => {
      window.__ggOnNativeSimPhoneResult = undefined;
      resolve(null);
    }, 20_000);

    window.__ggOnNativeSimPhoneResult = (phone: string) => {
      window.clearTimeout(timeoutId);
      window.__ggOnNativeSimPhoneResult = undefined;
      const clean = String(phone || '').trim();
      resolve(clean.replace(/\D/g, '').length >= 7 ? clean : null);
    };

    try {
      bridge.requestSimPhoneNumber?.();
    } catch {
      window.clearTimeout(timeoutId);
      window.__ggOnNativeSimPhoneResult = undefined;
      resolve(null);
    }
  });
}

export function isBatteryOptimizationIgnored(): boolean {
  const bridge = getBridge();
  if (!bridge?.isIgnoringBatteryOptimizations) return true;
  try {
    return Boolean(bridge.isIgnoringBatteryOptimizations());
  } catch {
    return true;
  }
}

export function requestIgnoreBatteryOptimization(): boolean {
  const bridge = getBridge();
  if (!bridge?.requestIgnoreBatteryOptimizations) return false;
  try {
    bridge.requestIgnoreBatteryOptimizations();
    return true;
  } catch {
    return false;
  }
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
  previewText: string,
  peerId?: string,
  connectionId?: string
): boolean {
  const bridge = getBridge();
  if (bridge?.showMessageNotification) {
    try {
      if (bridge.showMessageNotification.length >= 5) {
        bridge.showMessageNotification(
          threadId,
          senderName,
          previewText,
          peerId || '',
          connectionId || ''
        );
      } else {
        bridge.showMessageNotification(threadId, senderName, previewText);
      }
      return true;
    } catch {
      try {
        bridge.showMessageNotification(threadId, senderName, previewText);
        return true;
      } catch {
        // fall through to LocalNotifications
      }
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
            peerId: peerId || '',
            connectionId: connectionId || '',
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

export function getNativeSignedInUserId(): string | null {
  const bridge = getBridge();
  if (!bridge?.getSignedInUserId) return null;
  try {
    const clean = String(bridge.getSignedInUserId() || '').trim();
    return clean || null;
  } catch {
    return null;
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

export interface NativeAppVersionInfo {
  versionCode: number;
  versionName: string;
}

export interface NativeApkUpdateInfo {
  installedVersionCode: number;
  installedVersionName: string;
  latestVersionCode: number;
  latestVersionName: string;
  apkUrl: string;
  releaseNotes?: string;
  forceUpdate: boolean;
}

export async function getInstalledNativeAppVersion(): Promise<NativeAppVersionInfo | null> {
  if (!Capacitor.isNativePlatform()) {
    return null;
  }

  const bridge = getBridge();
  if (bridge?.getAppVersionInfo) {
    try {
      const raw = bridge.getAppVersionInfo();
      if (raw) {
        const parsed = JSON.parse(raw) as {
          versionCode?: number | string;
          versionName?: string;
        };
        const code = Number.parseInt(String(parsed?.versionCode ?? ''), 10);
        const name = String(parsed?.versionName || '').trim();
        if (Number.isInteger(code) && code > 0) {
          return {
            versionCode: code,
            versionName: name || `${code}.0`,
          };
        }
      }
    } catch {
      // fall through to Capacitor App plugin
    }
  }

  try {
    const info = await CapacitorApp.getInfo();
    const code = Number.parseInt(String(info?.build ?? ''), 10);
    const name = String(info?.version || '').trim();
    if (Number.isInteger(code) && code > 0) {
      return {
        versionCode: code,
        versionName: name || `${code}.0`,
      };
    }
  } catch {
    // ignore native app info failure
  }

  return null;
}

export interface NativeApkUpdateStatus {
  state: 'idle' | 'downloading' | 'permission_required' | 'installing' | 'error';
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  message: string;
}

export function hasNativeInAppApkUpdater(): boolean {
  const bridge = getBridge();
  return Boolean(bridge?.downloadAndInstallApk);
}

export function subscribeNativeApkUpdateStatus(
  onStatus: (status: NativeApkUpdateStatus) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const prevHandler = window.__ggOnNativeApkUpdateStatus;
  window.__ggOnNativeApkUpdateStatus = (json: string) => {
    try {
      const parsed = JSON.parse(json || '{}') as Partial<NativeApkUpdateStatus>;
      const rawState = parsed.state;
      const state: NativeApkUpdateStatus['state'] =
        rawState === 'downloading' ||
        rawState === 'permission_required' ||
        rawState === 'installing' ||
        rawState === 'error'
          ? rawState
          : 'idle';
      onStatus({
        state,
        progress: Math.max(0, Math.min(100, Number(parsed.progress) || 0)),
        downloadedBytes: Math.max(0, Number(parsed.downloadedBytes) || 0),
        totalBytes: Math.max(0, Number(parsed.totalBytes) || 0),
        message: String(parsed.message || '').trim(),
      });
    } catch {
      // ignore malformed native update status JSON
    }
  };
  return () => {
    window.__ggOnNativeApkUpdateStatus = prevHandler;
  };
}

export function startNativeApkUpdate(
  apkUrl: string,
  versionName = ''
): boolean {
  const clean = String(apkUrl || '').trim();
  if (!clean.startsWith('https://')) {
    return false;
  }
  const bridge = getBridge();
  if (bridge?.downloadAndInstallApk) {
    try {
      return Boolean(bridge.downloadAndInstallApk(clean, String(versionName || '').trim()));
    } catch {
      return false;
    }
  }
  return false;
}

export function retryNativePendingApkInstall(): boolean {
  const bridge = getBridge();
  if (!bridge?.installPendingApk) return false;
  try {
    return Boolean(bridge.installPendingApk());
  } catch {
    return false;
  }
}

export function openNativeExternalUrl(url: string): boolean {
  const clean = String(url || '').trim();
  if (!clean.startsWith('https://')) {
    return false;
  }
  const bridge = getBridge();
  if (bridge?.openExternalUrl) {
    try {
      if (bridge.openExternalUrl(clean)) {
        return true;
      }
    } catch {
      // fall through cleanly
    }
  }
  return false;
}

export async function checkForNativeApkUpdate(
  manifestPath = '/apk-version.json'
): Promise<NativeApkUpdateInfo | null> {
  if (!Capacitor.isNativePlatform()) {
    return null;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const installed = await getInstalledNativeAppVersion();
  if (!installed) {
    return null;
  }

  try {
    const separator = manifestPath.includes('?') ? '&' : '?';
    const resp = await fetch(`${manifestPath}${separator}t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!resp.ok) {
      return null;
    }
    const data = (await resp.json()) as {
      latestVersionCode?: number | string;
      latestVersionName?: string;
      apkUrl?: string;
      releaseNotes?: string;
      forceUpdate?: boolean;
    };

    const latestCode = Number.parseInt(String(data?.latestVersionCode ?? ''), 10);
    const latestName = String(data?.latestVersionName || '').trim();
    const apkUrl = String(data?.apkUrl || '').trim();
    const releaseNotes = String(data?.releaseNotes || '').trim();
    const forceUpdate = Boolean(data?.forceUpdate);

    if (
      !Number.isInteger(latestCode) ||
      latestCode <= 0 ||
      !apkUrl.startsWith('https://') ||
      latestCode <= installed.versionCode
    ) {
      return null;
    }

    return {
      installedVersionCode: installed.versionCode,
      installedVersionName: installed.versionName,
      latestVersionCode: latestCode,
      latestVersionName: latestName || `v${latestCode}`,
      apkUrl,
      releaseNotes: releaseNotes || undefined,
      forceUpdate,
    };
  } catch {
    return null;
  }
}

export function initCapacitorResumeOtaCheck(): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => undefined;
  }

  let listenerHandle: PluginListenerHandle | null = null;
  let cancelled = false;
  let lastCheckedAt = 0;
  let checkInFlight = false;

  const isUserInSensitiveActivity = (): boolean => {
    return Boolean(
      document.querySelector('[aria-label="Active call"]') ||
        document.querySelector('[aria-label="Minimized active call"]') ||
        document.querySelector('[aria-label="Incoming call"]') ||
        document.querySelector('[aria-label="Incoming GG MESSAGE Call"]') ||
        document.querySelector('[aria-label="Stop recording"]')
    );
  };

  const normalizeAssetPath = (raw: string): string => {
    const clean = String(raw || '').trim();
    if (!clean) return '';
    try {
      return new URL(clean, window.location.origin).pathname;
    } catch {
      return clean;
    }
  };

  const checkLiveBundleVersion = async () => {
    if (cancelled || checkInFlight) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const now = Date.now();
    if (lastCheckedAt > 0 && now - lastCheckedAt < 15_000) return;
    if (isUserInSensitiveActivity()) return;

    lastCheckedAt = now;
    checkInFlight = true;

    try {
      const currentScript = document.querySelector<HTMLScriptElement>(
        'script[type="module"][src*="/assets/index-"]'
      );
      const currentStyle = document.querySelector<HTMLLinkElement>(
        'link[rel="stylesheet"][href*="/assets/index-"]'
      );
      const currentJs = normalizeAssetPath(currentScript?.getAttribute('src') || '');
      const currentCss = normalizeAssetPath(currentStyle?.getAttribute('href') || '');
      if (!currentJs) return;

      const resp = await fetch(`/index.html?gg_ota=${now}`, { cache: 'no-store' });
      if (!resp.ok) return;
      const html = await resp.text();
      const jsMatch = html.match(/\/assets\/index-[^"'\s>]+\.js/);
      const cssMatch = html.match(/\/assets\/index-[^"'\s>]+\.css/);
      const nextJs = normalizeAssetPath(jsMatch?.[0] || '');
      const nextCss = normalizeAssetPath(cssMatch?.[0] || '');

      const bundleChanged =
        (Boolean(nextJs) && nextJs !== currentJs) ||
        (Boolean(currentCss) && Boolean(nextCss) && nextCss !== currentCss);

      if (!bundleChanged || isUserInSensitiveActivity()) {
        return;
      }

      const targetSignature = `${nextJs}|${nextCss}`;
      try {
        if (window.sessionStorage.getItem('gg_ota_reloaded_bundle') === targetSignature) {
          return;
        }
        window.sessionStorage.setItem('gg_ota_reloaded_bundle', targetSignature);
      } catch {
        // continue if sessionStorage is restricted
      }

      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('gg_v', String(now));

      const bridge = getBridge();
      if (bridge?.clearWebCacheAndReload) {
        bridge.clearWebCacheAndReload(nextUrl.toString());
      } else {
        window.location.replace(nextUrl.toString());
      }
    } catch {
      // Ignore network/offline errors cleanly
    } finally {
      checkInFlight = false;
    }
  };

  const initialTimer = window.setTimeout(() => {
    void checkLiveBundleVersion();
  }, 1400);

  const onOnlineOrVisible = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    void checkLiveBundleVersion();
  };
  window.addEventListener('online', onOnlineOrVisible);
  document.addEventListener('visibilitychange', onOnlineOrVisible);

  void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      void checkLiveBundleVersion();
    }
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
    window.clearTimeout(initialTimer);
    window.removeEventListener('online', onOnlineOrVisible);
    document.removeEventListener('visibilitychange', onOnlineOrVisible);
    if (listenerHandle) {
      void listenerHandle.remove().catch(() => undefined);
    }
  };
}
