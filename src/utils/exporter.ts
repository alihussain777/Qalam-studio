import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ensureFontLoaded } from '../data/fonts';
import { ASPECT_DIMENSIONS } from '../data/presets';
import type {
  AppSettings,
  BackgroundConfig,
  CanvasAspect,
  StudioMode,
  TextLayer,
} from '../types/studio';
import { renderStudioFrame } from './canvasRenderer';

export interface ExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  sizeBytes: number;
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

  const dims = ASPECT_DIMENSIONS[aspect];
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
    previewUrl,
    nativeUri: saved.nativeUri,
    savedLocationLabel: saved.savedLocationLabel,
  };
}

/** Pick best browser/Android-WebView supported MediaRecorder MIME type */
function pickVideoMimeType(): { mimeType: string; ext: string } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

/** Export real rendered Video (or Animated Image Clip) with burned-in Urdu text, animations, captions & audio */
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

  onProgress(4, 'Loading Urdu fonts');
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

  const dims = ASPECT_DIMENSIONS[aspect];
  const isMobileDevice = typeof window !== 'undefined' && window.innerWidth < 768;
  const maxDim = isMobileDevice ? 960 : 1280;
  const downScale = Math.min(1, maxDim / Math.max(dims.width, dims.height));
  const width = Math.round((dims.width * downScale) / 2) * 2;
  const height = Math.round((dims.height * downScale) / 2) * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  let exportVideoEl: HTMLVideoElement | null = null;
  let audioCtx: AudioContext | null = null;
  const tracks: MediaStreamTrack[] = [];

  const fps = settings.exportVideoFps;
  const canvasStream = canvas.captureStream(fps);
  tracks.push(...canvasStream.getVideoTracks());

  if (background.type === 'video' && sourceVideoUrl) {
    onProgress(8, 'Syncing video & audio track');
    exportVideoEl = document.createElement('video');
    exportVideoEl.src = sourceVideoUrl;
    exportVideoEl.crossOrigin = 'anonymous';
    exportVideoEl.playsInline = true;
    exportVideoEl.muted = background.muted;
    exportVideoEl.volume = background.muted ? 0 : background.volume;
    exportVideoEl.style.cssText =
      'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0.001;pointer-events:none;';
    document.body.appendChild(exportVideoEl);

    await new Promise<void>((resolve, reject) => {
      if (!exportVideoEl) return resolve();
      exportVideoEl.onloadeddata = () => resolve();
      exportVideoEl.onerror = () => reject(new Error('Could not load source video for export'));
    });

    if (!background.muted) {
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
        // Video might not have an audio track
      }
    }
  }

  renderStudioFrame({
    ctx,
    width,
    height,
    mode,
    time: 0.05,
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

  const combinedStream = new MediaStream(tracks);
  const { mimeType, ext } = pickVideoMimeType();
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: settings.exportVideoBitrateMbps * 1_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const totalDur = Math.max(1, duration);

  return await new Promise<ExportResult>((resolve, reject) => {
    let rafId = 0;
    let finished = false;

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      if (exportVideoEl) {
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
      const blob = new Blob(chunks, { type: mimeType });
      const safeName = (projectName || 'qalam-studio').replace(/[^a-zA-Z0-9_-]/g, '-');
      const filename = `${safeName}-${Date.now()}.${ext}`;
      onProgress(98, 'Saving video to device');
      const saved = await saveExportBlob(blob, filename);
      onProgress(100, `Saved to ${saved.savedLocationLabel}`);
      resolve({
        blob,
        filename,
        mimeType,
        sizeBytes: blob.size,
        nativeUri: saved.nativeUri,
        savedLocationLabel: saved.savedLocationLabel,
      });
    };

    recorder.onerror = () => {
      cleanup();
      reject(new Error('Video recording error'));
    };

    recorder.start(200);
    const startWall = performance.now();

    if (exportVideoEl) {
      exportVideoEl.currentTime = 0;
      exportVideoEl.play().catch(() => {
        if (exportVideoEl) {
          exportVideoEl.muted = true;
          exportVideoEl.play().catch(() => undefined);
        }
      });
    }

    const tick = () => {
      if (finished || signal.aborted) return;
      const wallSec = (performance.now() - startWall) / 1000;
      const elapsedSec =
        exportVideoEl && !exportVideoEl.paused && exportVideoEl.currentTime > 0
          ? exportVideoEl.currentTime
          : wallSec;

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
      onProgress(pct, `Rendering ${elapsedSec.toFixed(1)}s / ${totalDur.toFixed(1)}s`);

      if (elapsedSec >= totalDur || (exportVideoEl && exportVideoEl.ended)) {
        finishRecording();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
