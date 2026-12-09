import { isNativeCapacitorApp } from './appMode';

export type MediaRequestKind = 'audio' | 'video' | 'camera';

export interface MediaPermissionStates {
  microphone: PermissionState | 'unsupported';
  camera: PermissionState | 'unsupported';
}

export type DetailedMediaErrorCode =
  | 'permission-denied'
  | 'granted-blocked'
  | 'not-found'
  | 'device-busy'
  | 'overconstrained'
  | 'insecure'
  | 'aborted'
  | 'unsupported'
  | 'unknown';

export interface DetailedMediaError {
  code: DetailedMediaErrorCode;
  message: string;
}

async function safeQueryPermission(
  name: 'microphone' | 'camera'
): Promise<PermissionState | 'unsupported'> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.permissions ||
    typeof navigator.permissions.query !== 'function'
  ) {
    return 'unsupported';
  }
  try {
    const status = await navigator.permissions.query({
      name: name as PermissionName,
    });
    return status.state;
  } catch {
    return 'unsupported';
  }
}

export async function checkMediaPermissionsState(): Promise<MediaPermissionStates> {
  const [microphone, camera] = await Promise.all([
    safeQueryPermission('microphone'),
    safeQueryPermission('camera'),
  ]);
  return { microphone, camera };
}

function getDomErrorName(err: unknown): string {
  if (err && typeof err === 'object' && 'name' in err) {
    return String((err as { name?: unknown }).name || '');
  }
  return '';
}

export function mapDetailedMediaError(
  err: unknown,
  kind: MediaRequestKind,
  permStates?: MediaPermissionStates
): DetailedMediaError {
  const name = getDomErrorName(err);
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    const micState = permStates?.microphone ?? 'unsupported';
    const camState = permStates?.camera ?? 'unsupported';
    const isStandalonePwa =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true);
    const isNativeApk = isNativeCapacitorApp();
    const isInIframe =
      !isNativeApk &&
      typeof window !== 'undefined' &&
      window.self !== window.top;

    const relevantGranted =
      kind === 'audio'
        ? micState === 'granted'
        : kind === 'camera'
          ? camState === 'granted'
          : micState === 'granted' && camState === 'granted';

    if (relevantGranted) {
      return {
        code: 'granted-blocked',
        message:
          kind === 'audio'
            ? isNativeApk
              ? 'Microphone access was blocked by the device or another active call app. Check Phone Settings > Apps > GG MESSAGE > Permissions > Microphone and tap Retry.'
              : 'Microphone is allowed in the browser, but the device or Android/OS app permission blocked it. Check Phone Settings > Apps > Chrome > Permissions > Microphone, close other call apps, and tap Retry.'
            : isNativeApk
              ? 'Camera and microphone access were blocked by the device or another active app. Check Phone Settings > Apps > GG MESSAGE > Permissions and tap Retry.'
              : 'Camera and microphone are allowed in the browser, but the device or Android/OS app permission blocked activation. Check Phone Settings > Apps > Chrome > Permissions, close other camera/call apps, and tap Retry.',
      };
    }

    if (isInIframe) {
      const targetLabel =
        kind === 'audio'
          ? 'Microphone'
          : kind === 'camera'
            ? 'Camera'
            : 'Camera or microphone';
      return {
        code: 'permission-denied',
        message: `${targetLabel} permission is blocked inside this embedded preview. Open message.glamourgalleria.top directly in Chrome or Safari and tap Retry.`,
      };
    }

    const pwaHint = isNativeApk
      ? 'Open Phone Settings > Apps > GG MESSAGE > Permissions, allow Microphone & Camera, then tap Retry.'
      : isStandalonePwa
        ? 'Open Chrome > ⋮ > Settings > Site settings (and Phone Settings > Apps > Chrome > Permissions), allow access, then tap Retry.'
        : 'Tap the tune/lock icon in your browser address bar (or Chrome Settings > Site settings) and Phone App Permissions, allow access, and tap Retry.';

    if (kind === 'video') {
      if (micState === 'granted' && camState !== 'granted') {
        return {
          code: 'permission-denied',
          message: `Camera permission is blocked (Microphone is allowed). ${pwaHint}`,
        };
      }
      if (camState === 'granted' && micState !== 'granted') {
        return {
          code: 'permission-denied',
          message: `Microphone permission is blocked (Camera is allowed). ${pwaHint}`,
        };
      }
      return {
        code: 'permission-denied',
        message: `Camera or microphone permission is blocked. ${pwaHint}`,
      };
    }

    return {
      code: 'permission-denied',
      message:
        kind === 'audio'
          ? `Microphone permission is blocked. ${pwaHint}`
          : `Camera permission is blocked. ${pwaHint}`,
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'not-found',
      message:
        kind === 'audio'
          ? 'No microphone was detected on this device.'
          : kind === 'camera'
            ? 'No camera was detected on this device.'
            : 'No working camera or microphone was detected on this device.',
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'device-busy',
      message:
        kind === 'audio'
          ? 'Your microphone is currently busy or used by another app/tab. Close the other app and tap Retry.'
          : 'Your camera or microphone is currently busy or locked by another app/tab. Close it and tap Retry.',
    };
  }

  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'overconstrained',
      message:
        kind === 'audio'
          ? 'This device microphone rejected the requested audio format. Tap Retry to connect with standard settings.'
          : 'This device camera rejected the requested resolution. Tap Retry to connect with standard camera settings.',
    };
  }

  if (name === 'AbortError') {
    return {
      code: 'aborted',
      message:
        'Media setup was interrupted before the device became ready. Please tap Retry.',
    };
  }

  if (name === 'SecurityError') {
    return {
      code: 'insecure',
      message:
        'Camera and microphone access require a secure HTTPS connection.',
    };
  }

  if (name === 'TypeError' && !navigator?.mediaDevices?.getUserMedia) {
    return {
      code: 'unsupported',
      message:
        'This browser or embedded webview does not expose camera/microphone capture. Open in Chrome or Safari over HTTPS.',
    };
  }

  return {
    code: 'unknown',
    message:
      rawMessage ||
      (kind === 'camera'
        ? 'Could not start the camera right now.'
        : 'Could not start microphone/camera capture right now.'),
  };
}

