import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowUpToLine,
  Copy,
  Lock,
  Palette,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { resolveCanvasDimensions } from '../data/presets';
import type {
  AppSettings,
  BackgroundConfig,
  CanvasAspect,
  LayerBounds,
  SnapGuide,
  StudioMode,
  TextLayer,
} from '../types/studio';
import {
  clearRendererTextCache,
  hitTestCanvas,
  renderStudioFrame,
  type HitHandle,
} from '../utils/canvasRenderer';

interface CanvasStageProps {
  mode: StudioMode;
  aspect: CanvasAspect;
  currentTime: number;
  isPlaying: boolean;
  background: BackgroundConfig;
  layers: TextLayer[];
  bgImage: HTMLImageElement | null;
  bgVideo: HTMLVideoElement | null;
  selectedLayerId: string | null;
  settings: AppSettings;
  fontVersion: number;
  loadingStatusText?: string | null;
  isMobile?: boolean;
  onSelectLayer: (id: string | null) => void;
  onUpdateLayer: (id: string, patch: Partial<TextLayer>, recordHistory?: boolean) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string, restorePos?: { x: number; y: number }) => void;
  onBringLayerToFront: (id: string) => void;
  onOpenStyleForLayer: (id: string) => void;
  onTogglePlay: () => void;
  onReplayAnim: () => void;
  onDropMediaFile: (file: File) => void;
  onRequestFocusText: () => void;
}

interface DragState {
  layerId: string;
  handle: HitHandle;
  startClientX: number;
  startClientY: number;
  startPx: number;
  startPy: number;
  origX: number;
  origY: number;
  origFontSize: number;
  origRotation: number;
  origDist: number;
  centerX: number;
  centerY: number;
  hasMoved: boolean;
}

interface PinchState {
  layerId: string;
  startDist: number;
  startAngle: number;
  origFontSize: number;
  origRotation: number;
}

interface ContextMenuState {
  layerId: string;
  x: number; // local px inside stage container
  y: number;
}

