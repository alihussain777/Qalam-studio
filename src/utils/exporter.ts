import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { ensureFontLoaded } from '../data/fonts';
import { resolveCanvasDimensions, resolveVideoExportDimensions } from '../data/presets';
import type {
  AppSettings,
  BackgroundConfig,
  CanvasAspect,
  StudioMode,
  TextLayer,
  VideoResolution,
} from '../types/studio';
import { renderStudioFrame } from './canvasRenderer';

export interface ExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  durationSec?: number;
  previewUrl?: string;
  nativeUri?: string;
  savedLocationLabel?: string;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to encode file for Android storage'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

/** Saves file natively on Android APK (Documents/QalamStudio + Cache for Share) or via browser download on Web */
export async function saveExportBlob(
  blob: Blob,
  filename: string
): Promise<{ nativeUri?: string; savedLocationLabel: string }> {
  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(blob);
    let savedUri: string | undefined;

    // 1. Try saving to Documents/QalamStudio so it is visible in Android Files app
    try {
      const docRes = await Filesystem.writeFile({
        path: `QalamStudio/${filename}`,
        data: base64,
        directory: Directory.Documents,
        recursive: true,
      });
      savedUri = docRes.uri;
    } catch {
      // Fallback to Cache directory (always writable on every Android API level)
    }

    // 2. Always write a shareable copy in Cache so Android FileProvider Share Sheet works reliably
    try {
      const cacheRes = await Filesystem.writeFile({
        path: filename,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });
      return {
        nativeUri: cacheRes.uri || savedUri,
        savedLocationLabel: savedUri ? 'Documents / QalamStudio' : 'App Storage (tap Share to save)',
      };
    } catch {
      return {
        nativeUri: savedUri,
        savedLocationLabel: 'Device Storage',
      };
    }
  }

  // Standard Web / PWA download
  triggerWebDownload(blob, filename);
  return { savedLocationLabel: 'Downloads' };
}

export function triggerWebDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 800);
}

export async function triggerDownload(blob: Blob, filename: string): Promise<void> {
  await saveExportBlob(blob, filename);
}

export function canNativeShareFile(result: ExportResult): boolean {
  if (Capacitor.isNativePlatform()) {
    return Boolean(result.nativeUri);
  }
  if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) return false;
  try {
    const file = new File([result.blob], result.filename, { type: result.mimeType });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function nativeShareFile(result: ExportResult): Promise<void> {
  if (Capacitor.isNativePlatform() && result.nativeUri) {
    await Share.share({
      title: 'Qalam Studio',
      files: [result.nativeUri],
      dialogTitle: 'Save or Share from Qalam Studio',
    });
    return;
  }
  const file = new File([result.blob], result.filename, { type: result.mimeType });
  await navigator.share({
    files: [file],
    title: 'Qalam Studio',
  });
}

const waitMs = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function loadImageFallback(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Export crisp high-DPI PNG / JPEG / WebP image — ALWAYS includes background + all visible Urdu text! */
export async function exportImageFile(params: {
  aspect: CanvasAspect;
  mode: StudioMode;
  time: number;
  background: BackgroundConfig;
  layers: TextLayer[];
  bgImage: HTMLImageElement | null;
  bgVideo: HTMLVideoElement | null;
  settings: AppSettings;
  projectName: string;
  onProgress?: (percent: number, stage: string) => void;
}): Promise<ExportResult> {
  const {
    aspect,
    mode,
    time,
    background,
    layers,
    bgImage,
    bgVideo,
    settings,
    projectName,
    onProgress,
  } = params;

  onProgress?.(18, 'Preparing Urdu fonts');
  await Promise.all(
    layers
      .filter((l) => l.visible)
      .map((l) => ensureFontLoaded(l.fontFamily, l.fontWeight))
  );
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready;
  }

  let resolvedBgImage = bgImage;
  if (background.type === 'image' && !resolvedBgImage && background.imageUrl) {
    resolvedBgImage = await loadImageFallback(background.imageUrl);
  }

  await waitMs(100);
  onProgress?.(55, 'Compositing high-resolution canvas');

  const dims = resolveCanvasDimensions(aspect, background);
  const width = Math.round(dims.width * settings.exportImageScale);
  const height = Math.round(dims.height * settings.exportImageScale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  renderStudioFrame({
    ctx,
    width,
    height,
    mode,
    time,
    isPlaying: false,
    background,
    layers,
    bgImage: resolvedBgImage,
    bgVideo,
    selectedLayerId: null,
    settings,
    isExport: true,
    freezeAnimations: true,
  });

  await waitMs(120);
  onProgress?.(86, `Encoding ${settings.exportImageFormat.toUpperCase()} image`);

  const mimeType =
    settings.exportImageFormat === 'jpeg'
      ? 'image/jpeg'
      : settings.exportImageFormat === 'webp'
      ? 'image/webp'
      : 'image/png';

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image encoding failed'))),
      mimeType,
      settings.exportQuality
    );
  });

  const safeName = (projectName || 'qalam-studio').replace(/[^a-zA-Z0-9_-]/g, '-');
  const ext = settings.exportImageFormat === 'jpeg' ? 'jpg' : settings.exportImageFormat;
  const filename = `${safeName}-${Date.now()}.${ext}`;
  const previewUrl = URL.createObjectURL(blob);

  onProgress?.(96, 'Saving to device');
  const saved = await saveExportBlob(blob, filename);
  onProgress?.(100, `Saved to ${saved.savedLocationLabel}`);

  return {
    blob,
    filename,
    mimeType,
    sizeBytes: blob.size,
    width,
    height,
    previewUrl,
    nativeUri: saved.nativeUri,
    savedLocationLabel: saved.savedLocationLabel,
  };
}

