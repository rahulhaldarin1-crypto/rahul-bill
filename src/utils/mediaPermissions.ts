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
    const relevantGranted =
      kind === 'audio'
        ? permStates?.microphone === 'granted'
        : kind === 'camera'
          ? permStates?.camera === 'granted'
          : permStates?.microphone === 'granted' && permStates?.camera === 'granted';

    if (relevantGranted) {
      return {
        code: 'granted-blocked',
        message:
          kind === 'audio'
            ? 'Microphone permission is already allowed, but the browser or device blocked activation. Close other apps using the mic, check OS privacy switches, and tap Retry.'
            : 'Camera/microphone permission is already allowed, but the device or OS privacy switch blocked activation. Close other camera/call apps and tap Retry.',
      };
    }

    return {
      code: 'permission-denied',
      message:
        kind === 'audio'
          ? 'Microphone permission is blocked. Tap the lock/settings icon in your browser address bar, allow Microphone, and tap Retry.'
          : kind === 'camera'
            ? 'Camera permission is blocked. Allow Camera access in your browser site settings and tap Retry.'
            : 'Camera or microphone permission is blocked. Allow Camera and Microphone in your browser site settings and tap Retry.',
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

  const primaryConstraints: MediaStreamConstraints =
    kind === 'audio'
      ? { audio: true, video: false }
      : kind === 'camera'
        ? {
            audio: false,
            video: { facingMode: options?.facingMode || 'environment' },
          }
        : {
            audio: true,
            video: isVideoCall
              ? { facingMode: options?.facingMode || 'user' }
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
