import React from 'react';
import {
  Check,
  Download,
  Film,
  Image as ImageIcon,
  Share2,
  Subtitles,
  X,
} from 'lucide-react';
import { resolveCanvasDimensions, resolveVideoExportDimensions } from '../data/presets';
import type {
  AppSettings,
  BackgroundConfig,
  CanvasAspect,
  StudioMode,
  VideoResolution,
} from '../types/studio';
import {
  canNativeShareFile,
  nativeShareFile,
  triggerDownload,
  type ExportResult,
} from '../utils/exporter';

interface ExportModalProps {
  mode: StudioMode;
  aspect: CanvasAspect;
  background: BackgroundConfig;
  duration: number;
  captionCount: number;
  settings: AppSettings;
  isExporting: boolean;
  exportProgress: number;
  exportStage: string;
  exportKind: 'image' | 'video';
  completedResult: ExportResult | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onExportImage: () => void;
  onExportVideo: () => void;
  onExportSrt: () => void;
  onCancelExport: () => void;
  onResetResult: () => void;
  onClose: () => void;
}

const VIDEO_QUALITY_OPTIONS: { res: VideoResolution; label: string; sub: string }[] = [
  { res: 360, label: '360p', sub: 'Fast' },
  { res: 480, label: '480p', sub: 'SD' },
  { res: 720, label: '720p', sub: 'HD' },
  { res: 1080, label: '1080p', sub: 'Full HD' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  mode,
  aspect,
  background,
  duration,
  captionCount,
  settings,
  isExporting,
  exportProgress,
  exportStage,
  exportKind,
  completedResult,
  onUpdateSettings,
  onExportImage,
  onExportVideo,
  onExportSrt,
  onCancelExport,
  onResetResult,
  onClose,
}) => {
  const dims = resolveCanvasDimensions(aspect, background);
  const finalW = Math.round(dims.width * settings.exportImageScale);
  const finalH = Math.round(dims.height * settings.exportImageScale);
  const videoRes: VideoResolution = settings.exportVideoResolution || 720;
  const videoDims = resolveVideoExportDimensions(aspect, videoRes, background);
  const aspectLabel = aspect === 'original' ? 'Original' : aspect;

  const ringRadius = 54;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.max(0, Math.min(100, exportProgress)) / 100);

  const shareSupported = completedResult ? canNativeShareFile(completedResult) : false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={() => !isExporting && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl shadow-2xl pb-safe"
        style={{
          backgroundColor: 'var(--bg-panel)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
        </div>

        {/* Header */}
        <div
          className="flex items-center justify-between px-5 pt-3 pb-3.5"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div>
            <h3 className="text-[15px] font-semibold tracking-tight">
              {isExporting
                ? exportKind === 'video'
                  ? 'Rendering Video'
                  : 'Saving Image'
                : completedResult
                ? 'Ready to Share'
                : 'Export'}
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {mode === 'video'
                ? `${videoDims.width} × ${videoDims.height} (${videoRes}p) · ${aspectLabel}`
                : `${finalW} × ${finalH} · ${aspectLabel}`}
            </p>
          </div>
          {!isExporting && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full transition active:scale-95"
              style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="p-5">
          {/* ================ STATE 1: LIVE ANIMATED RENDER / SAVE LOADER ================ */}
          {isExporting && (
            <div className="flex flex-col items-center py-4 text-center">
              {/* Custom Circular SVG Ring + Breathing Pulse + Live Percentage */}
              <div className="relative flex h-36 w-36 items-center justify-center">
                <div
                  className="animate-qalam-pulse-ring absolute inset-2 rounded-full"
                  style={{ border: '2px solid var(--accent)' }}
                />
                <svg className="h-36 w-36 -rotate-90" viewBox="0 0 132 132">
                  <circle
                    cx="66"
                    cy="66"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--bg-surface)"
                    strokeWidth="7"
                  />
                  <circle
                    cx="66"
                    cy="66"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    style={{ transition: 'stroke-dashoffset 180ms ease-out' }}
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-bold tracking-tight tabular-nums">
                    {exportProgress}%
                  </span>
                  <div className="mt-1.5 flex h-3 items-end gap-[3px]">
                    {[0, 120, 240, 360, 480].map((delay) => (
                      <span
                        key={delay}
                        className="animate-qalam-wave w-[3px] h-full rounded-full"
                        style={{
                          backgroundColor: 'var(--accent)',
                          animationDelay: `${delay}ms`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 text-sm font-semibold">{exportStage || 'Processing...'}</div>
              <p
                className="mt-1 text-xs"
                style={{
                  color: 'var(--text-muted)',
                  fontFamily: '"Mehr Nastaliq Web", serif',
                }}
              >
                {exportKind === 'video'
                  ? 'آپ کی ویڈیو اردو تحریر اور اینیمیشن کے ساتھ تیار ہو رہی ہے'
                  : 'اعلیٰ معیار کی اردو تصویر محفوظ ہو رہی ہے'}
              </p>

              {/* Shimmering linear bar */}
              <div
                className="relative mt-5 h-1.5 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div
                  className="relative h-full overflow-hidden rounded-full transition-all duration-150"
                  style={{ width: `${exportProgress}%`, backgroundColor: 'var(--accent)' }}
                >
                  <div className="animate-qalam-shimmer absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
                </div>
              </div>

              {/* Pipeline steps */}
              <div className="mt-4 grid w-full grid-cols-3 gap-2 text-[10px] font-medium">
                {[
                  { label: 'Urdu Fonts', threshold: 10 },
                  { label: exportKind === 'video' ? 'Frames' : 'Canvas', threshold: 50 },
                  { label: 'Save File', threshold: 95 },
                ].map((st) => {
                  const done = exportProgress >= st.threshold;
                  return (
                    <div
                      key={st.label}
                      className="rounded-xl py-1.5 text-center transition"
                      style={{
                        backgroundColor: done ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color: done ? 'var(--accent-strong)' : 'var(--text-muted)',
                      }}
                    >
                      {st.label}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onCancelExport}
                className="mt-6 rounded-xl px-5 py-2.5 text-xs font-semibold text-rose-400 transition active:scale-95"
                style={{ backgroundColor: 'rgba(239, 68, 68, 0.12)' }}
              >
                Cancel Render
              </button>
            </div>
          )}

          {/* ================ STATE 2: SAVED SUCCESS CELEBRATION ================ */}
          {!isExporting && completedResult && (
            <div className="flex flex-col items-center py-2 text-center">
              {completedResult.previewUrl && completedResult.mimeType.startsWith('image/') ? (
                <div className="relative mb-3">
                  <img
                    src={completedResult.previewUrl}
                    alt="Exported preview"
                    className="max-h-44 rounded-2xl object-contain shadow-xl"
                    style={{ border: '1px solid var(--border-strong)' }}
                  />
                  <div
                    className="animate-qalam-check absolute -right-2 -bottom-2 flex h-9 w-9 items-center justify-center rounded-full shadow-lg"
                    style={{ backgroundColor: 'var(--success)', color: '#ffffff' }}
                  >
                    <Check className="h-5 w-5 stroke-[2.6]" />
                  </div>
                </div>
              ) : completedResult.previewUrl && completedResult.mimeType.startsWith('video/') ? (
                <div className="relative mb-3 w-full">
                  <video
                    src={completedResult.previewUrl}
                    controls
                    playsInline
                    className="mx-auto max-h-48 w-full rounded-2xl bg-black object-contain shadow-xl"
                    style={{ border: '1px solid var(--border-strong)' }}
                  />
                </div>
              ) : (
                <div
                  className="animate-qalam-check flex h-16 w-16 items-center justify-center rounded-full"
                  style={{ backgroundColor: 'rgba(34, 197, 94, 0.16)', color: 'var(--success)' }}
                >
                  <Check className="h-8 w-8 stroke-[2.5]" />
                </div>
              )}

              <h4 className="mt-2 text-base font-bold">Saved Successfully</h4>
              <p className="mt-1 max-w-xs truncate text-xs" style={{ color: 'var(--text-secondary)' }}>
                {completedResult.width && completedResult.height
                  ? `${completedResult.width}×${completedResult.height} · `
                  : ''}
                {completedResult.durationSec ? `${completedResult.durationSec.toFixed(1)}s · ` : ''}
                {formatBytes(completedResult.sizeBytes)}
              </p>
              {completedResult.savedLocationLabel && (
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Saved in {completedResult.savedLocationLabel}
                </p>
              )}

              <div className="mt-6 flex w-full flex-col gap-2.5">
                {shareSupported && (
                  <button
                    type="button"
                    onClick={() => nativeShareFile(completedResult).catch(() => undefined)}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition active:scale-[0.98]"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    <Share2 className="h-4 w-4" />
                    <span>Share to WhatsApp / Reels / TikTok</span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => triggerDownload(completedResult.blob, completedResult.filename)}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-2xl text-xs font-semibold transition active:scale-[0.98]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Download className="h-4 w-4" />
                    <span>Save Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetResult();
                      onClose();
                    }}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-2xl text-xs font-bold transition active:scale-[0.98]"
                    style={{
                      backgroundColor: shareSupported ? 'var(--bg-surface)' : 'var(--accent)',
                      color: shareSupported ? 'var(--text-primary)' : 'var(--accent-ink)',
                    }}
                  >
                    <Check className="h-4 w-4 stroke-[2.5]" />
                    <span>Done</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================ STATE 3: CLEAN EXPORT CHOICES ================ */}
          {!isExporting && !completedResult && (
            <div className="flex max-h-[72dvh] flex-col gap-3 overflow-y-auto pr-0.5">
              {/* Video / Animated Clip Card (shown FIRST in Video mode!) */}
              <div
                className={`rounded-2xl p-4 ${mode === 'video' ? 'order-1' : 'order-2'}`}
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-xl"
                      style={{ backgroundColor: 'rgba(34, 197, 94, 0.14)', color: 'var(--success)' }}
                    >
                      <Film className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold">
                        {mode === 'video' ? 'Export Full Video' : 'Animated Reel Clip'}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {videoDims.width}×{videoDims.height} · {settings.exportVideoFps} FPS ·{' '}
                        {mode === 'video' ? `${duration.toFixed(1)}s` : `${settings.imageAnimDuration}s`}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Video Quality Selector: 360p / 480p / 720p / 1080p */}
                <div className="mb-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Video Quality
                    </span>
                    <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {videoDims.width} × {videoDims.height} px
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {VIDEO_QUALITY_OPTIONS.map((opt) => {
                      const active = videoRes === opt.res;
                      return (
                        <button
                          key={opt.res}
                          type="button"
                          onClick={() => onUpdateSettings({ exportVideoResolution: opt.res })}
                          className="flex flex-col items-center justify-center rounded-xl py-1.5 transition active:scale-95"
                          style={{
                            backgroundColor: active ? 'var(--accent)' : 'var(--bg-panel)',
                            color: active ? 'var(--accent-ink)' : 'var(--text-primary)',
                            boxShadow: active ? 'none' : 'inset 0 0 0 1px var(--border-subtle)',
                          }}
                        >
                          <span className="text-xs font-bold leading-tight">{opt.label}</span>
                          <span
                            className="text-[9px] font-medium"
                            style={{ opacity: active ? 0.85 : 0.6 }}
                          >
                            {opt.sub}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* FPS Quick Pills */}
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Frame Rate
                  </span>
                  <div className="flex gap-1">
                    {([24, 30, 60] as const).map((fps) => {
                      const active = settings.exportVideoFps === fps;
                      return (
                        <button
                          key={fps}
                          type="button"
                          onClick={() => onUpdateSettings({ exportVideoFps: fps })}
                          className="rounded-lg px-2.5 py-1 text-[10px] font-semibold transition"
                          style={{
                            backgroundColor: active ? 'var(--accent)' : 'var(--bg-panel)',
                            color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                          }}
                        >
                          {fps} FPS
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onExportVideo}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold text-white transition active:scale-[0.98]"
                  style={{ backgroundColor: '#16a34a' }}
                >
                  <Film className="h-4 w-4" />
                  <span>
                    {mode === 'video'
                      ? `Render ${videoRes}p Video (${duration.toFixed(1)}s)`
                      : `Render ${videoRes}p Animated Clip`}
                  </span>
                </button>
              </div>

              {/* Image Export Card */}
              <div
                className={`rounded-2xl p-4 ${mode === 'video' ? 'order-2' : 'order-1'}`}
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-xl"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-strong)' }}
                    >
                      <ImageIcon className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold">High-Resolution Image</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {finalW}×{finalH} px
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {(['png', 'jpeg', 'webp'] as const).map((fmt) => {
                      const active = settings.exportImageFormat === fmt;
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => onUpdateSettings({ exportImageFormat: fmt })}
                          className="rounded-lg px-2 py-1 text-[10px] font-semibold uppercase transition"
                          style={{
                            backgroundColor: active ? 'var(--accent)' : 'var(--bg-panel)',
                            color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                          }}
                        >
                          {fmt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onExportImage}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold transition active:scale-[0.98]"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  <Download className="h-4 w-4" />
                  <span>
                    Save Image (.{settings.exportImageFormat === 'jpeg' ? 'jpg' : settings.exportImageFormat})
                  </span>
                </button>
              </div>

              {captionCount > 0 && (
                <button
                  type="button"
                  onClick={onExportSrt}
                  className="order-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-xs font-semibold transition active:scale-[0.98]"
                  style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                >
                  <Subtitles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span>Download Subtitles (.SRT · {captionCount})</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
