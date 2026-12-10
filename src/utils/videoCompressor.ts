export interface CompressedVideoResult {
  file: File;
  width: number;
  height: number;
  durationSec: number;
  originalBytes: number;
  compressedBytes: number;
  wasCompressed: boolean;
}

export interface CompressVideoOptions {
  maxDimension?: number; // max longest or portrait width/height target (e.g., 720 for Reels, 540 for Stories)
  targetMaxBytes?: number; // trigger transcode if larger than this (e.g., 6MB for Reels, 3.5MB for Stories)
  maxDurationSec?: number; // cap video duration (e.g., 60 for Reels, 30 for Stories)
  maxInputBytes?: number; // reject unreasonably huge raw files (default 120MB)
  videoBitsPerSecond?: number;
  onProgress?: (percent: number) => void;
}

interface VideoMeta {
  width: number;
  height: number;
  durationSec: number;
}

export function readVideoFileMetadata(file: File): Promise<VideoMeta> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
      video.removeAttribute('src');
    };

    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out while reading video file metadata.'));
    }, 12_000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      const width = Number(video.videoWidth) || 720;
      const height = Number(video.videoHeight) || 1280;
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      cleanup();
      resolve({
        width,
        height,
        durationSec: Math.max(0, Math.round(duration * 10) / 10),
      });
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      reject(new Error('Unsupported or unreadable video file.'));
    };

    video.src = objectUrl;
  });
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  if (typeof MediaRecorder.isTypeSupported !== 'function') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=h264,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
}

function computeScaledDimensions(
  srcW: number,
  srcH: number,
  maxLongEdge: number
): { width: number; height: number } {
  const safeW = Math.max(2, srcW || 720);
  const safeH = Math.max(2, srcH || 1280);
  const longEdge = Math.max(safeW, safeH);
  const scale = longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;
  // Keep even pixel dimensions for hardware encoders
  const w = Math.max(2, Math.round((safeW * scale) / 2) * 2);
  const h = Math.max(2, Math.round((safeH * scale) / 2) * 2);
  return { width: w, height: h };
}

