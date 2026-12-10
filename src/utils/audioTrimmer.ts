export const MAX_STORY_AUDIO_CLIP_SEC = 30;
export const MIN_STORY_AUDIO_CLIP_SEC = 3;
export const DEFAULT_STORY_AUDIO_CLIP_SEC = 15;
export const MAX_DIRECT_AUDIO_UPLOAD_BYTES = 18 * 1024 * 1024;

const STORY_AUDIO_EXT_REGEX = /\.(mp3|m4a|wav|ogg|oga|opus|aac|flac|webm|3gp)(\?.*)?$/i;

export function isSupportedAudioFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('audio/')) return true;
  if (mime === 'application/ogg') return true;
  return STORY_AUDIO_EXT_REGEX.test((file.name || '').toLowerCase());
}

export function extractCleanAudioTitle(fileName?: string): string {
  const raw = String(fileName || '').trim();
  if (!raw) return 'Music Clip';
  const withoutExt = raw.replace(/\.[a-z0-9]{2,6}$/i, '');
  const normalized = withoutExt.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (normalized || 'Music Clip').slice(0, 120);
}

export function formatAudioTimestamp(seconds?: number): string {
  const val = typeof seconds === 'number' && Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const rounded = Math.round(val);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export async function readAudioFileMetadata(
  file: File
): Promise<{ durationSec: number; title: string }> {
  if (!isSupportedAudioFile(file)) {
    throw new Error('Please choose an audio file (.mp3, .m4a, .wav, .ogg, .aac).');
  }
  if (file.size <= 0) {
    throw new Error('The selected audio file appears to be empty.');
  }

  const title = extractCleanAudioTitle(file.name);

  const loadViaAudioElement = (): Promise<number> =>
    new Promise((resolve, reject) => {
      if (typeof document === 'undefined') {
        reject(new Error('Audio metadata reading is unavailable in this environment.'));
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      const audio = document.createElement('audio');
      audio.preload = 'metadata';

      let settled = false;
      const cleanup = () => {
        window.clearTimeout(timeoutId);
        audio.onloadedmetadata = null;
        audio.ondurationchange = null;
        audio.onerror = null;
        audio.removeAttribute('src');
        audio.load();
        URL.revokeObjectURL(objectUrl);
      };

      const finish = (dur: number) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(dur);
      };

      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const timeoutId = window.setTimeout(() => {
        fail(new Error('Timed out reading audio duration.'));
      }, 9000);

      audio.onloadedmetadata = () => {
        const dur = audio.duration;
        if (Number.isFinite(dur) && dur > 0) {
          finish(dur);
        }
      };

      audio.ondurationchange = () => {
        const dur = audio.duration;
        if (Number.isFinite(dur) && dur > 0) {
          finish(dur);
        }
      };

      audio.onerror = () => {
        fail(new Error('Audio element could not decode this track.'));
      };

      audio.src = objectUrl;
    });

  try {
    const dur = await loadViaAudioElement();
    return { durationSec: Math.round(dur * 10) / 10, title };
  } catch {
    // Fallback to Web Audio API decodeAudioData
    if (typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        try {
          const buf = await file.arrayBuffer();
          const decoded = await ctx.decodeAudioData(buf);
          if (Number.isFinite(decoded.duration) && decoded.duration > 0) {
            return {
              durationSec: Math.round(decoded.duration * 10) / 10,
              title,
            };
          }
        } catch {
          // Fall through to user-friendly error below
        } finally {
          void ctx.close().catch(() => undefined);
        }
      }
    }
    throw new Error('Could not read audio duration. Please choose a valid .mp3, .m4a, .wav, or .ogg track.');
  }
}

function encodeAudioBufferSegmentToWavBlob(
  buffer: AudioBuffer,
  startSec: number,
  endSec: number
): { blob: Blob; durationSec: number } {
  const sampleRate = buffer.sampleRate;
  const startSample = Math.max(0, Math.floor(startSec * sampleRate));
  const endSample = Math.min(buffer.length, Math.max(startSample + sampleRate, Math.floor(endSec * sampleRate)));
  const frameCount = Math.max(1, endSample - startSample);
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const bytesPerSample = 2;
  const dataSize = frameCount * numChannels * bytesPerSample;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch += 1) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < frameCount; i += 1) {
    const sampleIdx = startSample + i;
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][sampleIdx] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return {
    blob: new Blob([arrayBuffer], { type: 'audio/wav' }),
    durationSec: Math.round((frameCount / sampleRate) * 10) / 10,
  };
}

/**
 * Slices a large uncompressed audio file down to [startSec, endSec] in-browser
 * when the original file exceeds direct upload size limits.
 */
export async function trimAudioSegmentToWavFile(
  file: File,
  startSec: number,
  endSec: number
): Promise<{ file: File; durationSec: number }> {
  if (typeof window === 'undefined') {
    throw new Error('Audio trimming requires a browser environment.');
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('This device does not support trimming oversized audio files.');
  }

  const ctx = new AudioCtx();
  try {
    const raw = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(raw);
    const safeStart = Math.max(0, Math.min(startSec, Math.max(0, decoded.duration - 1)));
    const safeEnd = Math.min(
      decoded.duration,
      Math.max(safeStart + 1, Math.min(endSec, safeStart + MAX_STORY_AUDIO_CLIP_SEC))
    );
    const { blob, durationSec } = encodeAudioBufferSegmentToWavBlob(decoded, safeStart, safeEnd);
    const baseName = extractCleanAudioTitle(file.name).replace(/\s+/g, '-').toLowerCase();
    const outFile = new File([blob], `${baseName || 'story-clip'}.wav`, {
      type: 'audio/wav',
    });
    return { file: outFile, durationSec };
  } finally {
    void ctx.close().catch(() => undefined);
  }
}