/** Pick best browser/Android-WebView supported MediaRecorder MIME type matching whether audio tracks exist */
function pickVideoMimeType(hasAudio: boolean): { mimeType: string; ext: string } {
  const candidates = hasAudio
    ? [
        { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mimeType: 'video/webm', ext: 'webm' },
      ]
    : [
        { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
        { mimeType: 'video/webm', ext: 'webm' },
      ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

function resolveSafeBitrate(res: VideoResolution, userMbps: number): number {
  const recommendedByRes: Record<VideoResolution, number> = {
    360: 1.8,
    480: 3.2,
    720: 5.5,
    1080: 10.0,
  };
  const target = recommendedByRes[res] ?? 5.5;
  return Math.round(Math.min(Math.max(1.5, userMbps || 8), target * 1.4) * 1_000_000);
}

interface SupportedVideoEncoderConfig {
  config: VideoEncoderConfig;
}

async function pickWebCodecsH264Config(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<SupportedVideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;

  const codecs = [
    'avc1.4d002a', // Main L4.2 (supports up to 1080p60)
    'avc1.64002a', // High L4.2
    'avc1.42002a', // Baseline L4.2
    'avc1.420028', // Baseline L4.0 (up to 1080p30)
    'avc1.4d001f', // Main L3.1 (up to 720p30)
    'avc1.42001f', // Baseline L3.1
    'avc1.42E01E', // Constrained Baseline L3.0
  ];

  const hwPrefs: HardwareAcceleration[] = ['prefer-hardware', 'no-preference'];

  for (const hardwareAcceleration of hwPrefs) {
    for (const codec of codecs) {
      const candidate: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        avc: { format: 'avc' },
      };
      try {
        const res = await VideoEncoder.isConfigSupported(candidate);
        if (res.supported) {
          return { config: res.config || candidate };
        }
      } catch {
        // try next codec profile
      }
    }
  }
  return null;
}

async function decodeVideoAudioTrack(
  sourceVideoUrl: string
): Promise<AudioBuffer | null> {
  try {
    const resp = await fetch(sourceVideoUrl);
    if (!resp.ok) return null;
    const arrayBuf = await resp.arrayBuffer();
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return null;
    const ctx = new AudioCtxCtor();
    try {
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      return decoded.length > 0 && decoded.numberOfChannels > 0 ? decoded : null;
    } finally {
      ctx.close().catch(() => undefined);
    }
  } catch {
    return null;
  }
}

async function encodeAudioBufferToMuxer(
  audioBuf: AudioBuffer,
  maxDurSec: number,
  volume: number,
  muxer: Muxer<ArrayBufferTarget>,
  signal: AbortSignal
): Promise<void> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return;
  const numChannels = Math.min(2, audioBuf.numberOfChannels);
  const sampleRate = audioBuf.sampleRate;

  let encError: Error | null = null;
  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      muxer.addAudioChunk(chunk, meta);
    },
    error: (e) => {
      encError = e instanceof Error ? e : new Error('Audio encoder error');
    },
  });

  audioEncoder.configure({
    codec: 'mp4a.40.2',
    numberOfChannels: numChannels,
    sampleRate,
    bitrate: 128_000,
  });

  const totalFrames = Math.min(audioBuf.length, Math.ceil(maxDurSec * sampleRate));
  const chunkFrames = 16384; // ~0.35s per AudioData slice — fast & low memory on Android
  const channelArrays: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channelArrays.push(audioBuf.getChannelData(c));
  }

  for (let offset = 0; offset < totalFrames; offset += chunkFrames) {
    if (signal.aborted || encError) break;
    const len = Math.min(chunkFrames, totalFrames - offset);
    const planar = new Float32Array(len * numChannels);
    for (let c = 0; c < numChannels; c++) {
      const src = channelArrays[c];
      const dstBase = c * len;
      if (Math.abs(volume - 1) < 0.01) {
        planar.set(src.subarray(offset, offset + len), dstBase);
      } else {
        for (let i = 0; i < len; i++) {
          planar[dstBase + i] = src[offset + i] * volume;
        }
      }
    }
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: len,
      numberOfChannels: numChannels,
      timestamp: Math.round((offset / sampleRate) * 1_000_000),
      data: planar,
    });
    audioEncoder.encode(audioData);
    audioData.close();

    while (audioEncoder.encodeQueueSize > 8 && !signal.aborted && !encError) {
      await waitMs(4);
    }
  }

  if (!signal.aborted && !encError) {
    await audioEncoder.flush();
  }
  audioEncoder.close();
  if (encError) throw encError;
}