export async function compressVideoFile(
  file: File,
  options: CompressVideoOptions = {}
): Promise<CompressedVideoResult> {
  const {
    maxDimension = 854, // e.g., 480x854 vertical Reel or 540x960
    targetMaxBytes = 5.5 * 1024 * 1024,
    maxDurationSec = 60,
    maxInputBytes = 120 * 1024 * 1024,
    videoBitsPerSecond = 950_000,
    onProgress,
  } = options;

  if (file.size <= 0) {
    throw new Error('Selected video file is empty.');
  }
  if (file.size > maxInputBytes) {
    const maxMb = Math.round(maxInputBytes / (1024 * 1024));
    throw new Error(`Video is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Please pick a video under ${maxMb} MB.`);
  }

  onProgress?.(4);
  const meta = await readVideoFileMetadata(file);
  if (meta.durationSec > maxDurationSec + 1.5) {
    throw new Error(
      `Video is ${Math.round(meta.durationSec)}s long. Please trim or select a video up to ${maxDurationSec}s.`
    );
  }

  const targetDims = computeScaledDimensions(meta.width, meta.height, maxDimension);
  const needsResize =
    targetDims.width < meta.width * 0.92 || targetDims.height < meta.height * 0.92;
  const needsBitrateShrink = file.size > targetMaxBytes;

  // Already compact in both dimensions and MB
  if (!needsResize && !needsBitrateShrink) {
    onProgress?.(100);
    return {
      file,
      width: meta.width,
      height: meta.height,
      durationSec: meta.durationSec,
      originalBytes: file.size,
      compressedBytes: file.size,
      wasCompressed: false,
    };
  }

  const canvasTest = document.createElement('canvas');
  const canCaptureCanvas =
    typeof canvasTest.captureStream === 'function' &&
    typeof MediaRecorder !== 'undefined';

  if (!canCaptureCanvas) {
    // Fallback on environments without canvas.captureStream: allow if within 18MB
    if (file.size <= 18 * 1024 * 1024) {
      onProgress?.(100);
      return {
        file,
        width: meta.width,
        height: meta.height,
        durationSec: meta.durationSec,
        originalBytes: file.size,
        compressedBytes: file.size,
        wasCompressed: false,
      };
    }
    throw new Error(
      'This device browser cannot compress large videos locally. Please pick a shorter or smaller video (under 18 MB).'
    );
  }

  return await new Promise<CompressedVideoResult>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = false;
    video.volume = 0.001; // preserve audio graph while keeping playback silent during background transcode
    video.playsInline = true;
    video.preload = 'auto';

    const canvas = document.createElement('canvas');
    canvas.width = targetDims.width;
    canvas.height = targetDims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      URL.revokeObjectURL(objectUrl);
      resolve({
        file,
        width: meta.width,
        height: meta.height,
        durationSec: meta.durationSec,
        originalBytes: file.size,
        compressedBytes: file.size,
        wasCompressed: false,
      });
      return;
    }

    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    let settled = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      try {
        video.pause();
      } catch {
        // ignore
      }
      if (audioCtx) {
        try {
          void audioCtx.close();
        } catch {
          // ignore
        }
      }
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
      video.removeAttribute('src');
    };

    const failOrFallback = (reason: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (file.size <= 18 * 1024 * 1024) {
        onProgress?.(100);
        resolve({
          file,
          width: meta.width,
          height: meta.height,
          durationSec: meta.durationSec,
          originalBytes: file.size,
          compressedBytes: file.size,
          wasCompressed: false,
        });
      } else {
        reject(new Error(reason));
      }
    };

    const safetyTimeoutMs = Math.max(25_000, Math.round((meta.durationSec || 20) * 1800) + 15_000);
    const timeoutId = window.setTimeout(() => {
      failOrFallback('Video compression timed out. Please try a shorter clip.');
    }, safetyTimeoutMs);

    video.onerror = () => {
      window.clearTimeout(timeoutId);
      failOrFallback('Could not decode video for compression.');
    };

    video.onloadeddata = () => {
      try {
        const canvasStream = canvas.captureStream(24);
        const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

        // Attach audio track cleanly without playing loudly to speakers
        try {
          const AnyAudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext;
          if (AnyAudioCtx) {
            audioCtx = new AnyAudioCtx();
            if (audioCtx.state === 'suspended') {
              void audioCtx.resume();
            }
            const source = audioCtx.createMediaElementSource(video);
            const dest = audioCtx.createMediaStreamDestination();
            const gain = audioCtx.createGain();
            gain.gain.value = 1;
            source.connect(gain);
            gain.connect(dest);
            for (const audioTrack of dest.stream.getAudioTracks()) {
              combinedTracks.push(audioTrack);
            }
          }
        } catch {
          // Video-only track still works cleanly
        }

        const combinedStream = new MediaStream(combinedTracks);
        const mimeType = pickSupportedRecorderMime();
        const durationForBitrate = Math.max(3, meta.durationSec || 15);
        const dynamicBps = Math.min(
          videoBitsPerSecond,
          Math.max(450_000, Math.floor(((targetMaxBytes * 0.85) * 8) / durationForBitrate))
        );

        const recorder = mimeType
          ? new MediaRecorder(combinedStream, {
              mimeType,
              videoBitsPerSecond: dynamicBps,
              audioBitsPerSecond: 64_000,
            })
          : new MediaRecorder(combinedStream, {
              videoBitsPerSecond: dynamicBps,
              audioBitsPerSecond: 64_000,
            });

        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunks.push(ev.data);
          }
        };

        recorder.onstop = () => {
          window.clearTimeout(timeoutId);
          if (settled) return;
          settled = true;
          const outMime = recorder.mimeType || mimeType || 'video/webm';
          const ext = outMime.includes('mp4') ? 'mp4' : 'webm';
          const outBlob = new Blob(chunks, { type: outMime });
          cleanup();

          if (outBlob.size <= 0 || outBlob.size >= file.size) {
            onProgress?.(100);
            resolve({
              file,
              width: meta.width,
              height: meta.height,
              durationSec: meta.durationSec,
              originalBytes: file.size,
              compressedBytes: file.size,
              wasCompressed: false,
            });
            return;
          }

          const compressedFile = new File(
            [outBlob],
            `gg-compressed-${Date.now()}.${ext}`,
            { type: outMime, lastModified: Date.now() }
          );
          onProgress?.(100);
          resolve({
            file: compressedFile,
            width: targetDims.width,
            height: targetDims.height,
            durationSec: meta.durationSec,
            originalBytes: file.size,
            compressedBytes: compressedFile.size,
            wasCompressed: true,
          });
        };

        const drawFrame = () => {
          if (settled) return;
          ctx.drawImage(video, 0, 0, targetDims.width, targetDims.height);
          if (meta.durationSec > 0) {
            const pct = Math.min(
              96,
              Math.max(6, Math.round((video.currentTime / meta.durationSec) * 94))
            );
            onProgress?.(pct);
          }
          if (!video.paused && !video.ended) {
            rafId = requestAnimationFrame(drawFrame);
          }
        };

        video.onended = () => {
          try {
            if (recorder.state !== 'inactive') {
              recorder.stop();
            }
          } catch {
            failOrFallback('Video compression failed while finalizing.');
          }
        };

        recorder.start(250);
        void video
          .play()
          .then(() => {
            drawFrame();
          })
          .catch(() => {
            try {
              if (recorder.state !== 'inactive') recorder.stop();
            } catch {
              // ignore
            }
            window.clearTimeout(timeoutId);
            failOrFallback('Could not process video playback for compression.');
          });
      } catch {
        window.clearTimeout(timeoutId);
        failOrFallback('Browser video compression failed.');
      }
    };

    video.src = objectUrl;
  });
}
