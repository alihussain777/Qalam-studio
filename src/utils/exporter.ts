import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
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
    360: 1.6,
    480: 2.8,
    720: 5.0,
    1080: 9.0,
  };
  const target = recommendedByRes[res] ?? 5.0;
  return Math.round(Math.min(Math.max(1.2, userMbps || 8), target * 1.35) * 1_000_000);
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

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const fps = settings.exportVideoFps || 30;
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
  const targetBitrate = resolveSafeBitrate(resolution, settings.exportVideoBitrateMbps);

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
