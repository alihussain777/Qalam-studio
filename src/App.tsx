import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Film,
  Image as ImageIcon,
  Plus,
  Redo2,
  Settings,
  Subtitles,
  Undo2,
  Upload,
} from 'lucide-react';
import { CanvasStage } from './components/CanvasStage';
import type { LeftTab } from './components/LeftSidebar';
import { MobileBottomDock, type MobileTab } from './components/MobileBottomDock';
import type { SettingsTab } from './components/SettingsModal';
import { BUILTIN_URDU_FONTS, ensureFontLoaded } from './data/fonts';

// Lazy-load desktop-only sidebars & on-demand modals so Android cold-start JS parse is ultra-fast!
const LeftSidebar = lazy(() =>
  import('./components/LeftSidebar').then((m) => ({ default: m.LeftSidebar }))
);
const RightInspector = lazy(() =>
  import('./components/RightInspector').then((m) => ({ default: m.RightInspector }))
);
const VideoTimeline = lazy(() =>
  import('./components/VideoTimeline').then((m) => ({ default: m.VideoTimeline }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
);
const ApiKeyGuideModal = lazy(() =>
  import('./components/ApiKeyGuideModal').then((m) => ({ default: m.ApiKeyGuideModal }))
);
import {
  CAPTION_STYLE_PRESETS,
  DEFAULT_BACKGROUND,
  DEFAULT_SETTINGS,
  INITIAL_IMAGE_LAYERS,
  SAMPLE_VIDEO_CAPTIONS,
  createCaptionLayer,
  createTextLayer,
} from './data/presets';
import type {
  AppSettings,
  BackgroundConfig,
  CanvasAspect,
  CaptionStylePreset,
  StudioMode,
  StudioProject,
  StylePreset,
  TextLayer,
  UrduFont,
} from './types/studio';
import type { ExportResult } from './utils/exporter';
import { t } from './utils/i18n';
import {
  deleteSavedCustomFont,
  exportSRT,
  loadSavedCustomFonts,
  parseSRT,
  saveAndRegisterCustomFont,
  type ParsedSrtCue,
} from './utils/urduTools';

const PROJECT_STORAGE_KEY = 'qalam_studio_project_v1';
const SETTINGS_STORAGE_KEY = 'qalam_studio_settings_v1';
const FAV_FONTS_KEY = 'qalam_studio_fav_fonts_v1';

/** Fields that belong strictly to an individual caption cue (never synced across all captions). */
const CAPTION_PER_CUE_ONLY_KEYS = new Set<keyof TextLayer>([
  'id',
  'kind',
  'name',
  'text',
  'startTime',
  'endTime',
  'visible',
  'locked',
]);

function extractCaptionStylePatch(layer: TextLayer): Partial<TextLayer> {
  const out: Partial<TextLayer> = {};
  (Object.keys(layer) as (keyof TextLayer)[]).forEach((key) => {
    if (!CAPTION_PER_CUE_ONLY_KEYS.has(key)) {
      (out as Record<string, unknown>)[key] = layer[key];
    }
  });
  return out;
}

interface HistorySnapshot {
  layers: TextLayer[];
  background: BackgroundConfig;
  aspect: CanvasAspect;
}

export function App() {
  // ---------------- Responsive Mobile Detection ----------------
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // ---------------- Settings & Custom Fonts ----------------
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [customFonts, setCustomFonts] = useState<UrduFont[]>([]);
  const [favoriteFonts, setFavoriteFonts] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAV_FONTS_KEY);
      return raw
        ? JSON.parse(raw)
        : ['jameel-noori', 'jameel-kasheeda', 'mehr-nastaliq', 'alvi-lahori', 'gulzar', 'lalezar'];
    } catch {
      return ['jameel-noori', 'mehr-nastaliq', 'gulzar'];
    }
  });
  const [loadingFontId, setLoadingFontId] = useState<string | null>(null);
  const [loadingStatusText, setLoadingStatusText] = useState<string | null>(null);
  const [fontVersion, setFontVersion] = useState(0);

  const allFonts = useMemo(() => [...customFonts, ...BUILTIN_URDU_FONTS], [customFonts]);

  // ---------------- Core Studio Project State ----------------
  const [projectName, setProjectName] = useState('Qalam Urdu Design');
  const [mode, setMode] = useState<StudioMode>('image');
  const [aspect, setAspect] = useState<CanvasAspect>('1:1');
  const [duration, setDuration] = useState<number>(10);
  const [background, setBackground] = useState<BackgroundConfig>(DEFAULT_BACKGROUND);
  const [layers, setLayers] = useState<TextLayer[]>(INITIAL_IMAGE_LAYERS);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>('welcome-main');

  // Undo / Redo History
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [future, setFuture] = useState<HistorySnapshot[]>([]);

  // Playback & Video Media Refs
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [videoReadyTick, setVideoReadyTick] = useState(0);

  // UI Chrome State
  const [leftTab, setLeftTab] = useState<LeftTab>('fonts');
  const [mobileTab, setMobileTab] = useState<MobileTab | null>(null);
  const [activeCaptionStyleId, setActiveCaptionStyleId] = useState<string>('royal-nastaliq-gold');
  const [applyCaptionStyleToAll, setApplyCaptionStyleToAll] = useState<boolean>(true);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [showApiGuide, setShowApiGuide] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStage, setExportStage] = useState('');
  const [exportKind, setExportKind] = useState<'image' | 'video'>('image');
  const [completedExport, setCompletedExport] = useState<ExportResult | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const desktopTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mobileTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const quickMediaInputRef = useRef<HTMLInputElement | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  // Apply studio theme attribute & mobile browser theme-color
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        settings.theme === 'clean-light' ? '#ffffff' : settings.theme === 'midnight-gold' ? '#0c0b09' : '#09090b'
      );
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  // Boot: restore custom fonts, auto-saved project, and preload flagship Nastaliq fonts
  useEffect(() => {
    loadSavedCustomFonts().then((loaded) => {
      if (loaded.length > 0) {
        setCustomFonts(loaded);
        setFontVersion((v) => v + 1);
      }
    });

    try {
      const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as StudioProject;
        if (saved && Array.isArray(saved.layers) && saved.layers.length > 0) {
          setProjectName(saved.name || 'Qalam Urdu Design');
          setMode(saved.mode || 'image');
          setDuration(saved.duration || 10);
          const cleanBg = { ...DEFAULT_BACKGROUND, ...saved.background };
          let restoredAspect = saved.aspect || '1:1';
          if (cleanBg.imageUrl?.startsWith('blob:')) {
            cleanBg.imageUrl = undefined;
            if (cleanBg.type === 'image') cleanBg.type = 'gradient';
            if (restoredAspect === 'original') restoredAspect = '1:1';
          }
          if (cleanBg.videoUrl?.startsWith('blob:')) {
            cleanBg.videoUrl = undefined;
            if (cleanBg.type === 'video') cleanBg.type = 'demo-video';
            if (restoredAspect === 'original') restoredAspect = '9:16';
          }
          setAspect(restoredAspect);
          setBackground(cleanBg);
          setLayers(saved.layers);
          setSelectedLayerId(saved.layers[0]?.id ?? null);
        }
      }
    } catch {
      // ignore
    }

    setLoadingStatusText('Loading Nastaliq fonts...');
    Promise.all([
      ensureFontLoaded('Jameel Noori Nastaleeq'),
      ensureFontLoaded('Mehr Nastaliq Web'),
    ]).then(() => {
      setFontVersion((v) => v + 1);
      setLoadingStatusText(null);
    });
  }, []);

  // Auto-save debounced (paused while playing so JSON serialization never causes a dropped frame on mobile)
  useEffect(() => {
    if (!settings.autoSave || isPlaying) return;
    const timer = setTimeout(() => {
      try {
        const payload: StudioProject = {
          version: 1,
          name: projectName,
          mode,
          aspect,
          duration,
          background,
          layers,
        };
        localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [settings.autoSave, isPlaying, projectName, mode, aspect, duration, background, layers]);

  // Image element loader
  useEffect(() => {
    if (!background.imageUrl) {
      setBgImage(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setBgImage(img);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        setBackground((b) =>
          b.mediaWidth === img.naturalWidth && b.mediaHeight === img.naturalHeight
            ? b
            : { ...b, mediaWidth: img.naturalWidth, mediaHeight: img.naturalHeight }
        );
      }
      setFontVersion((v) => v + 1);
      setLoadingStatusText(null);
    };
    img.src = background.imageUrl;
  }, [background.imageUrl]);

  // Video audio sync
  useEffect(() => {
    const vid = videoElRef.current;
    if (!vid) return;
    vid.muted = background.muted;
    vid.volume = background.muted ? 0 : background.volume;
  }, [background.muted, background.volume]);

  // Playback clock
  useEffect(() => {
    if (!isPlaying) return;
    const activeDur = mode === 'video' ? Math.max(1, duration) : settings.imageAnimDuration;
    const vid = background.type === 'video' ? videoElRef.current : null;

    if (vid) {
      vid.currentTime = currentTime >= activeDur - 0.05 ? 0 : currentTime;
      vid.play().catch(() => undefined);
    }

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;

      if (vid && !vid.paused) {
        const tSec = vid.currentTime;
        if (tSec >= activeDur || vid.ended) {
          vid.currentTime = 0;
          setCurrentTime(0);
        } else {
          setCurrentTime(tSec);
        }
      } else {
        setCurrentTime((prev) => {
          const next = prev + dt;
          return next >= activeDur ? 0 : next;
        });
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      if (vid) vid.pause();
    };
  }, [isPlaying, mode, duration, background.type, settings.imageAnimDuration]);

  // ---------------- History ----------------
  const pushHistory = useCallback(
    (layersOverride?: TextLayer[]) => {
      setHistory((h) => [...h.slice(-39), { layers: layersOverride ?? layers, background, aspect }]);
      setFuture([]);
    },
    [layers, background, aspect]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setFuture((prev) => [{ layers, background, aspect }, ...prev.slice(0, 39)]);
    setLayers(last.layers);
    setBackground(last.background);
    setAspect(last.aspect);
    setSelectedLayerId((curr) =>
      curr && last.layers.some((l) => l.id === curr)
        ? curr
        : last.layers[last.layers.length - 1]?.id ?? null
    );
  }, [history, layers, background, aspect]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const [first, ...rest] = future;
    setFuture(rest);
    setHistory((prev) => [...prev.slice(-39), { layers, background, aspect }]);
    setLayers(first.layers);
    setBackground(first.background);
    setAspect(first.aspect);
  }, [future, layers, background, aspect]);

  // ---------------- Layer Actions ----------------
  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedLayerId) ?? null,
    [layers, selectedLayerId]
  );

  const handleUpdateLayer = useCallback(
    (id: string, patch: Partial<TextLayer>, recordHistory = false) => {
      if (recordHistory) pushHistory();
      setLayers((prev) => {
        const target = prev.find((l) => l.id === id);
        if (!target) return prev;

        // When "All Captions" mode is ON, broadcast visual/style/layout/motion edits
        // to every caption cue simultaneously while keeping text & timing per-cue.
        if (applyCaptionStyleToAll && target.kind === 'caption') {
          const sharedPatch: Partial<TextLayer> = {};
          const localPatch: Partial<TextLayer> = {};
          let hasShared = false;
          let hasLocal = false;

          (Object.keys(patch) as (keyof TextLayer)[]).forEach((key) => {
            if (CAPTION_PER_CUE_ONLY_KEYS.has(key)) {
              (localPatch as Record<string, unknown>)[key] = patch[key];
              hasLocal = true;
            } else {
              (sharedPatch as Record<string, unknown>)[key] = patch[key];
              hasShared = true;
            }
          });

          if (hasShared) {
            return prev.map((l) => {
              if (l.kind !== 'caption') return l;
              if (l.id === id && hasLocal) return { ...l, ...sharedPatch, ...localPatch };
              return { ...l, ...sharedPatch };
            });
          }
        }

        return prev.map((l) => (l.id === id ? { ...l, ...patch } : l));
      });
    },
    [pushHistory, applyCaptionStyleToAll]
  );

  const handleAddTextLayer = useCallback(
    (customText?: string) => {
      pushHistory();
      const fontMeta =
        allFonts.find((f) => f.family === settings.defaultFont) ?? BUILTIN_URDU_FONTS[0];
      const layer = createTextLayer({
        text: customText || 'خوبصورت اردو تحریر',
        fontFamily: fontMeta.family,
        lineHeight: fontMeta.defaultLineHeight,
        startTime: mode === 'video' ? Number(currentTime.toFixed(2)) : 0,
        endTime: mode === 'video' ? Number(Math.min(duration, currentTime + 4).toFixed(2)) : duration,
        y: 0.48 + (Math.random() - 0.5) * 0.08,
      });
      ensureFontLoaded(layer.fontFamily, layer.fontWeight).then(() => setFontVersion((v) => v + 1));
      setLayers((prev) => [...prev, layer]);
      setSelectedLayerId(layer.id);
      if (isMobile) setMobileTab('text');
    },
    [pushHistory, allFonts, settings.defaultFont, mode, currentTime, duration, isMobile]
  );

  const handleAddCaptionAtPlayhead = useCallback(() => {
    pushHistory();
    const start = Number(Math.min(duration - 0.8, currentTime).toFixed(2));
    const end = Number(Math.min(duration, start + 2.8).toFixed(2));
    const existingCap = layers.find((l) => l.kind === 'caption');
    const styleCopy: Partial<TextLayer> = existingCap ? extractCaptionStylePatch(existingCap) : {};
    const cap = createCaptionLayer('یہاں اپنا اردو کیپشن لکھیں', start, end, styleCopy);
    setLayers((prev) => [...prev, cap]);
    setSelectedLayerId(cap.id);
    if (mode !== 'video') {
      setMode('video');
      if (background.type === 'gradient' || background.type === 'solid') {
        setBackground((b) => ({ ...b, type: 'demo-video' }));
      }
    }
    setLeftTab('captions');
    if (isMobile) setMobileTab('captions');
    notify(`Caption added at ${start.toFixed(1)}s`);
  }, [pushHistory, duration, currentTime, layers, mode, background.type, isMobile, notify]);

  const handleDeleteLayer = useCallback(
    (id: string, restorePos?: { x: number; y: number }) => {
      const snapshotLayers = restorePos
        ? layers.map((l) => (l.id === id ? { ...l, x: restorePos.x, y: restorePos.y } : l))
        : layers;
      pushHistory(snapshotLayers);
      setLayers((prev) => prev.filter((l) => l.id !== id));
      if (selectedLayerId === id) setSelectedLayerId(null);
    },
    [layers, pushHistory, selectedLayerId]
  );

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      const target = layers.find((l) => l.id === id);
      if (!target) return;
      pushHistory();
      const copy: TextLayer = {
        ...target,
        id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${target.name} Copy`,
        x: Math.min(0.92, target.x + 0.03),
        y: Math.min(0.92, target.y + 0.04),
      };
      setLayers((prev) => [...prev, copy]);
      setSelectedLayerId(copy.id);
    },
    [layers, pushHistory]
  );

  const handleMoveLayerOrder = useCallback(
    (id: string, dir: 'up' | 'down') => {
      const idx = layers.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= layers.length) return;
      pushHistory();
      const next = [...layers];
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      setLayers(next);
    },
    [layers, pushHistory]
  );

  const handleBringLayerToFront = useCallback(
    (id: string) => {
      const idx = layers.findIndex((l) => l.id === id);
      if (idx === -1 || idx === layers.length - 1) return;
      pushHistory();
      const target = layers[idx];
      setLayers([...layers.slice(0, idx), ...layers.slice(idx + 1), target]);
      notify('Moved to front');
    },
    [layers, pushHistory, notify]
  );

  // ---------------- Fonts & Presets ----------------
  const handleSelectFont = useCallback(
    async (font: UrduFont) => {
      setLoadingFontId(font.id);
      setLoadingStatusText(`Loading ${font.name}...`);
      if (!selectedLayer) {
        const created = createTextLayer({
          fontFamily: font.family,
          lineHeight: font.defaultLineHeight,
        });
        setLayers((prev) => [...prev, created]);
        setSelectedLayerId(created.id);
      } else {
        handleUpdateLayer(
          selectedLayer.id,
          { fontFamily: font.family, lineHeight: font.defaultLineHeight },
          true
        );
      }
      await ensureFontLoaded(font.family, selectedLayer?.fontWeight || 400);
      setLoadingFontId(null);
      setLoadingStatusText(null);
      setFontVersion((v) => v + 1);
    },
    [selectedLayer, handleUpdateLayer]
  );

  const handleToggleFavoriteFont = useCallback((fontId: string) => {
    setFavoriteFonts((prev) => {
      const next = prev.includes(fontId) ? prev.filter((id) => id !== fontId) : [...prev, fontId];
      try {
        localStorage.setItem(FAV_FONTS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleUploadCustomFont = useCallback(
    async (file: File) => {
      setLoadingStatusText(`Installing ${file.name}...`);
      try {
        const added = await saveAndRegisterCustomFont(file);
        setCustomFonts((prev) => [added, ...prev]);
        setFontVersion((v) => v + 1);
        if (selectedLayer) {
          handleUpdateLayer(
            selectedLayer.id,
            { fontFamily: added.family, lineHeight: added.defaultLineHeight },
            true
          );
        }
        notify(`Installed "${added.name}"`);
      } catch {
        notify('Invalid font file — use .ttf, .otf, or .woff2');
      } finally {
        setLoadingStatusText(null);
      }
    },
    [selectedLayer, handleUpdateLayer, notify]
  );

  const handleDeleteCustomFont = useCallback(
    async (id: string) => {
      await deleteSavedCustomFont(id);
      setCustomFonts((prev) => prev.filter((f) => f.id !== id));
      notify('Custom font removed');
    },
    [notify]
  );

  const handleApplyPreset = useCallback(
    async (preset: StylePreset) => {
      const targetId = selectedLayerId;
      if (!targetId) {
        const created = createTextLayer(preset.patch);
        setLayers((prev) => [...prev, created]);
        setSelectedLayerId(created.id);
      } else {
        handleUpdateLayer(targetId, preset.patch, true);
      }
      if (preset.patch.fontFamily) {
        setLoadingStatusText(`Applying ${preset.name}...`);
        await ensureFontLoaded(preset.patch.fontFamily, preset.patch.fontWeight || 400);
        setFontVersion((v) => v + 1);
        setLoadingStatusText(null);
      }
      const isBulkCap =
        selectedLayer?.kind === 'caption' &&
        applyCaptionStyleToAll &&
        layers.filter((l) => l.kind === 'caption').length > 1;
      notify(isBulkCap ? `Applied ${preset.name} to all captions` : `Applied ${preset.name}`);
    },
    [selectedLayerId, selectedLayer, applyCaptionStyleToAll, layers, handleUpdateLayer, notify]
  );

  // ---------------- Mode & Media Uploads ----------------
  const handleSwitchMode = (nextMode: StudioMode) => {
    if (nextMode === mode) return;
    setIsPlaying(false);
    setCurrentTime(0);
    setMode(nextMode);

    if (nextMode === 'video') {
      if (background.type === 'gradient' || background.type === 'solid') {
        setBackground((b) => ({ ...b, type: 'demo-video' }));
      }
      const hasCaps = layers.some((l) => l.kind === 'caption');
      if (!hasCaps) {
        setLayers((prev) => [...prev, ...SAMPLE_VIDEO_CAPTIONS]);
        setSelectedLayerId(SAMPLE_VIDEO_CAPTIONS[0].id);
      }
      setLeftTab('captions');
      if (isMobile) setMobileTab('captions');
    } else {
      if (background.type === 'demo-video') {
        setBackground((b) => ({ ...b, type: 'gradient' }));
      }
      setLeftTab('fonts');
    }
  };

  const handleUploadImage = useCallback(
    (file: File) => {
      setLoadingStatusText('Loading photo...');
      const url = URL.createObjectURL(file);
      pushHistory();
      setBackground((b) => ({
        ...b,
        type: 'image',
        imageUrl: url,
        imageFit: 'cover',
        pattern: 'none',
        filterPreset: 'none',
        filterIntensity: 1,
        saturation: 1,
        overlayOpacity: 0,
        vignette: 0,
        blur: 0,
        brightness: 1,
        contrast: 1,
      }));
      setAspect('original');
      setMode('image');
      setIsPlaying(false);
      notify(`Loaded ${file.name}`);
    },
    [pushHistory, notify]
  );

  const handleUploadVideo = useCallback(
    (file: File) => {
      setLoadingStatusText('Preparing video...');
      const url = URL.createObjectURL(file);
      pushHistory();
      setIsPlaying(false);
      setCurrentTime(0);
      setMode('video');
      setAspect('original');
      // Strip default canvas overlay/vignette/pattern so pure video exports cleanly with zero canvas border!
      setBackground((b) => ({
        ...b,
        type: 'video',
        videoUrl: url,
        videoName: file.name,
        imageFit: 'cover',
        pattern: 'none',
        filterPreset: 'none',
        filterIntensity: 1,
        saturation: 1,
        overlayOpacity: 0,
        vignette: 0,
        blur: 0,
        brightness: 1,
        contrast: 1,
      }));
      // Remove untouched starter photo poetry placeholder so the user's video starts clean
      setLayers((prev) =>
        prev.filter((l) => l.id !== 'welcome-main' && l.id !== 'welcome-sub')
      );

      const vid = videoElRef.current;
      if (vid) {
        vid.src = url;
        vid.load();
      }
      setLeftTab('captions');
      if (isMobile) setMobileTab('captions');
      notify(`Loaded ${file.name}`);
    },
    [pushHistory, isMobile, notify]
  );

  const handleDropMediaFile = useCallback(
    (file: File) => {
      if (file.type.startsWith('video/')) handleUploadVideo(file);
      else if (file.type.startsWith('image/')) handleUploadImage(file);
      else if (/\.(ttf|otf|woff2?)$/i.test(file.name)) handleUploadCustomFont(file);
      else notify('Select a Photo, Video, or Font file');
    },
    [handleUploadVideo, handleUploadImage, handleUploadCustomFont, notify]
  );

  // ---------------- Auto-Captions & 12 Caption Styles Studio Actions ----------------
  const handleApplyCaptionStylePreset = useCallback(
    async (preset: CaptionStylePreset) => {
      pushHistory();
      setActiveCaptionStyleId(preset.id);

      const hasCaptions = layers.some((l) => l.kind === 'caption');
      if (!hasCaptions) {
        const seeded = SAMPLE_VIDEO_CAPTIONS.map((c) => ({ ...c, ...preset.patch }));
        setLayers((prev) => [...prev, ...seeded]);
        setSelectedLayerId(seeded[0].id);
        setCurrentTime(seeded[0].startTime + 0.15);
      } else {
        setLayers((prev) =>
          prev.map((l) => (l.kind === 'caption' ? { ...l, ...preset.patch } : l))
        );
      }

      if (mode !== 'video') {
        setMode('video');
        if (background.type === 'gradient' || background.type === 'solid') {
          setBackground((b) => ({ ...b, type: 'demo-video' }));
        }
      }

      if (preset.patch.fontFamily) {
        setLoadingStatusText(`Applying ${preset.name}...`);
        await ensureFontLoaded(preset.patch.fontFamily, preset.patch.fontWeight || 400);
        setFontVersion((v) => v + 1);
        setLoadingStatusText(null);
      }
      notify(`Applied "${preset.name}" to all captions`);
    },
    [pushHistory, layers, mode, background.type, notify]
  );

  const handleUpdateAllCaptions = useCallback(
    (patch: Partial<TextLayer>, recordHistory = false) => {
      if (recordHistory) pushHistory();
      setLayers((prev) =>
        prev.map((l) => (l.kind === 'caption' ? { ...l, ...patch } : l))
      );
    },
    [pushHistory]
  );

  const handleSelectFontForAllCaptions = useCallback(
    async (font: UrduFont) => {
      setLoadingFontId(font.id);
      setLoadingStatusText(`Loading ${font.name}...`);
      pushHistory();
      setLayers((prev) =>
        prev.map((l) =>
          l.kind === 'caption'
            ? { ...l, fontFamily: font.family, lineHeight: font.defaultLineHeight }
            : l
        )
      );
      await ensureFontLoaded(font.family, 400);
      setLoadingFontId(null);
      setLoadingStatusText(null);
      setFontVersion((v) => v + 1);
      notify(`Font "${font.name}" applied to all captions`);
    },
    [pushHistory, notify]
  );

  const handleSyncSelectedCaptionStyleToAll = useCallback(async () => {
    if (!selectedLayer || selectedLayer.kind !== 'caption') return;
    const totalCaps = layers.filter((l) => l.kind === 'caption').length;
    if (totalCaps <= 1) return;
    pushHistory();
    const stylePatch = extractCaptionStylePatch(selectedLayer);
    setLayers((prev) =>
      prev.map((l) => (l.kind === 'caption' ? { ...l, ...stylePatch } : l))
    );
    if (selectedLayer.fontFamily) {
      await ensureFontLoaded(selectedLayer.fontFamily, selectedLayer.fontWeight || 400);
      setFontVersion((v) => v + 1);
    }
    notify(`Style synced to all ${totalCaps} captions`);
  }, [selectedLayer, layers, pushHistory, notify]);

  const handleClearAllCaptions = useCallback(() => {
    pushHistory();
    setLayers((prev) => prev.filter((l) => l.kind !== 'caption'));
    notify('Cleared all captions');
  }, [pushHistory, notify]);

  const handleAddGeneratedCues = useCallback(
    (cues: ParsedSrtCue[], replaceExisting: boolean) => {
      if (cues.length === 0) return;
      pushHistory();

      // Preserve user's customized caption styling if captions exist; otherwise apply active preset
      const activePreset =
        CAPTION_STYLE_PRESETS.find((p) => p.id === activeCaptionStyleId) ??
        CAPTION_STYLE_PRESETS[0];
      const existingCap = layers.find((l) => l.kind === 'caption');
      const styleBase: Partial<TextLayer> = existingCap
        ? extractCaptionStylePatch(existingCap)
        : activePreset.patch;

      const created = cues.map((c, idx) =>
        createCaptionLayer(c.text, c.startTime, c.endTime, {
          ...styleBase,
          name: `Auto Urdu ${idx + 1}`,
        })
      );

      setLayers((prev) => {
        const base = replaceExisting ? prev.filter((l) => l.kind !== 'caption') : prev;
        return [...base, ...created];
      });

      const maxCueEnd = Math.max(duration, ...created.map((c) => c.endTime));
      if (maxCueEnd > duration) setDuration(Number(maxCueEnd.toFixed(1)));

      setSelectedLayerId(created[0].id);
      if (replaceExisting) {
        setCurrentTime(created[0].startTime + 0.08);
      }
      if (mode !== 'video') {
        setMode('video');
        if (background.type === 'gradient' || background.type === 'solid') {
          setBackground((b) => ({ ...b, type: 'demo-video' }));
        }
      }
      const targetFontFamily = styleBase.fontFamily || activePreset.patch.fontFamily;
      if (targetFontFamily) {
        ensureFontLoaded(targetFontFamily, styleBase.fontWeight || activePreset.patch.fontWeight || 400).then(
          () => setFontVersion((v) => v + 1)
        );
      }
    },
    [pushHistory, activeCaptionStyleId, layers, duration, mode, background.type]
  );

  const handleImportSrt = useCallback(
    async (file: File) => {
      const text = await file.text();
      const cues = parseSRT(text);
      if (cues.length === 0) {
        notify('No valid SRT cues found');
        return;
      }
      pushHistory();
      const maxEnd = Math.max(duration, ...cues.map((c) => c.endTime));
      setDuration(maxEnd);
      const nonCaps = layers.filter((l) => l.kind !== 'caption');
      const created = cues.map((c, idx) =>
        createCaptionLayer(c.text, c.startTime, c.endTime, { name: `SRT #${idx + 1}` })
      );
      setLayers([...nonCaps, ...created]);
      setSelectedLayerId(created[0].id);
      setMode('video');
      notify(`Imported ${created.length} SRT captions`);
    },
    [duration, pushHistory, layers, notify]
  );

  const handleExportSrt = useCallback(async () => {
    const caps = layers.filter((l) => l.kind === 'caption');
    if (caps.length === 0) {
      notify('No captions to export');
      return;
    }
    const content = exportSRT(caps);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const filename = `${projectName.replace(/\s+/g, '-')}-urdu-captions.srt`;
    const { saveExportBlob } = await import('./utils/exporter');
    const saved = await saveExportBlob(blob, filename);
    notify(`Saved .SRT to ${saved.savedLocationLabel}`);
  }, [layers, projectName, notify]);

  const handleSeek = useCallback((sec: number) => {
    const clamped = Math.max(0, sec);
    setCurrentTime(clamped);
    const vid = videoElRef.current;
    if (vid && Number.isFinite(vid.duration)) {
      vid.currentTime = Math.min(vid.duration, clamped);
    }
  }, []);

  const handleReplayAnim = useCallback(() => {
    setCurrentTime(0);
    const vid = videoElRef.current;
    if (vid && background.type === 'video') {
      vid.currentTime = 0;
    }
    setIsPlaying(true);
  }, [background.type]);

  // ---------------- Animated Exports ----------------
  const handleExportImage = async () => {
    setCompletedExport(null);
    setExportKind('image');
    setIsExporting(true);
    setExportProgress(10);
    setExportStage('Preparing Urdu fonts');
    try {
      const { exportImageFile } = await import('./utils/exporter');
      const result = await exportImageFile({
        aspect,
        mode,
        time: currentTime,
        background,
        layers,
        bgImage,
        bgVideo: videoElRef.current,
        settings,
        projectName,
        onProgress: (pct, stage) => {
          setExportProgress(pct);
          setExportStage(stage);
        },
      });
      setCompletedExport(result);
      setIsExporting(false);
    } catch (err) {
      setIsExporting(false);
      notify(err instanceof Error ? err.message : 'Image export failed');
    }
  };

  const handleExportVideo = async () => {
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setCompletedExport(null);
    setExportKind('video');
    setIsPlaying(false);
    setIsExporting(true);
    setExportProgress(3);
    setExportStage('Initializing video encoder');

    try {
      const { exportVideoFile } = await import('./utils/exporter');
      const result = await exportVideoFile({
        aspect,
        mode,
        duration: mode === 'video' ? duration : settings.imageAnimDuration,
        background,
        layers,
        bgImage,
        sourceVideoUrl: background.videoUrl,
        settings,
        projectName,
        onProgress: (pct, stage) => {
          setExportProgress(pct);
          setExportStage(stage);
        },
        signal: controller.signal,
      });
      setCompletedExport(result);
      setIsExporting(false);
    } catch (err) {
      setIsExporting(false);
      if ((err as DOMException)?.name !== 'AbortError') {
        notify(err instanceof Error ? err.message : 'Video export failed');
      } else {
        notify('Render cancelled');
      }
    }
  };

  // ---------------- Desktop Keyboard Shortcuts ----------------
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (inInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedLayerId) {
        e.preventDefault();
        handleDuplicateLayer(selectedLayerId);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedLayerId) {
        e.preventDefault();
        handleDeleteLayer(selectedLayerId);
      } else if (selectedLayer && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 0.025 : 0.006;
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
        handleUpdateLayer(selectedLayer.id, { x: selectedLayer.x + dx, y: selectedLayer.y + dy }, false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleDuplicateLayer, handleDeleteLayer, selectedLayerId, selectedLayer, handleUpdateLayer]);

  const handleResetProject = () => {
    localStorage.removeItem(PROJECT_STORAGE_KEY);
    setMode('image');
    setAspect('1:1');
    setDuration(10);
    setBackground(DEFAULT_BACKGROUND);
    setLayers(INITIAL_IMAGE_LAYERS);
    setSelectedLayerId('welcome-main');
    setCurrentTime(0);
    setIsPlaying(false);
    setShowSettings(false);
    notify('Workspace reset');
  };

  const captionCount = layers.filter((l) => l.kind === 'caption').length;

  return (
    <div
      className="flex h-[100dvh] w-screen flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      {/* Source Video Element kept inside viewport bounds (NOT display:none) so Android WebView ALWAYS decodes full duration & first frame immediately */}
      <video
        ref={videoElRef}
        playsInline
        preload="auto"
        crossOrigin="anonymous"
        style={{
          position: 'fixed',
          left: 0,
          top: 0,
          width: 8,
          height: 8,
          opacity: 0.001,
          pointerEvents: 'none',
          zIndex: -50,
        }}
        onLoadedMetadata={(e) => {
          const vid = e.currentTarget;
          if (Number.isFinite(vid.duration) && vid.duration > 0) {
            setDuration(Number(vid.duration.toFixed(2)));
          }
          if (vid.videoWidth && vid.videoHeight) {
            setBackground((b) => ({
              ...b,
              mediaWidth: vid.videoWidth,
              mediaHeight: vid.videoHeight,
            }));
            setAspect('original');
          }
          if (vid.currentTime === 0) {
            try {
              vid.currentTime = 0.04;
            } catch {
              // ignore
            }
          }
          setVideoReadyTick((x) => x + 1);
          setLoadingStatusText(null);
        }}
        onLoadedData={() => {
          setVideoReadyTick((x) => x + 1);
          setLoadingStatusText(null);
        }}
        onSeeked={() => setVideoReadyTick((x) => x + 1)}
      />

      <input
        ref={quickMediaInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleDropMediaFile(f);
          e.target.value = '';
        }}
      />

      {/* ===================== CLEAN MINIMAL TOP APP BAR (ZERO OVERLAP EVEN ON 360px ANDROID!) ===================== */}
      <header
        className="flex min-h-[52px] shrink-0 items-center justify-between gap-1 px-2 sm:px-3 lg:h-13 lg:px-4"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderBottom: '1px solid var(--border-subtle)',
          paddingTop: 'env(safe-area-inset-top, 0px)',
        }}
      >
        {/* Left: Bespoke Background-Removed Qalam Logo + Mode Toggle */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 lg:gap-3">
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <img
              src="/logo.png"
              alt="Qalam Studio"
              className="h-7 w-7 shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(229,184,92,0.35)] sm:h-8 sm:w-8"
            />
            <span className="hidden text-sm font-semibold tracking-tight sm:inline">
              {t(settings.language, 'appTitle')}
            </span>
          </div>

          {/* Segmented Photo / Video Toggle */}
          <div
            className="flex shrink-0 rounded-full p-0.5"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <button
              type="button"
              onClick={() => handleSwitchMode('image')}
              className="flex h-7 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[11px] font-semibold transition sm:px-2.5"
              style={{
                backgroundColor: mode === 'image' ? 'var(--accent)' : 'transparent',
                color: mode === 'image' ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              <ImageIcon className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
              <span>Photo</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('video')}
              className="flex h-7 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[11px] font-semibold transition sm:px-2.5"
              style={{
                backgroundColor: mode === 'video' ? 'var(--accent)' : 'transparent',
                color: mode === 'video' ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              <Film className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
              <span>Video</span>
            </button>
          </div>
        </div>

        {/* Right: Undo/Redo + Desktop Quick Actions + Settings + Export */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-30 sm:h-8 sm:w-8"
            style={{ color: 'var(--text-secondary)' }}
            title="Undo"
          >
            <Undo2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-30 sm:h-8 sm:w-8"
            style={{ color: 'var(--text-secondary)' }}
            title="Redo"
          >
            <Redo2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          {/* Desktop-only quick toolbar actions */}
          <div className="mx-1 hidden h-4 w-px lg:block" style={{ backgroundColor: 'var(--border-strong)' }} />
          <button
            type="button"
            onClick={() => quickMediaInputRef.current?.click()}
            className="hidden h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition lg:flex"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
          >
            <Upload className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>{t(settings.language, 'uploadMedia')}</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddTextLayer()}
            className="hidden h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition lg:flex"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>{t(settings.language, 'addText')}</span>
          </button>
          {mode === 'video' && (
            <button
              type="button"
              onClick={handleAddCaptionAtPlayhead}
              className="hidden h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition xl:flex"
              style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
            >
              <Subtitles className="h-3.5 w-3.5 text-emerald-400" />
              <span>{t(settings.language, 'addCaption')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setSettingsTab('general');
              setShowSettings(true);
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95 sm:h-8 sm:w-8"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
            title="Settings"
          >
            <Settings className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setCompletedExport(null);
              setShowExport(true);
            }}
            className="flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold transition active:scale-95 sm:h-8 sm:gap-1.5 sm:px-3.5 sm:text-xs"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>{t(settings.language, 'export')}</span>
          </button>
        </div>
      </header>

      {/* ===================== ADAPTIVE WORKSPACE (DESKTOP 3-COL / ANDROID MOBILE STACK) ===================== */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Desktop Left Sidebar — NOT mounted or downloaded on mobile phones! */}
        {!isMobile && (
          <div className="flex h-full">
            <Suspense fallback={null}>
              <LeftSidebar
                activeTab={leftTab}
                onChangeTab={setLeftTab}
                mode={mode}
                aspect={aspect}
                duration={duration}
                currentTime={currentTime}
                background={background}
                layers={layers}
                selectedLayer={selectedLayer}
                fonts={allFonts}
                favoriteFonts={favoriteFonts}
                loadingFontId={loadingFontId}
                settings={settings}
                activeCaptionStyleId={activeCaptionStyleId}
                applyCaptionStyleToAll={applyCaptionStyleToAll}
                onToggleApplyCaptionStyleToAll={setApplyCaptionStyleToAll}
                onSyncSelectedCaptionStyleToAll={handleSyncSelectedCaptionStyleToAll}
                onSelectFontForAllCaptions={handleSelectFontForAllCaptions}
                onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
                onSelectFont={handleSelectFont}
                onToggleFavoriteFont={handleToggleFavoriteFont}
                onUploadCustomFont={handleUploadCustomFont}
                onApplyPreset={handleApplyPreset}
                onChangeAspect={(next) => {
                  pushHistory();
                  setAspect(next);
                }}
                onUpdateBackground={(patch) => setBackground((b) => ({ ...b, ...patch }))}
                onUploadImage={handleUploadImage}
                onUploadVideo={handleUploadVideo}
                onAddTextLayer={handleAddTextLayer}
                onReplaceSelectedText={(txt) => {
                  if (selectedLayer) handleUpdateLayer(selectedLayer.id, { text: txt }, true);
                  else handleAddTextLayer(txt);
                }}
                onAddCaptionAtPlayhead={handleAddCaptionAtPlayhead}
                onAddGeneratedCues={handleAddGeneratedCues}
                onApplyCaptionStylePreset={handleApplyCaptionStylePreset}
                onUpdateAllCaptions={handleUpdateAllCaptions}
                onClearAllCaptions={handleClearAllCaptions}
                onSelectLayer={setSelectedLayerId}
                onSeek={handleSeek}
                onSetPlaying={setIsPlaying}
                onUpdateLayer={handleUpdateLayer}
                onDeleteLayer={handleDeleteLayer}
                onDuplicateLayer={handleDuplicateLayer}
                onMoveLayerOrder={handleMoveLayerOrder}
                onImportSrt={handleImportSrt}
                onExportSrt={handleExportSrt}
                onUpdateDuration={setDuration}
                onOpenApiGuide={() => setShowApiGuide(true)}
                onOpenAiSettings={() => {
                  setSettingsTab('ai');
                  setShowSettings(true);
                }}
                onNotify={notify}
              />
            </Suspense>
          </div>
        )}

        {/* Center Stage + Desktop Video Timeline */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <CanvasStage
            mode={mode}
            aspect={aspect}
            currentTime={currentTime}
            isPlaying={isPlaying}
            background={background}
            layers={layers}
            bgImage={bgImage}
            bgVideo={videoElRef.current}
            selectedLayerId={selectedLayerId}
            settings={settings}
            fontVersion={fontVersion + videoReadyTick}
            loadingStatusText={loadingStatusText}
            isMobile={isMobile}
            onSelectLayer={setSelectedLayerId}
            onUpdateLayer={handleUpdateLayer}
            onDuplicateLayer={handleDuplicateLayer}
            onDeleteLayer={(id, restorePos) => {
              handleDeleteLayer(id, restorePos);
              notify('Text deleted — tap Undo to restore');
            }}
            onBringLayerToFront={handleBringLayerToFront}
            onOpenStyleForLayer={(id) => {
              setSelectedLayerId(id);
              if (isMobile) setMobileTab('style');
              else setLeftTab('styles');
            }}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onReplayAnim={handleReplayAnim}
            onDropMediaFile={handleDropMediaFile}
            onRequestFocusText={() => {
              if (isMobile) {
                setMobileTab('text');
                requestAnimationFrame(() => mobileTextareaRef.current?.focus());
              } else {
                desktopTextareaRef.current?.focus();
              }
            }}
          />

          {/* Full Multi-Track Timeline on Desktop in Video Mode */}
          {!isMobile && mode === 'video' && (
            <Suspense fallback={null}>
              <VideoTimeline
                currentTime={currentTime}
                duration={duration}
                isPlaying={isPlaying}
                muted={background.muted}
                layers={layers}
                selectedLayerId={selectedLayerId}
                onSeek={handleSeek}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onToggleMute={() => setBackground((b) => ({ ...b, muted: !b.muted }))}
                onSelectLayer={setSelectedLayerId}
                onUpdateLayerTiming={(id, startTime, endTime) =>
                  handleUpdateLayer(id, { startTime, endTime }, false)
                }
                onAddCaptionAtPlayhead={handleAddCaptionAtPlayhead}
                onAddTextAtPlayhead={() => handleAddTextLayer()}
              />
            </Suspense>
          )}
        </main>

        {/* Desktop Right Inspector — NOT mounted on mobile! */}
        {!isMobile && (
          <div className="flex h-full">
            <Suspense fallback={null}>
              <RightInspector
                mode={mode}
                duration={duration}
                currentTime={currentTime}
                layer={selectedLayer}
                captionCount={captionCount}
                applyCaptionStyleToAll={applyCaptionStyleToAll}
                onToggleApplyCaptionStyleToAll={setApplyCaptionStyleToAll}
                onSyncSelectedCaptionStyleToAll={handleSyncSelectedCaptionStyleToAll}
                fonts={allFonts}
                settings={settings}
                textareaRef={desktopTextareaRef}
                onUpdateLayer={handleUpdateLayer}
                onSelectFont={handleSelectFont}
                onReplayAnim={handleReplayAnim}
                onAddTextLayer={() => handleAddTextLayer()}
                onOpenFontsTab={() => setLeftTab('fonts')}
              />
            </Suspense>
          </div>
        )}

        {/* Native Android Mobile Bottom Sheet + Dock (< 1024px) — ONLY mounted on mobile! */}
        {isMobile && (
          <MobileBottomDock
            activeTab={mobileTab}
            onChangeTab={setMobileTab}
            mode={mode}
            aspect={aspect}
            duration={duration}
            currentTime={currentTime}
            isPlaying={isPlaying}
            background={background}
            layers={layers}
            selectedLayer={selectedLayer}
            fonts={allFonts}
            favoriteFonts={favoriteFonts}
            loadingFontId={loadingFontId}
            settings={settings}
            activeCaptionStyleId={activeCaptionStyleId}
            applyCaptionStyleToAll={applyCaptionStyleToAll}
            onToggleApplyCaptionStyleToAll={setApplyCaptionStyleToAll}
            onSyncSelectedCaptionStyleToAll={handleSyncSelectedCaptionStyleToAll}
            onSelectFontForAllCaptions={handleSelectFontForAllCaptions}
            textareaRef={mobileTextareaRef}
            onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
            onSelectFont={handleSelectFont}
            onToggleFavoriteFont={handleToggleFavoriteFont}
            onUploadCustomFont={handleUploadCustomFont}
            onApplyPreset={handleApplyPreset}
            onChangeAspect={(next) => {
              pushHistory();
              setAspect(next);
            }}
            onUpdateBackground={(patch) => setBackground((b) => ({ ...b, ...patch }))}
            onUploadImage={handleUploadImage}
            onUploadVideo={handleUploadVideo}
            onAddTextLayer={handleAddTextLayer}
            onAddCaptionAtPlayhead={handleAddCaptionAtPlayhead}
            onAddGeneratedCues={handleAddGeneratedCues}
            onApplyCaptionStylePreset={handleApplyCaptionStylePreset}
            onUpdateAllCaptions={handleUpdateAllCaptions}
            onClearAllCaptions={handleClearAllCaptions}
            onSelectLayer={setSelectedLayerId}
            onSeek={handleSeek}
            onSetPlaying={setIsPlaying}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onReplayAnim={handleReplayAnim}
            onUpdateLayer={handleUpdateLayer}
            onDeleteLayer={handleDeleteLayer}
            onDuplicateLayer={handleDuplicateLayer}
            onMoveLayerOrder={handleMoveLayerOrder}
            onImportSrt={handleImportSrt}
            onExportSrt={handleExportSrt}
            onUpdateDuration={setDuration}
            onOpenApiGuide={() => setShowApiGuide(true)}
            onOpenAiSettings={() => {
              setSettingsTab('ai');
              setShowSettings(true);
            }}
            onNotify={notify}
          />
        )}
      </div>

      {/* ===================== LAZY MODALS & MINIMAL TOAST ===================== */}
      {showApiGuide && (
        <Suspense fallback={null}>
          <ApiKeyGuideModal
            defaultProvider={settings.aiProvider || 'gemini'}
            onOpenAiSettings={(prov) => {
              setSettings((s) => ({ ...s, aiProvider: prov }));
              setShowApiGuide(false);
              setSettingsTab('ai');
              setShowSettings(true);
            }}
            onClose={() => setShowApiGuide(false)}
          />
        </Suspense>
      )}

      {showSettings && (
        <Suspense fallback={null}>
          <SettingsModal
            settings={settings}
            fonts={allFonts}
            customFonts={customFonts}
            initialTab={settingsTab}
            onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
            onUploadCustomFont={handleUploadCustomFont}
            onDeleteCustomFont={handleDeleteCustomFont}
            onResetSavedProject={handleResetProject}
            onClose={() => setShowSettings(false)}
          />
        </Suspense>
      )}

      {showExport && (
        <Suspense fallback={null}>
          <ExportModal
            mode={mode}
            aspect={aspect}
            background={background}
            duration={duration}
            captionCount={captionCount}
            settings={settings}
            isExporting={isExporting}
            exportProgress={exportProgress}
            exportStage={exportStage}
            exportKind={exportKind}
            completedResult={completedExport}
            onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
            onExportImage={handleExportImage}
            onExportVideo={handleExportVideo}
            onExportSrt={handleExportSrt}
            onCancelExport={() => exportAbortRef.current?.abort()}
            onResetResult={() => setCompletedExport(null)}
            onClose={() => {
              setCompletedExport(null);
              setShowExport(false);
            }}
          />
        </Suspense>
      )}

      {toast && (
        <div
          className="pointer-events-none fixed top-14 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-1.5 text-xs font-medium shadow-xl backdrop-blur-md"
          style={{
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