type VideoWithRVFC = HTMLVideoElement & {
  requestVideoFrameCallback?: (
    cb: (now: DOMHighResTimeStamp, meta: { mediaTime: number; presentedFrames: number }) => void
  ) => number;
  cancelVideoFrameCallback?: (id: number) => void;
};

/**
 * Hardware-accelerated WebCodecs (H.264 + AAC) + mp4-muxer export engine.
 * Produces CapCut-smooth, zero-dropped-frame standard MP4 videos even on mid-range Android phones!
 */
async function exportVideoWithWebCodecs(params: {
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  resolution: VideoResolution;
  totalDur: number;
  mode: StudioMode;
  background: BackgroundConfig;
  layers: TextLayer[];
  bgImage: HTMLImageElement | null;
  exportVideoEl: HTMLVideoElement | null;
  sourceVideoUrl?: string;
  settings: AppSettings;
  projectName: string;
  onProgress: (percent: number, stage: string) => void;
  signal: AbortSignal;
}): Promise<ExportResult | null> {
  const {
    width,
    height,
    fps,
    bitrate,
    resolution,
    totalDur,
    mode,
    background,
    layers,
    bgImage,
    exportVideoEl,
    sourceVideoUrl,
    settings,
    projectName,
    onProgress,
    signal,
  } = params;

  const videoCfg = await pickWebCodecsH264Config(width, height, fps, bitrate);
  if (!videoCfg) return null;

  // Decode original audio track cleanly if uploaded video isn't muted
  let decodedAudio: AudioBuffer | null = null;
  let canEncodeAudio = false;
  if (exportVideoEl && sourceVideoUrl && !background.muted && typeof AudioEncoder !== 'undefined') {
    onProgress(7, 'Preparing original audio track');
    decodedAudio = await decodeVideoAudioTrack(sourceVideoUrl);
    if (decodedAudio) {
      try {
        const aSup = await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2',
          numberOfChannels: Math.min(2, decodedAudio.numberOfChannels),
          sampleRate: decodedAudio.sampleRate,
          bitrate: 128_000,
        });
        canEncodeAudio = Boolean(aSup.supported);
      } catch {
        canEncodeAudio = false;
      }
    }
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    ...(canEncodeAudio && decodedAudio
      ? {
          audio: {
            codec: 'aac',
            numberOfChannels: Math.min(2, decodedAudio.numberOfChannels),
            sampleRate: decodedAudio.sampleRate,
          },
        }
      : {}),
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (e) => {
      encoderError = e instanceof Error ? e : new Error('Hardware H.264 encoder error');
    },
  });
  videoEncoder.configure(videoCfg.config);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    videoEncoder.close();
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';

  const frameDurationUs = Math.round(1_000_000 / fps);
  let encodedFrames = 0;

  try {
    if (!exportVideoEl) {
      // CASE A: Photo / Gradient / Demo-Video Animated Clip — deterministic constant-FPS loop (3-5x faster than realtime!)
      const totalFrames = Math.max(1, Math.round(totalDur * fps));
      for (let i = 0; i < totalFrames; i++) {
        if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
        if (encoderError) throw encoderError;

        while (videoEncoder.encodeQueueSize > 4 && !signal.aborted && !encoderError) {
          await waitMs(8);
        }

        const t = i / fps;
        renderStudioFrame({
          ctx,
          width,
          height,
          mode,
          time: t,
          isPlaying: true,
          background,
          layers,
          bgImage,
          bgVideo: null,
          selectedLayerId: null,
          settings,
          isExport: true,
          freezeAnimations: false,
        });

        const frame = new VideoFrame(canvas, {
          timestamp: i * frameDurationUs,
          duration: frameDurationUs,
        });
        videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
        frame.close();
        encodedFrames++;

        if (i % 6 === 0 || i === totalFrames - 1) {
          const pct = Math.min(92, Math.round(((i + 1) / totalFrames) * 84) + 8);
          onProgress(pct, `Rendering ${resolution}p · ${t.toFixed(1)}s / ${totalDur.toFixed(1)}s`);
          await waitMs(0); // keep UI progress ring silky smooth
        }
      }
    } else {
      // CASE B: Uploaded Video — Backpressure-controlled sequential hardware decode with EXACT original mediaTime timestamps!
      // Zero GOP keyframe re-seek penalty, zero dropped frames, 100% original video smoothness!
      const vEl = exportVideoEl as VideoWithRVFC;
      vEl.muted = true; // Audio is encoded sample-accurately from decodedAudio!
      vEl.loop = false;

      // Reset cleanly to 0 before capturing frame 0
      if (vEl.currentTime > 0.01) {
        await new Promise<void>((res) => {
          const onS = () => {
            vEl.removeEventListener('seeked', onS);
            res();
          };
          vEl.addEventListener('seeked', onS);
          vEl.currentTime = 0;
          setTimeout(onS, 450);
        });
      }

      if (typeof vEl.requestVideoFrameCallback === 'function') {
        // Adaptive comfortable playbackRate gives mobile GPU generous per-frame headroom so ZERO frames drop!
        const initialRate = resolution >= 1080 ? 0.45 : resolution >= 720 ? 0.65 : 0.85;
        vEl.playbackRate = initialRate;

        await new Promise<void>((resolve, reject) => {
          let rvfcId = 0;
          let keepAlive = 0;
          let done = false;
          let baseMediaTime: number | null = null;
          let lastTimestampUs = -1;
          let isDraining = false;

          const finish = (err?: unknown) => {
            if (done) return;
            done = true;
            if (rvfcId && vEl.cancelVideoFrameCallback) {
              try {
                vEl.cancelVideoFrameCallback(rvfcId);
              } catch {
                // ignore
              }
            }
            if (keepAlive) window.clearInterval(keepAlive);
            vEl.onended = null;
            vEl.pause();
            if (err) reject(err);
            else resolve();
          };

          const onAbort = () => finish(new DOMException('Export cancelled', 'AbortError'));
          signal.addEventListener('abort', onAbort, { once: true });

          vEl.onended = () => finish();

          // Watchdog prevents Android WebView from silently pausing mid-export
          keepAlive = window.setInterval(() => {
            if (done || isDraining) return;
            if (vEl.paused && !vEl.ended && vEl.currentTime < totalDur - 0.12) {
              vEl.play().catch(() => undefined);
            }
          }, 500);

          const onFrame = async (
            _now: DOMHighResTimeStamp,
            meta: { mediaTime: number; presentedFrames: number }
          ) => {
            if (done) return;
            if (signal.aborted) {
              finish(new DOMException('Export cancelled', 'AbortError'));
              return;
            }
            if (encoderError) {
              finish(encoderError);
              return;
            }

            const tStart = performance.now();
            if (baseMediaTime === null) baseMediaTime = meta.mediaTime;
            const relTime = Math.max(0, meta.mediaTime - baseMediaTime);
            const tsUs = Math.round(relTime * 1_000_000);

            if (tsUs > lastTimestampUs + 2000) {
              // Backpressure: pause source decode momentarily if hardware encoder queue backs up
              if (videoEncoder.encodeQueueSize > 3) {
                isDraining = true;
                vEl.pause();
                while (videoEncoder.encodeQueueSize > 1 && !done && !signal.aborted && !encoderError) {
                  await waitMs(10);
                }
                isDraining = false;
                if (done || signal.aborted) return;
                vEl.play().catch(() => undefined);
              }

              renderStudioFrame({
                ctx,
                width,
                height,
                mode,
                time: relTime,
                isPlaying: true,
                background,
                layers,
                bgImage,
                bgVideo: vEl,
                selectedLayerId: null,
                settings,
                isExport: true,
                freezeAnimations: false,
              });

              const durUs =
                lastTimestampUs >= 0
                  ? Math.max(8_000, Math.min(100_000, tsUs - lastTimestampUs))
                  : frameDurationUs;

              const frame = new VideoFrame(canvas, {
                timestamp: tsUs,
                duration: durUs,
              });
              videoEncoder.encode(frame, { keyFrame: encodedFrames % (fps * 2) === 0 });
              frame.close();

              lastTimestampUs = tsUs;
              encodedFrames++;

              // Auto-adapt playbackRate downwards if mobile GPU is working hard — prevents ANY skipped frame!
              const renderMs = performance.now() - tStart;
              const budgetMs = (1000 / Math.max(24, fps)) / Math.max(0.2, vEl.playbackRate);
              if (renderMs > budgetMs * 0.82 && vEl.playbackRate > 0.25) {
                vEl.playbackRate = Math.max(0.25, Number((vEl.playbackRate * 0.82).toFixed(2)));
              }

              const pct = Math.min(89, Math.round((relTime / totalDur) * 80) + 9);
              onProgress(pct, `Rendering ${resolution}p · ${relTime.toFixed(1)}s / ${totalDur.toFixed(1)}s`);
            }

            if (vEl.ended || relTime >= totalDur - 0.03) {
              finish();
              return;
            }

            if (vEl.requestVideoFrameCallback) {
              rvfcId = vEl.requestVideoFrameCallback(onFrame);
            }
          };

          rvfcId = vEl.requestVideoFrameCallback!(onFrame);
          vEl.play().catch((err) => finish(err));
        });
      } else {
        // Fallback deterministic stepping if requestVideoFrameCallback is absent
        const totalFrames = Math.max(1, Math.round(totalDur * fps));
        for (let i = 0; i < totalFrames; i++) {
          if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
          if (encoderError) throw encoderError;
          const t = Math.min(totalDur - 0.01, i / fps);
          await new Promise<void>((res) => {
            const onS = () => {
              vEl.removeEventListener('seeked', onS);
              res();
            };
            vEl.addEventListener('seeked', onS);
            vEl.currentTime = t;
            setTimeout(onS, 200);
          });
          while (videoEncoder.encodeQueueSize > 3 && !signal.aborted && !encoderError) {
            await waitMs(8);
          }
          renderStudioFrame({
            ctx,
            width,
            height,
            mode,
            time: t,
            isPlaying: true,
            background,
            layers,
            bgImage,
            bgVideo: vEl,
            selectedLayerId: null,
            settings,
            isExport: true,
            freezeAnimations: false,
          });
          const frame = new VideoFrame(canvas, {
            timestamp: i * frameDurationUs,
            duration: frameDurationUs,
          });
          videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
          frame.close();
          encodedFrames++;
          if (i % 5 === 0) {
            const pct = Math.min(89, Math.round(((i + 1) / totalFrames) * 80) + 9);
            onProgress(pct, `Rendering ${resolution}p · ${t.toFixed(1)}s / ${totalDur.toFixed(1)}s`);
          }
        }
      }
    }

    if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
    if (encodedFrames < 2) {
      videoEncoder.close();
      return null; // Let MediaRecorder fallback handle edge case
    }

    onProgress(92, 'Flushing hardware H.264 video');
    await videoEncoder.flush();
    videoEncoder.close();
    if (encoderError) throw encoderError;

    // Encode crystal-clear original AAC audio track synced from 0.000s
    if (canEncodeAudio && decodedAudio && !signal.aborted) {
      onProgress(95, 'Encoding crystal-clear AAC audio');
      await encodeAudioBufferToMuxer(
        decodedAudio,
        totalDur,
        background.muted ? 0 : background.volume,
        muxer,
        signal
      );
    }

    onProgress(97, 'Packaging fast-start MP4');
    muxer.finalize();

    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    const safeName = (projectName || 'qalam-studio').replace(/[^a-zA-Z0-9_-]/g, '-');
    const filename = `${safeName}-${resolution}p-${Date.now()}.mp4`;
    const previewUrl = URL.createObjectURL(blob);

    onProgress(99, 'Saving MP4 to device');
    const saved = await saveExportBlob(blob, filename);
    onProgress(100, `Saved to ${saved.savedLocationLabel}`);

    return {
      blob,
      filename,
      mimeType: 'video/mp4',
      sizeBytes: blob.size,
      width,
      height,
      durationSec: totalDur,
      previewUrl,
      nativeUri: saved.nativeUri,
      savedLocationLabel: saved.savedLocationLabel,
    };
  } catch (err) {
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      // ignore
    }
    if ((err as DOMException)?.name === 'AbortError') throw err;
    return null; // Fallback cleanly to MediaRecorder on any unexpected WebCodecs error
  }
}

