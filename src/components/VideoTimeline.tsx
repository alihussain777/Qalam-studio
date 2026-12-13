import React, { useRef } from 'react';
import {
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Subtitles,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { TextLayer } from '../types/studio';
import { formatClock } from '../utils/urduTools';

interface VideoTimelineProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  muted: boolean;
  layers: TextLayer[];
  selectedLayerId: string | null;
  onSeek: (time: number) => void;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSelectLayer: (id: string) => void;
  onUpdateLayerTiming: (id: string, startTime: number, endTime: number) => void;
  onAddCaptionAtPlayhead: () => void;
  onAddTextAtPlayhead: () => void;
}

export const VideoTimeline: React.FC<VideoTimelineProps> = ({
  currentTime,
  duration,
  isPlaying,
  muted,
  layers,
  selectedLayerId,
  onSeek,
  onTogglePlay,
  onToggleMute,
  onSelectLayer,
  onUpdateLayerTiming,
  onAddCaptionAtPlayhead,
  onAddTextAtPlayhead,
}) => {
  const trackAreaRef = useRef<HTMLDivElement>(null);
  const safeDur = Math.max(1, duration);

  const captions = layers.filter((l) => l.kind === 'caption');
  const overlays = layers.filter((l) => l.kind === 'text');

  const clientXToTime = (clientX: number) => {
    const el = trackAreaRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Number((ratio * safeDur).toFixed(2));
  };

  const startScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    onSeek(clientXToTime(e.clientX));
    const move = (ev: PointerEvent) => onSeek(clientXToTime(ev.clientX));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const startClipDrag = (
    e: React.PointerEvent,
    layer: TextLayer,
    edge: 'body' | 'left' | 'right'
  ) => {
    e.stopPropagation();
    onSelectLayer(layer.id);
    const startX = e.clientX;
    const origStart = layer.startTime;
    const origEnd = layer.endTime;
    const clipLen = origEnd - origStart;
    const width = trackAreaRef.current?.getBoundingClientRect().width || 600;

    const move = (ev: PointerEvent) => {
      const deltaSec = ((ev.clientX - startX) / width) * safeDur;
      if (edge === 'body') {
        const nextStart = Math.max(0, Math.min(safeDur - clipLen, origStart + deltaSec));
        onUpdateLayerTiming(
          layer.id,
          Number(nextStart.toFixed(2)),
          Number((nextStart + clipLen).toFixed(2))
        );
      } else if (edge === 'left') {
        const nextStart = Math.max(0, Math.min(origEnd - 0.4, origStart + deltaSec));
        onUpdateLayerTiming(layer.id, Number(nextStart.toFixed(2)), origEnd);
      } else {
        const nextEnd = Math.min(safeDur, Math.max(origStart + 0.4, origEnd + deltaSec));
        onUpdateLayerTiming(layer.id, origStart, Number(nextEnd.toFixed(2)));
      }
    };

    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const ticks = Array.from({ length: 11 }, (_, i) => Number(((safeDur / 10) * i).toFixed(1)));
  const playheadPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));

  return (
    <div
      className="flex flex-col border-t select-none"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Controls bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSeek(Math.max(0, currentTime - 1))}
            className="rounded-md p-1.5 transition hover:bg-white/10"
            style={{ color: 'var(--text-secondary)' }}
            title="-1s"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-7 w-7 items-center justify-center rounded-full transition hover:brightness-110"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            title="Play / Pause"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onSeek(Math.min(safeDur, currentTime + 1))}
            className="rounded-md p-1.5 transition hover:bg-white/10"
            style={{ color: 'var(--text-secondary)' }}
            title="+1s"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="ml-1 rounded-md p-1.5 transition hover:bg-white/10"
            style={{ color: muted ? '#fb7185' : 'var(--text-secondary)' }}
            title={muted ? 'Unmute Video' : 'Mute Video'}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <span
            className="ml-2 rounded-md px-2 py-0.5 font-mono text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-input)',
              color: 'var(--accent-strong)',
            }}
          >
            {formatClock(currentTime)} / {formatClock(safeDur)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onAddCaptionAtPlayhead}
            className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition hover:brightness-110"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--accent-strong)',
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Caption Here</span>
          </button>
          <button
            type="button"
            onClick={onAddTextAtPlayhead}
            className="flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition hover:bg-white/10"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Overlay Text</span>
          </button>
        </div>
      </div>

      {/* Multi-Track Lanes */}
      <div className="flex h-32 overflow-hidden">
        {/* Track Labels */}
        <div
          className="flex w-28 shrink-0 flex-col border-r text-[11px] font-medium"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
        >
          <div
            className="flex h-6 items-center px-2.5 text-[10px] uppercase tracking-wider"
            style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            Timeline
          </div>
          <div
            className="flex flex-1 items-center gap-1.5 px-2.5"
            style={{ borderBottom: '1px solid var(--border-subtle)' }}
          >
            <Subtitles className="h-3.5 w-3.5 text-amber-400" />
            <span>Captions ({captions.length})</span>
          </div>
          <div className="flex flex-1 items-center gap-1.5 px-2.5">
            <Type className="h-3.5 w-3.5 text-emerald-400" />
            <span>Urdu Text ({overlays.length})</span>
          </div>
        </div>

        {/* Interactive Scrubber & Clip Tracks */}
        <div ref={trackAreaRef} className="relative flex flex-1 flex-col overflow-hidden">
          {/* Ruler */}
          <div
            onPointerDown={startScrub}
            className="relative flex h-6 cursor-ew-resize items-end justify-between border-b px-1 text-[10px] font-mono"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            {ticks.map((tk, i) => (
              <span key={i} className="pb-0.5">
                {tk}s
              </span>
            ))}
          </div>

          {/* Captions Lane */}
          <div
            onPointerDown={startScrub}
            className="relative flex-1 border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {captions.map((clip) => {
              const leftPct = (clip.startTime / safeDur) * 100;
              const widthPct = Math.max(3, ((clip.endTime - clip.startTime) / safeDur) * 100);
              const active = clip.id === selectedLayerId;
              return (
                <div
                  key={clip.id}
                  onPointerDown={(e) => startClipDrag(e, clip, 'body')}
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  className={`group absolute top-1.5 bottom-1.5 flex cursor-grab items-center overflow-hidden rounded-md border px-2 transition ${
                    active
                      ? 'border-amber-300 bg-amber-500/35 ring-1 ring-amber-300/80'
                      : 'border-amber-500/45 bg-amber-500/20 hover:bg-amber-500/30'
                  }`}
                >
                  {/* Left trim handle */}
                  <div
                    onPointerDown={(e) => startClipDrag(e, clip, 'left')}
                    className="absolute top-0 bottom-0 left-0 w-2 cursor-ew-resize bg-amber-400/50 opacity-0 transition group-hover:opacity-100"
                  />
                  <span
                    dir="rtl"
                    className="truncate text-xs font-medium text-amber-100"
                    style={{ fontFamily: `"${clip.fontFamily}", "Mehr Nastaliq Web", serif` }}
                  >
                    {clip.text}
                  </span>
                  {/* Right trim handle */}
                  <div
                    onPointerDown={(e) => startClipDrag(e, clip, 'right')}
                    className="absolute top-0 right-0 bottom-0 w-2 cursor-ew-resize bg-amber-400/50 opacity-0 transition group-hover:opacity-100"
                  />
                </div>
              );
            })}
          </div>

          {/* Overlay Text Lane (stacked cleanly per layer so overlapping clips never collide!) */}
          <div onPointerDown={startScrub} className="relative flex-1 overflow-y-auto py-1">
            <div className="flex flex-col gap-1">
              {overlays.map((clip) => {
                const leftPct = (clip.startTime / safeDur) * 100;
                const widthPct = Math.max(4, ((clip.endTime - clip.startTime) / safeDur) * 100);
                const active = clip.id === selectedLayerId;
                return (
                  <div key={clip.id} className="relative h-6 w-full">
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'body')}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className={`group absolute top-0 bottom-0 flex cursor-grab items-center overflow-hidden rounded-md border px-2 transition ${
                        active
                          ? 'border-emerald-300 bg-emerald-500/35 ring-1 ring-emerald-300/80'
                          : 'border-emerald-500/40 bg-emerald-500/20 hover:bg-emerald-500/30'
                      }`}
                    >
                      <div
                        onPointerDown={(e) => startClipDrag(e, clip, 'left')}
                        className="absolute top-0 bottom-0 left-0 w-2 cursor-ew-resize bg-emerald-400/50 opacity-0 transition group-hover:opacity-100"
                      />
                      <span
                        dir="rtl"
                        className="truncate text-[11px] font-medium text-emerald-100"
                        style={{ fontFamily: `"${clip.fontFamily}", "Mehr Nastaliq Web", serif` }}
                      >
                        {clip.text}
                      </span>
                      <div
                        onPointerDown={(e) => startClipDrag(e, clip, 'right')}
                        className="absolute top-0 right-0 bottom-0 w-2 cursor-ew-resize bg-emerald-400/50 opacity-0 transition group-hover:opacity-100"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Playhead Needle */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]"
            style={{ left: `${playheadPct}%` }}
          >
            <div className="absolute -top-0.5 -left-1.5 h-3 w-3.5 rounded-b-sm bg-rose-500" />
          </div>
        </div>
      </div>
    </div>
  );
};