export function getNetworkAwareVideoConstraints(
  facingMode: 'user' | 'environment'
): MediaTrackConstraints {
  const navConn =
    typeof navigator !== 'undefined'
      ? (
          navigator as Navigator & {
            connection?: {
              effectiveType?: string;
              downlink?: number;
              saveData?: boolean;
            };
          }
        ).connection
      : undefined;

  const effectiveType = String(navConn?.effectiveType || '').toLowerCase();
  const downlink = Number(navConn?.downlink || 0);
  const saveData = Boolean(navConn?.saveData);

  if (
    saveData ||
    effectiveType === 'slow-2g' ||
    effectiveType === '2g' ||
    (downlink > 0 && downlink < 0.6)
  ) {
    return {
      facingMode,
      width: { ideal: 640, min: 160 },
      height: { ideal: 360, min: 120 },
      frameRate: { ideal: 20, min: 10 },
    };
  }

  if (effectiveType === '3g' || (downlink > 0 && downlink < 2.2)) {
    return {
      facingMode,
      width: { ideal: 1280, min: 160 },
      height: { ideal: 720, min: 120 },
      frameRate: { ideal: 24, min: 12 },
    };
  }

  return {
    facingMode,
    width: { ideal: 1920, min: 160 },
    height: { ideal: 1080, min: 120 },
    frameRate: { ideal: 30, min: 12 },
  };
}

/**
 * MUST be invoked directly inside a user-gesture handler (click/tap) without
 * preceding async awaits so transient user activation is preserved across
 * Android Chrome, iOS Safari, and installed PWAs/WebAPKs.
 */
export async function requestUserMediaStream(
  kind: MediaRequestKind,
  options?: { facingMode?: 'user' | 'environment' }
): Promise<MediaStream> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    throw new Error(
      'Live media requires a modern HTTPS browser with microphone/camera support.'
    );
  }

  const isVideoCall = kind === 'video';
  const wantAudio = kind === 'audio' || kind === 'video';
  const wantVideo = kind === 'video' || kind === 'camera';

  const audioConstraints: MediaTrackConstraints | boolean = wantAudio
    ? {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      }
    : false;

  const primaryConstraints: MediaStreamConstraints =
    kind === 'audio'
      ? { audio: audioConstraints, video: false }
      : kind === 'camera'
        ? {
            audio: false,
            video: { facingMode: options?.facingMode || 'environment' },
          }
        : {
            audio: audioConstraints,
            video: isVideoCall
              ? getNetworkAwareVideoConstraints(options?.facingMode || 'user')
              : false,
          };

  try {
    return await navigator.mediaDevices.getUserMedia(primaryConstraints);
  } catch (primaryErr) {
    const primaryName = getDomErrorName(primaryErr);

    // Retry immediately with bare boolean constraints if hardware/constraints rejected facingMode
    if (
      primaryName === 'OverconstrainedError' ||
      primaryName === 'ConstraintNotSatisfiedError' ||
      primaryName === 'AbortError'
    ) {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: wantAudio,
          video: wantVideo,
        });
      } catch (fallbackErr) {
        const permStates = await checkMediaPermissionsState();
        throw new Error(
          mapDetailedMediaError(fallbackErr, kind, permStates).message
        );
      }
    }

    const permStates = await checkMediaPermissionsState();
    throw new Error(
      mapDetailedMediaError(primaryErr, kind, permStates).message
    );
  }
}

export function formatCallFailureMessage(
  err: unknown,
  fallbackMessage: string
): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  // Preserve already-classified media permission & device errors verbatim
  if (
    lower.includes('permission') ||
    lower.includes('microphone') ||
    lower.includes('camera') ||
    lower.includes('currently busy') ||
    lower.includes('no working') ||
    lower.includes('https')
  ) {
    return raw;
  }

  if (
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    lower.includes('network') ||
    lower.includes('offline') ||
    lower.includes('unavailable') ||
    lower.includes('failed to fetch') ||
    lower.includes('timeout') ||
    lower.includes('ice')
  ) {
    return 'Network connection error while connecting the call. Check your internet connection and tap Retry.';
  }

  return raw || fallbackMessage;
}