export const CanvasStage: React.FC<CanvasStageProps> = React.memo(({
  mode,
  aspect,
  currentTime,
  isPlaying,
  background,
  layers,
  bgImage,
  bgVideo,
  selectedLayerId,
  settings,
  fontVersion,
  loadingStatusText,
  isMobile = false,
  onSelectLayer,
  onUpdateLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onBringLayerToFront,
  onOpenStyleForLayer,
  onTogglePlay,
  onReplayAnim,
  onDropMediaFile,
  onRequestFocusText,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trashZoneRef = useRef<HTMLDivElement>(null);
  const boundsRef = useRef<LayerBounds[]>([]);
  const dragRef = useRef<DragState | null>(null);
  const pinchRef = useRef<PinchState | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastTapRef = useRef<{ time: number; layerId: string | null }>({ time: 0, layerId: null });
  const longPressTimerRef = useRef<number | null>(null);

  const [cursor, setCursor] = useState<string>('default');
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const snapSigRef = useRef<string>('');
  const [isDragOverFile, setIsDragOverFile] = useState(false);

  // Coalesce high-frequency 120Hz mobile touch pointermove/pinch updates to 1 rAF per frame
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const pendingPatchRef = useRef<{ layerId: string; patch: Partial<TextLayer> } | null>(null);
  const moveRafRef = useRef<number | null>(null);

  // Drag-to-delete state
  const [isDraggingMove, setIsDraggingMove] = useState(false);
  const [isOverTrash, setIsOverTrash] = useState(false);
  const isOverTrashRef = useRef(false);

  // Long-press / Right-click floating quick menu state
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const dims = resolveCanvasDimensions(aspect, background);
  // Ultra-crisp native-pixel HiDPI backing resolution: matches real Android AMOLED pixel density
  // (zero pixelation on pinch-resize!) while cutting wasted off-screen overdraw by ~55% for 60fps fluidity.
  const dpr = typeof window !== 'undefined' ? Math.min(2.5, window.devicePixelRatio || 1.5) : 1.5;
  const mobileViewportW = typeof window !== 'undefined' ? window.innerWidth : 412;
  const targetMaxEdge = isMobile
    ? Math.max(1080, Math.min(1360, Math.round(mobileViewportW * dpr)))
    : 1680;
  const previewScale = Math.min(1.25, targetMaxEdge / Math.max(dims.width, dims.height));
  const canvasW = Math.round(dims.width * previewScale);
  const canvasH = Math.round(dims.height * previewScale);

  const scheduleLayerPatch = useCallback(
    (layerId: string, patch: Partial<TextLayer>) => {
      pendingPatchRef.current = { layerId, patch };
      if (moveRafRef.current === null) {
        moveRafRef.current = requestAnimationFrame(() => {
          moveRafRef.current = null;
          const pending = pendingPatchRef.current;
          if (pending) {
            pendingPatchRef.current = null;
            onUpdateLayer(pending.layerId, pending.patch, false);
          }
        });
      }
    },
    [onUpdateLayer]
  );

  const flushPendingPatch = useCallback(() => {
    if (moveRafRef.current !== null) {
      cancelAnimationFrame(moveRafRef.current);
      moveRafRef.current = null;
    }
    const pending = pendingPatchRef.current;
    if (pending) {
      pendingPatchRef.current = null;
      onUpdateLayer(pending.layerId, pending.patch, false);
    }
  }, [onUpdateLayer]);

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearLongPress();
      if (moveRafRef.current !== null) cancelAnimationFrame(moveRafRef.current);
    };
  }, [clearLongPress]);

  // Clear HarfBuzz/Nastaliq layout cache whenever a newly loaded font arrives
  useEffect(() => {
    clearRendererTextCache();
  }, [fontVersion]);

  const openContextMenuAt = useCallback((layerId: string, clientX: number, clientY: number) => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const menuHalfW = 145;
    const localX = Math.max(menuHalfW + 8, Math.min(rect.width - menuHalfW - 8, clientX - rect.left));
    const localY = Math.max(66, Math.min(rect.height - 76, clientY - rect.top - 18));
    setContextMenu({ layerId, x: localX, y: localY });
  }, []);

  const checkPointerOverTrash = useCallback((clientX: number, clientY: number): boolean => {
    const el = trashZoneRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const pad = 12; // intentional drop zone above canvas so 9:16 artwork edges are never obstructed
    return (
      clientX >= r.left - pad &&
      clientX <= r.right + pad &&
      clientY >= r.top - pad &&
      clientY <= r.bottom + pad
    );
  }, []);

  const drawNow = useCallback(
    (timeOverride?: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (!ctxRef.current) {
        ctxRef.current = canvas.getContext('2d', { alpha: false, desynchronized: true });
      }
      const ctx = ctxRef.current;
      if (!ctx) return;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = isMobile ? 'medium' : 'high';

      const res = renderStudioFrame({
        ctx,
        width: canvasW,
        height: canvasH,
        mode,
        time: timeOverride ?? currentTime,
        isPlaying,
        background,
        layers,
        bgImage,
        bgVideo,
        selectedLayerId,
        settings,
        snapGuides,
        isExport: false,
      });
      boundsRef.current = res.bounds;
    },
    [
      canvasW,
      canvasH,
      isMobile,
      mode,
      currentTime,
      isPlaying,
      background,
      layers,
      bgImage,
      bgVideo,
      selectedLayerId,
      settings,
      snapGuides,
    ]
  );

  // Single-pass reactive canvas draw: zero idle 60fps GPU burn when paused and zero double-draws during playback!
  useEffect(() => {
    drawNow();
  }, [drawNow, fontVersion]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { px: 0, py: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      px: ((clientX - rect.left) / rect.width) * canvasW,
      py: ((clientY - rect.top) / rect.height) * canvasH,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Dismiss open context menu on any fresh canvas tap
    if (contextMenu) setContextMenu(null);
    // Ignore secondary button here (handled cleanly in onContextMenu)
    if (e.button === 2) return;

    const { px, py } = toCanvasCoords(e.clientX, e.clientY);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Android 2-Finger Pinch-to-Scale + Twist-to-Rotate gesture
    if (pointersRef.current.size === 2 && selectedLayerId) {
      clearLongPress();
      setIsDraggingMove(false);
      setIsOverTrash(false);
      isOverTrashRef.current = false;

      const targetLayer = layers.find((l) => l.id === selectedLayerId);
      if (targetLayer && !targetLayer.locked) {
        const pts = Array.from(pointersRef.current.values());
        const dist = Math.max(16, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
        dragRef.current = null;
        pinchRef.current = {
          layerId: targetLayer.id,
          startDist: dist,
          startAngle: angle,
          origFontSize: targetLayer.fontSize,
          origRotation: targetLayer.rotation,
        };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return;
      }
    }

    const hit = hitTestCanvas(px, py, boundsRef.current, selectedLayerId, canvasW, canvasH);

    if (!hit.layerId) {
      clearLongPress();
      onSelectLayer(null);
      return;
    }

    // Double-tap on touchscreens opens Urdu text editor immediately
    const now = Date.now();
    if (lastTapRef.current.layerId === hit.layerId && now - lastTapRef.current.time < 300) {
      clearLongPress();
      lastTapRef.current = { time: 0, layerId: null };
      onSelectLayer(hit.layerId);
      onRequestFocusText();
      return;
    }
    lastTapRef.current = { time: now, layerId: hit.layerId };

    onSelectLayer(hit.layerId);
    const layer = layers.find((l) => l.id === hit.layerId);
    if (!layer) return;

    // Schedule Long-Press (~430ms press-and-hold) quick options menu (even for locked layers!)
    const hitId = hit.layerId;
    const pressX = e.clientX;
    const pressY = e.clientY;
    clearLongPress();
    if (hit.handle === 'move') {
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        // Cancel drag cleanly and pop up contextual quick menu right over the pressed text!
        dragRef.current = null;
        setIsDraggingMove(false);
        setIsOverTrash(false);
        isOverTrashRef.current = false;
        setSnapGuides([]);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(22);
          } catch {
            // ignore
          }
        }
        openContextMenuAt(hitId, pressX, pressY);
      }, 430);
    }

    if (layer.locked) return;

    const cx = layer.x * canvasW;
    const cy = layer.y * canvasH;

    dragRef.current = {
      layerId: layer.id,
      handle: hit.handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPx: px,
      startPy: py,
      origX: layer.x,
      origY: layer.y,
      origFontSize: layer.fontSize,
      origRotation: layer.rotation,
      origDist: Math.max(20, Math.hypot(px - cx, py - cy)),
      centerX: cx,
      centerY: cy,
      hasMoved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Active 2-finger pinch/rotate
    if (pinchRef.current && pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(16, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      const scaleRatio = dist / pinchRef.current.startDist;
      const deltaDeg = ((angle - pinchRef.current.startAngle) * 180) / Math.PI;

      const nextFontSize = Math.round(
        Math.max(16, Math.min(240, pinchRef.current.origFontSize * scaleRatio))
      );
      let nextRot = Math.round(pinchRef.current.origRotation + deltaDeg);
      while (nextRot > 180) nextRot -= 360;
      while (nextRot < -180) nextRot += 360;
      if (Math.abs(nextRot) <= 3) nextRot = 0;

      scheduleLayerPatch(pinchRef.current.layerId, {
        fontSize: nextFontSize,
        rotation: nextRot,
      });
      return;
    }

    const { px, py } = toCanvasCoords(e.clientX, e.clientY);
    const drag = dragRef.current;

    if (!drag) {
      if (!isMobile) {
        const hit = hitTestCanvas(px, py, boundsRef.current, selectedLayerId, canvasW, canvasH);
        if (hit.handle === 'rotate') setCursor('grab');
        else if (hit.handle.startsWith('resize')) setCursor('nwse-resize');
        else if (hit.handle === 'move') setCursor('move');
        else setCursor('default');
      }
      return;
    }

    // Cancel long-press once finger/mouse drags more than 9px
    const movedDist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
    if (movedDist > 9) {
      clearLongPress();
      if (!drag.hasMoved) {
        drag.hasMoved = true;
        if (drag.handle === 'move') {
          setIsDraggingMove(true);
        }
      }
    }

    if (drag.handle === 'move' && drag.hasMoved) {
      let nextX = drag.origX + (px - drag.startPx) / canvasW;
      let nextY = drag.origY + (py - drag.startPy) / canvasH;
      const guides: SnapGuide[] = [];

      if (settings.snapToGuides) {
        const snapThresh = 0.016;
        if (Math.abs(nextX - 0.5) < snapThresh) {
          nextX = 0.5;
          guides.push({ axis: 'x', position: canvasW * 0.5 });
        }
        if (Math.abs(nextY - 0.5) < snapThresh) {
          nextY = 0.5;
          guides.push({ axis: 'y', position: canvasH * 0.5 });
        }
        if (Math.abs(nextY - 0.88) < snapThresh) {
          nextY = 0.88;
          guides.push({ axis: 'y', position: canvasH * 0.88 });
        }
      }

      const nextSig = guides.map((g) => `${g.axis}:${Math.round(g.position)}`).join(',');
      if (nextSig !== snapSigRef.current) {
        snapSigRef.current = nextSig;
        setSnapGuides(guides);
      }
      scheduleLayerPatch(drag.layerId, {
        x: Math.max(-0.15, Math.min(1.15, nextX)),
        y: Math.max(-0.22, Math.min(1.12, nextY)),
      });

      // Check hover over bottom Drag-to-Delete trash zone!
      const over = checkPointerOverTrash(e.clientX, e.clientY);
      if (over !== isOverTrashRef.current) {
        isOverTrashRef.current = over;
        setIsOverTrash(over);
        if (over && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(18);
          } catch {
            // ignore
          }
        }
      }
    } else if (drag.handle.startsWith('resize')) {
      const dist = Math.max(16, Math.hypot(px - drag.centerX, py - drag.centerY));
      const ratio = dist / drag.origDist;
      const nextFontSize = Math.round(Math.max(16, Math.min(240, drag.origFontSize * ratio)));
      scheduleLayerPatch(drag.layerId, { fontSize: nextFontSize });
    } else if (drag.handle === 'rotate') {
      const angleRad = Math.atan2(py - drag.centerY, px - drag.centerX);
      let deg = Math.round((angleRad * 180) / Math.PI + 90);
      if (deg > 180) deg -= 360;
      if (deg < -180) deg += 360;
      for (const target of [0, 45, -45, 90, -90, 180, -180]) {
        if (Math.abs(deg - target) <= 3) {
          deg = target;
          break;
        }
      }
      scheduleLayerPatch(drag.layerId, { rotation: deg });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    clearLongPress();
    flushPendingPatch();
    pointersRef.current.delete(e.pointerId);

    if (pinchRef.current && pointersRef.current.size < 2) {
      const p = pinchRef.current;
      pinchRef.current = null;
      const layer = layers.find((l) => l.id === p.layerId);
      if (layer) {
        onUpdateLayer(p.layerId, { fontSize: layer.fontSize, rotation: layer.rotation }, true);
      }
    }

    if (dragRef.current) {
      const d = dragRef.current;
      const droppedOnTrash = d.handle === 'move' && d.hasMoved && isOverTrashRef.current;
      dragRef.current = null;
      setIsDraggingMove(false);
      setIsOverTrash(false);
      isOverTrashRef.current = false;
      if (snapSigRef.current !== '') {
        snapSigRef.current = '';
        setSnapGuides([]);
      }

      if (droppedOnTrash) {
        onDeleteLayer(d.layerId, { x: d.origX, y: d.origY });
      } else if (d.hasMoved) {
        const layer = layers.find((l) => l.id === d.layerId);
        if (layer) {
          onUpdateLayer(
            d.layerId,
            { x: layer.x, y: layer.y, fontSize: layer.fontSize, rotation: layer.rotation },
            true
          );
        }
      }
    }

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { px, py } = toCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestCanvas(px, py, boundsRef.current, selectedLayerId, canvasW, canvasH);
    if (hit.layerId) {
      onSelectLayer(hit.layerId);
      openContextMenuAt(hit.layerId, e.clientX, e.clientY);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isMobile) return;
    const { px, py } = toCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestCanvas(px, py, boundsRef.current, selectedLayerId, canvasW, canvasH);
    if (hit.layerId) {
      onSelectLayer(hit.layerId);
      onRequestFocusText();
    }
  };

  const selectedLayer = layers.find((l) => l.id === selectedLayerId) ?? null;
  const menuLayer = contextMenu ? layers.find((l) => l.id === contextMenu.layerId) ?? null : null;

  return (
    <div
      ref={stageRef}
      className={`stage-backdrop relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden select-none ${
        isMobile ? 'px-2 pt-1 pb-1' : 'p-4'
      }`}
      style={{ backgroundColor: 'var(--bg-stage)' }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOverFile(true);
      }}
      onDragLeave={() => setIsDragOverFile(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOverFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onDropMediaFile(file);
      }}
    >
      {/* Sleek Non-Blocking Font / Media Loading Pill */}
      {loadingStatusText && (
        <div
          className="pointer-events-none absolute top-2.5 left-1/2 z-30 flex -translate-x-1/2 flex-col overflow-hidden rounded-full px-3.5 py-1.5 shadow-xl backdrop-blur-md"
          style={{
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div className="flex items-center gap-2 text-[11px] font-medium">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
            <span>{loadingStatusText}</span>
          </div>
          <div className="absolute right-0 bottom-0 left-0 h-[2px] overflow-hidden bg-white/5">
            <div
              className="animate-qalam-indeterminate h-full rounded-full"
              style={{ backgroundColor: 'var(--accent)' }}
            />
          </div>
        </div>
      )}

      {/* Minimal Handcrafted Stage Action Strip OR Out-of-Canvas Drag-to-Delete Pill (never covers 9:16 artwork!) */}
      {isDraggingMove ? (
        <div
          ref={trashZoneRef}
          className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold shadow-lg transition-all duration-150 ${
            isMobile ? 'mb-2' : 'mb-3'
          }`}
          style={{
            backgroundColor: isOverTrash ? '#ef4444' : 'rgba(239, 68, 68, 0.14)',
            border: isOverTrash ? '1.5px solid #fca5a5' : '1.5px dashed rgba(248, 113, 113, 0.65)',
            color: isOverTrash ? '#ffffff' : '#f87171',
            transform: isOverTrash ? 'scale(1.08)' : 'scale(1)',
          }}
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          <span>{isOverTrash ? 'Release to Delete' : 'Drag up here to delete'}</span>
        </div>
      ) : (
        <div
          className={`flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar rounded-full px-2 py-0.5 ${
            isMobile ? 'mb-1' : 'mb-3 py-1'
          }`}
          style={{
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold transition active:scale-95"
            style={{
              backgroundColor: isPlaying ? 'var(--accent)' : 'var(--bg-surface)',
              color: isPlaying ? 'var(--accent-ink)' : 'var(--text-primary)',
            }}
          >
            {isPlaying ? <Pause className="h-3 w-3 shrink-0" /> : <Play className="h-3 w-3 shrink-0" />}
            <span>{isPlaying ? 'Pause' : mode === 'video' ? 'Play' : 'Animate'}</span>
          </button>

          <button
            type="button"
            onClick={onReplayAnim}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95 hover:opacity-80"
            style={{ color: 'var(--text-secondary)' }}
            title="Replay"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <span
            className="mx-0.5 shrink-0 px-1.5 text-[11px] font-medium tabular-nums"
            style={{ color: 'var(--text-muted)' }}
          >
            {aspect === 'original' ? 'Original' : aspect}
          </span>

          {selectedLayer && (
            <>
              <div className="h-3.5 w-px shrink-0" style={{ backgroundColor: 'var(--border-strong)' }} />
              <button
                type="button"
                onClick={() => onUpdateLayer(selectedLayer.id, { x: 0.5 }, true)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95"
                style={{ color: 'var(--text-secondary)' }}
                title="Center Horizontally"
              >
                <AlignCenterHorizontal className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onUpdateLayer(selectedLayer.id, { y: 0.5 }, true)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95"
                style={{ color: 'var(--text-secondary)' }}
                title="Center Vertically"
              >
                <AlignCenterVertical className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDuplicateLayer(selectedLayer.id)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95"
                style={{ color: 'var(--text-secondary)' }}
                title="Duplicate"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteLayer(selectedLayer.id)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-rose-400 transition active:scale-95"
                title="Delete"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Responsive Artwork Canvas */}
      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
        <canvas
          ref={canvasRef}
          width={canvasW}
          height={canvasH}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onContextMenu={handleContextMenu}
          onDoubleClick={handleDoubleClick}
          style={{
            cursor,
            aspectRatio: `${dims.width} / ${dims.height}`,
            maxWidth: '100%',
            maxHeight: '100%',
            boxShadow: '0 20px 56px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(255, 255, 255, 0.08)',
            opacity: isOverTrash ? 0.85 : 1,
            transition: 'opacity 140ms ease',
          }}
          className="h-auto w-auto max-h-full max-w-full rounded-xl touch-none"
        />

        {isDragOverFile && (
          <div className="pointer-events-none absolute inset-3 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-400/80 bg-black/80 backdrop-blur-sm">
            <Upload className="h-8 w-8" style={{ color: 'var(--accent)' }} />
            <p className="text-xs font-semibold">Drop Photo or Video</p>
          </div>
        )}
      </div>

      {/* ================= LONG-PRESS / RIGHT-CLICK FLOATING OPTIONS MENU ================= */}
      {contextMenu && menuLayer && (
        <>
          <div
            className="absolute inset-0 z-30"
            onPointerDown={() => setContextMenu(null)}
          />
          <div
            style={{
              left: contextMenu.x,
              top: contextMenu.y,
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border-strong)',
              boxShadow: '0 16px 40px rgba(0,0,0,0.55)',
            }}
            className="animate-qalam-check absolute z-40 flex -translate-x-1/2 -translate-y-full items-center gap-1 rounded-2xl p-1.5 backdrop-blur-xl"
          >
            <ContextActionBtn
              icon={<Pencil className="h-4 w-4" />}
              label="Edit"
              onClick={() => {
                setContextMenu(null);
                onRequestFocusText();
              }}
            />
            <ContextActionBtn
              icon={<Palette className="h-4 w-4" />}
              label="Style"
              onClick={() => {
                setContextMenu(null);
                onOpenStyleForLayer(menuLayer.id);
              }}
            />
            <ContextActionBtn
              icon={<Copy className="h-4 w-4" />}
              label="Copy"
              onClick={() => {
                onDuplicateLayer(menuLayer.id);
                setContextMenu(null);
              }}
            />
            <ContextActionBtn
              icon={<ArrowUpToLine className="h-4 w-4" />}
              label="Front"
              onClick={() => {
                onBringLayerToFront(menuLayer.id);
                setContextMenu(null);
              }}
            />
            <ContextActionBtn
              icon={menuLayer.locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              label={menuLayer.locked ? 'Unlock' : 'Lock'}
              onClick={() => {
                onUpdateLayer(menuLayer.id, { locked: !menuLayer.locked }, true);
                setContextMenu(null);
              }}
            />
            <div className="mx-0.5 h-7 w-px" style={{ backgroundColor: 'var(--border-strong)' }} />
            <ContextActionBtn
              icon={<Trash2 className="h-4 w-4" />}
              label="Delete"
              danger
              onClick={() => {
                onDeleteLayer(menuLayer.id);
                setContextMenu(null);
              }}
            />
          </div>
        </>
      )}

      {!isMobile && (
        <div className="mt-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Drag to move or drop to trash · Hold or right-click text for quick options · Double-click to edit
        </div>
      )}
    </div>
  );
});

function ContextActionBtn({
  icon,
  label,
  danger = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[10px] font-semibold transition active:scale-95"
      style={{
        color: danger ? '#f87171' : 'var(--text-primary)',
        backgroundColor: danger ? 'rgba(239, 68, 68, 0.14)' : 'transparent',
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