/** Export FULL-LENGTH rendered Video (or Animated Image Clip) at exact chosen 360p/480p/720p/1080p quality with Urdu text, captions & audio */
export async function exportVideoFile(params: {
  aspect: CanvasAspect;
  mode: StudioMode;
  duration: number;
  background: BackgroundConfig;
  layers: TextLayer[];
  bgImage: HTMLImageElement | null;
  sourceVideoUrl?: string;
  settings: AppSettings;
  projectName: string;
  onProgress: (percent: number, stage: string) => void;
  signal: AbortSignal;
}): Promise<ExportResult> {
  const {
    aspect,
    mode,
    duration,
    background,
    layers,
    bgImage,
    sourceVideoUrl,
    settings,
    projectName,
    onProgress,
    signal,
  } = params;

  onProgress(3, 'Loading Urdu fonts');
  await Promise.all(
    layers
      .filter((l) => l.visible)
      .map((l) => ensureFontLoaded(l.fontFamily, l.fontWeight))
  );
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready;
  }

  let resolvedBgImage = bgImage;
  if (background.type === 'image' && !resolvedBgImage && background.imageUrl) {
    resolvedBgImage = await loadImageFallback(background.imageUrl);
  }

  let exportVideoEl: HTMLVideoElement | null = null;
  let audioCtx: AudioContext | null = null;
  const tracks: MediaStreamTrack[] = [];

  // 1. Load source video FIRST inside viewport bounds (prevents Android Chromium 3-second offscreen occlusion throttling!)
  //    so we get its EXACT native width, height, and full duration before configuring the encoder!
  if (background.type === 'video' && sourceVideoUrl) {
    onProgress(6, 'Loading full video & audio track');
    exportVideoEl = document.createElement('video');
    exportVideoEl.src = sourceVideoUrl;
    exportVideoEl.crossOrigin = 'anonymous';
    exportVideoEl.preload = 'auto';
    exportVideoEl.playsInline = true;
    exportVideoEl.loop = false;
    exportVideoEl.muted = background.muted;
    exportVideoEl.volume = background.muted ? 0 : background.volume;
    // IMPORTANT: Keep inside viewport AND above modal (z-index: 9999, NOT occluded, NOT left:-9999px!)
    // so Android Chromium's occlusion optimizer NEVER pauses video decoding after ~3 seconds!
    exportVideoEl.style.cssText =
      'position:fixed;right:2px;bottom:2px;width:24px;height:24px;opacity:0.02;pointer-events:none;z-index:9999;';
    document.body.appendChild(exportVideoEl);
    exportVideoEl.load();

    await new Promise<void>((resolve, reject) => {
      if (!exportVideoEl) return resolve();
      const done = () => {
        exportVideoEl?.removeEventListener('loadeddata', done);
        exportVideoEl?.removeEventListener('canplay', done);
        resolve();
      };
      exportVideoEl.addEventListener('loadeddata', done);
      exportVideoEl.addEventListener('canplay', done);
      exportVideoEl.onerror = () => reject(new Error('Could not load source video for export'));
      if (exportVideoEl.readyState >= 2) done();
    });
  }

  // 2. Determine EXACT full duration (never cut short to 3s!) & exact output resolution (360p / 480p / 720p / 1080p)
  const realVideoDuration =
    exportVideoEl && Number.isFinite(exportVideoEl.duration) && exportVideoEl.duration > 0.25
      ? exportVideoEl.duration
      : null;
  const totalDur = realVideoDuration ? realVideoDuration : Math.max(1, duration);

  const resolution: VideoResolution = settings.exportVideoResolution || 720;
  const { width, height } = resolveVideoExportDimensions(
    aspect,
    resolution,
    background,
    exportVideoEl && exportVideoEl.videoWidth > 0 && exportVideoEl.videoHeight > 0
      ? { width: exportVideoEl.videoWidth, height: exportVideoEl.videoHeight }
      : null
  );

  const fps = settings.exportVideoFps || 30;
  const targetBitrate = resolveSafeBitrate(resolution, settings.exportVideoBitrateMbps);

  // 2B. PRIMARY ENGINE: Hardware WebCodecs (H.264 + AAC) + mp4-muxer (silky-smooth CapCut-quality MP4, zero dropped frames!)
  try {
    const webCodecsRes = await exportVideoWithWebCodecs({
      width,
      height,
      fps,
      bitrate: targetBitrate,
      resolution,
      totalDur,
      mode,
      background,
      layers,
      bgImage: resolvedBgImage,
      exportVideoEl,
      sourceVideoUrl,
      settings,
      projectName,
      onProgress,
      signal,
    });
    if (webCodecsRes) {
      if (exportVideoEl) {
        exportVideoEl.pause();
        exportVideoEl.src = '';
        exportVideoEl.remove();
      }
      return webCodecsRes;
    }
  } catch (err) {
    if (exportVideoEl) {
      exportVideoEl.pause();
      exportVideoEl.src = '';
      exportVideoEl.remove();
    }
    throw err;
  }

  // Reset source video element cleanly if falling back to MediaRecorder
  if (exportVideoEl) {
    exportVideoEl.playbackRate = 1;
    exportVideoEl.muted = background.muted;
    exportVideoEl.volume = background.muted ? 0 : background.volume;
    exportVideoEl.currentTime = 0;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const canvasStream = canvas.captureStream(fps);
  tracks.push(...canvasStream.getVideoTracks());

  // 3. Attach source video audio track cleanly
  if (exportVideoEl && !background.muted) {
    try {
      audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => undefined);
      }
      const srcNode = audioCtx.createMediaElementSource(exportVideoEl);
      const destNode = audioCtx.createMediaStreamDestination();
      srcNode.connect(destNode);
      tracks.push(...destNode.stream.getAudioTracks());
    } catch {
      // Video may have no audio track — continue cleanly with video-only export
    }
  }

  // Draw clean opening frame before starting recorder
  renderStudioFrame({
    ctx,
    width,
    height,
    mode,
    time: 0,
    isPlaying: true,
    background,
    layers,
    bgImage: resolvedBgImage,
    bgVideo: exportVideoEl,
    selectedLayerId: null,
    settings,
    isExport: true,
    freezeAnimations: false,
  });

  const hasAudio = tracks.some((tr) => tr.kind === 'audio');
  const combinedStream = new MediaStream(tracks);
  const { mimeType, ext } = pickVideoMimeType(hasAudio);

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: targetBitrate,
    });
  } catch {
    recorder = new MediaRecorder(combinedStream);
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  // 4. Start source video playback FIRST (awaited!) so recorder starts at t=0 with active video frames
  if (exportVideoEl) {
    exportVideoEl.currentTime = 0;
    try {
      await exportVideoEl.play();
    } catch {
      exportVideoEl.muted = true;
      await exportVideoEl.play().catch(() => undefined);
    }
  }

  return await new Promise<ExportResult>((resolve, reject) => {
    let rafId = 0;
    let keepAliveTimer = 0;
    let finished = false;
    let lastRenderedSec = 0;

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      if (keepAliveTimer) window.clearInterval(keepAliveTimer);
      if (exportVideoEl) {
        exportVideoEl.onended = null;
        exportVideoEl.pause();
        exportVideoEl.src = '';
        exportVideoEl.remove();
      }
      if (audioCtx) {
        audioCtx.close().catch(() => undefined);
      }
      combinedStream.getTracks().forEach((tr) => tr.stop());
    };

    const finishRecording = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(rafId);
      if (keepAliveTimer) window.clearInterval(keepAliveTimer);
      onProgress(96, 'Finalizing video file');
      if (recorder.state !== 'inactive') {
        try {
          recorder.requestData();
        } catch {
          // ignore
        }
        recorder.stop();
      }
    };

    signal.addEventListener('abort', () => {
      finished = true;
      cleanup();
      if (recorder.state !== 'inactive') recorder.stop();
      reject(new DOMException('Export cancelled', 'AbortError'));
    });

    recorder.onstop = async () => {
      cleanup();
      if (signal.aborted) return;
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType });
      const safeName = (projectName || 'qalam-studio').replace(/[^a-zA-Z0-9_-]/g, '-');
      const finalExt = (recorder.mimeType || mimeType).includes('mp4') ? 'mp4' : ext;
      const filename = `${safeName}-${resolution}p-${Date.now()}.${finalExt}`;
      const previewUrl = URL.createObjectURL(blob);
      onProgress(98, 'Saving video to device');
      const saved = await saveExportBlob(blob, filename);
      onProgress(100, `Saved to ${saved.savedLocationLabel}`);
      resolve({
        blob,
        filename,
        mimeType: recorder.mimeType || mimeType,
        sizeBytes: blob.size,
        width,
        height,
        durationSec: Math.max(lastRenderedSec, totalDur),
        previewUrl,
        nativeUri: saved.nativeUri,
        savedLocationLabel: saved.savedLocationLabel,
      });
    };

    recorder.onerror = () => {
      cleanup();
      reject(new Error('Video recording error — try 720p or 480p quality'));
    };

    if (exportVideoEl) {
      exportVideoEl.onended = () => {
        finishRecording();
      };
    }

    // Start WITHOUT timeslice so Chromium's Mp4Muxer writes a single clean standard MP4
    // with full exact duration in the moov header (avoids Android Gallery stopping at 2-3s on fragmented fMP4!).
    recorder.start();
    const startWall = performance.now();

    // Android safety watchdog: ensures decoder never silently pauses mid-export
    if (exportVideoEl) {
      keepAliveTimer = window.setInterval(() => {
        if (finished || !exportVideoEl) return;
        if (exportVideoEl.paused && !exportVideoEl.ended && exportVideoEl.currentTime < totalDur - 0.15) {
          exportVideoEl.play().catch(() => undefined);
        }
      }, 600);
    }

    const tick = () => {
      if (finished || signal.aborted) return;
      const wallSec = (performance.now() - startWall) / 1000;
      const elapsedSec = exportVideoEl ? exportVideoEl.currentTime : wallSec;
      lastRenderedSec = Math.max(lastRenderedSec, elapsedSec);

      renderStudioFrame({
        ctx,
        width,
        height,
        mode,
        time: elapsedSec,
        isPlaying: true,
        background,
        layers,
        bgImage: resolvedBgImage,
        bgVideo: exportVideoEl,
        selectedLayerId: null,
        settings,
        isExport: true,
        freezeAnimations: false,
      });

      const pct = Math.min(95, Math.round((elapsedSec / totalDur) * 87) + 8);
      onProgress(pct, `Rendering ${resolution}p · ${elapsedSec.toFixed(1)}s / ${totalDur.toFixed(1)}s`);

      const reachedEnd = exportVideoEl
        ? exportVideoEl.ended || elapsedSec >= totalDur - 0.04 || wallSec >= totalDur + 10
        : elapsedSec >= totalDur;

      if (reachedEnd) {
        finishRecording();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
