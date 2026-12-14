import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileAudio,
  List,
  Mic,
  MicOff,
  Palette,
  Plus,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { CAPTION_STYLE_PRESETS } from '../data/presets';
import type {
  AppSettings,
  BackgroundConfig,
  CaptionStylePreset,
  EntranceAnimation,
  KaraokeStyle,
  TextLayer,
  UrduFont,
} from '../types/studio';
import {
  extractVideoAudio,
  isLiveSpeechSupported,
  smartGenerateUrduCaptions,
  startLiveUrduAutoCaption,
  transcribeUrduWithGemini,
  transcribeUrduWithGroq,
  type CaptionChunkMode,
  type LiveAutoCaptionSession,
} from '../utils/autoCaptionEngine';
import { formatClock, type ParsedSrtCue } from '../utils/urduTools';

interface AutoCaptionsStudioProps {
  background: BackgroundConfig;
  duration: number;
  currentTime: number;
  captionLayers: TextLayer[];
  selectedLayerId: string | null;
  fonts: UrduFont[];
  settings: AppSettings;
  activeCaptionStyleId: string;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSelectLayer: (id: string) => void;
  onSeek: (time: number) => void;
  onSetPlaying: (playing: boolean) => void;
  onAddCaptionAtPlayhead: () => void;
  onAddGeneratedCues: (cues: ParsedSrtCue[], replaceExisting: boolean) => void;
  onApplyCaptionStylePreset: (preset: CaptionStylePreset) => void;
  onUpdateAllCaptions: (patch: Partial<TextLayer>, recordHistory?: boolean) => void;
  onSelectFontForAllCaptions: (font: UrduFont) => void;
  onUpdateLayer: (id: string, patch: Partial<TextLayer>, recordHistory?: boolean) => void;
  onDeleteLayer: (id: string) => void;
  onClearAllCaptions: () => void;
  onImportSrt: (file: File) => void;
  onExportSrt: () => void;
  onUploadVideo: (file: File) => void;
  onOpenApiGuide: () => void;
  onOpenAiSettings: () => void;
  onOpenMoreEffects?: () => void;
  onNotify: (msg: string) => void;
}

type StudioSubTab = 'auto' | 'styles' | 'cues';
type StyleSubMode = 'custom' | 'presets';

const BG_BOX_SWATCHES = [
  '#000000',
  '#18181b',
  '#0f172a',
  '#1e1b4b',
  '#7f1d1d',
  '#064e3b',
  '#78350f',
  '#eab308',
  '#ffffff',
];

const TEXT_COLOR_SWATCHES = [
  '#ffffff',
  '#f3cf7a',
  '#fde047',
  '#34d399',
  '#38bdf8',
  '#fb7185',
  '#c084fc',
  '#fb923c',
  '#111114',
];

const HIGHLIGHT_SWATCHES = [
  '#fde047',
  '#f3cf7a',
  '#22c55e',
  '#38bdf8',
  '#f43f5e',
  '#a855f7',
];

const STROKE_SWATCHES = ['#000000', '#111827', '#ffffff', '#78350f', '#e11d48'];

const QUICK_ENTRANCE_OPTIONS: { id: EntranceAnimation; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'word-pop', label: 'Word Pop' },
  { id: 'rtl-wipe', label: 'Urdu Write' },
  { id: 'fade', label: 'Fade In' },
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'zoom-in', label: 'Elastic Zoom' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'drop-in', label: 'Drop In' },
];

export const AutoCaptionsStudio: React.FC<AutoCaptionsStudioProps> = React.memo(({
  background,
  duration,
  currentTime,
  captionLayers,
  selectedLayerId,
  fonts,
  settings,
  activeCaptionStyleId,
  onUpdateSettings,
  onSelectLayer,
  onSeek,
  onSetPlaying,
  onAddCaptionAtPlayhead,
  onAddGeneratedCues,
  onApplyCaptionStylePreset,
  onUpdateAllCaptions,
  onSelectFontForAllCaptions,
  onUpdateLayer,
  onDeleteLayer,
  onClearAllCaptions,
  onImportSrt,
  onExportSrt,
  onUploadVideo,
  onOpenApiGuide,
  onOpenAiSettings,
  onOpenMoreEffects,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<StudioSubTab>('auto');
  const [styleMode, setStyleMode] = useState<StyleSubMode>('custom');
  const [chunkMode, setChunkMode] = useState<CaptionChunkMode>('short');

  // Live Voice Auto-Caption state
  const [isLiveListening, setIsLiveListening] = useState(false);
  const [liveInterim, setLiveInterim] = useState('');
  const liveSessionRef = useRef<LiveAutoCaptionSession | null>(null);
  const timeRef = useRef(currentTime);
  timeRef.current = currentTime;

  // Processing loader state (for AI / Audio VAD extraction)
  const [isGenerating, setIsGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(0);
  const [genStatus, setGenStatus] = useState('');
  const [genError, setGenError] = useState<string | null>(null);

  // Offline smart script state
  const [scriptInput, setScriptInput] = useState(
    'salam dosto qalam studio mein khush aamdeed\nab apni har video par auto urdu captions lagayein\nbehtreen styles aur animations ke sath!'
  );
  const [autoRoman, setAutoRoman] = useState(true);
  const [syncToAudioBeats, setSyncToAudioBeats] = useState(true);

  const srtInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  // Cleanup live voice session on unmount
  useEffect(() => {
    return () => {
      liveSessionRef.current?.stop();
    };
  }, []);

  const hasUploadedVideo = background.type === 'video' && Boolean(background.videoUrl);
  const activeProvider = settings.aiProvider || 'gemini';
  const activeKey =
    activeProvider === 'gemini' ? settings.geminiApiKey?.trim() || '' : settings.groqApiKey?.trim() || '';
  const hasAnyAiKey = Boolean(settings.geminiApiKey?.trim() || settings.groqApiKey?.trim());
  const effectiveProvider = activeKey
    ? activeProvider
    : settings.geminiApiKey?.trim()
    ? 'gemini'
    : 'groq';
  const effectiveKey =
    effectiveProvider === 'gemini'
      ? settings.geminiApiKey?.trim() || ''
      : settings.groqApiKey?.trim() || '';
  const effectiveModelLabel =
    effectiveProvider === 'gemini'
      ? settings.geminiModelLabel || settings.geminiModel || 'Auto-Detect Gemini'
      : settings.groqModelLabel || settings.groqModel || 'whisper-large-v3';

  const refCaption = captionLayers.find((c) => c.id === selectedLayerId) ?? captionLayers[0];
  const currentCaptionY = refCaption?.y ?? 0.86;
  const currentCaptionSize = refCaption?.fontSize ?? 52;
  const currentCaptionFont = refCaption?.fontFamily ?? 'Mehr Nastaliq Web';
  const currentTextColor =
    refCaption?.fillMode === 'gradient'
      ? refCaption.gradientStart
      : refCaption?.color ?? '#ffffff';
  const currentTextOpacity = refCaption?.opacity ?? 1;
  const currentBgEnabled = refCaption?.bgEnabled ?? true;
  const currentBgColor = refCaption?.bgColor ?? '#000000';
  const currentBgOpacity = refCaption?.bgOpacity ?? 0.72;
  const currentBgRadius = refCaption?.bgRadius ?? 18;
  const currentBgPaddingX = refCaption?.bgPaddingX ?? 26;
  const currentStrokeEnabled = refCaption?.strokeEnabled ?? true;
  const currentStrokeColor = refCaption?.strokeColor ?? '#000000';
  const currentStrokeWidth = refCaption?.strokeWidth ?? 3;
  const currentShadowEnabled = refCaption?.shadowEnabled ?? true;
  const currentShadowColor = refCaption?.shadowColor ?? '#000000';
  const currentShadowBlur = refCaption?.shadowBlur ?? 12;
  const currentKaraokeMode: KaraokeStyle | 'off' =
    refCaption?.loop === 'karaoke' ? refCaption.karaokeStyle || 'glow' : 'off';
  const currentKaraokeColor = refCaption?.karaokeActiveColor ?? '#fde047';
  const currentEntrance: EntranceAnimation = refCaption?.entrance ?? 'word-pop';

  const quickFonts = fonts.filter((f) =>
    ['jameel-noori', 'mehr-nastaliq', 'alqalam-taj', 'lalezar'].includes(f.id)
  );

  const handleToggleLiveVoice = () => {
    if (isLiveListening) {
      liveSessionRef.current?.stop();
      liveSessionRef.current = null;
      setIsLiveListening(false);
      setLiveInterim('');
      onSetPlaying(false);
      onNotify('Live Urdu Auto-Captioning stopped');
      return;
    }

    setGenError(null);
    const maxWords = chunkMode === 'short' ? 3 : chunkMode === 'medium' ? 6 : 16;
    onSetPlaying(true);

    const session = startLiveUrduAutoCaption({
      getVideoTime: () => timeRef.current,
      maxWordsPerCue: maxWords,
      onInterim: (txt) => setLiveInterim(txt),
      onCommitCue: (cue) => {
        onAddGeneratedCues([cue], false);
      },
      onError: (msg) => {
        setGenError(msg);
        setIsLiveListening(false);
        onSetPlaying(false);
      },
      onEnd: () => {
        setIsLiveListening(false);
        setLiveInterim('');
      },
    });

    if (session) {
      liveSessionRef.current = session;
      setIsLiveListening(true);
      onNotify('Listening in Urdu (ur-PK) — speak or play audio');
    } else {
      onSetPlaying(false);
    }
  };

  const handleAiVideoTranscribe = async () => {
    setGenError(null);
    // Professional flow: if no API key configured yet, open friendly Free Setup Guide!
    if (!hasAnyAiKey || !effectiveKey) {
      onOpenApiGuide();
      return;
    }
    if (!hasUploadedVideo || !background.videoUrl) {
      videoInputRef.current?.click();
      return;
    }

    setIsGenerating(true);
    setGenProgress(6);
    setGenStatus('Preparing video audio...');
    try {
      const result =
        effectiveProvider === 'groq'
          ? await transcribeUrduWithGroq({
              videoUrl: background.videoUrl,
              apiKey: effectiveKey,
              model: settings.groqModel,
              chunkMode,
              onProgress: (p, m) => {
                setGenProgress(p);
                setGenStatus(m);
              },
            })
          : await transcribeUrduWithGemini({
              videoUrl: background.videoUrl,
              apiKey: effectiveKey,
              model: settings.geminiModel,
              fallbackModels: (settings.geminiDetectedModels || []).map((m) => m.id),
              chunkMode,
              onProgress: (p, m) => {
                setGenProgress(p);
                setGenStatus(m);
              },
              onDetectedModelChange: (modelId, label, all) => {
                onUpdateSettings({
                  geminiModel: modelId,
                  geminiModelLabel: label,
                  geminiDetectedModels: all,
                });
              },
            });

      onAddGeneratedCues(result.cues, true);
      setGenProgress(100);
      setGenStatus(`Done (${result.usedModel}) · ${result.cues.length} captions`);
      onNotify(`Generated ${result.cues.length} Urdu captions via ${result.usedModel}`);
      setTimeout(() => {
        setIsGenerating(false);
        setSubTab('styles');
      }, 650);
    } catch (err) {
      setIsGenerating(false);
      setGenError(err instanceof Error ? err.message : 'Auto-caption failed');
    }
  };

  const handleSmartOfflineGenerate = async () => {
    setGenError(null);
    if (!scriptInput.trim()) {
      setGenError('Type or paste Urdu / Roman Urdu text first.');
      return;
    }

    setIsGenerating(true);
    setGenProgress(15);
    setGenStatus('Analyzing timing...');

    try {
      let speechSegments = undefined;
      let resolvedDur = duration;

      if (syncToAudioBeats && hasUploadedVideo && background.videoUrl) {
        try {
          const extracted = await extractVideoAudio(background.videoUrl, (p, m) => {
            setGenProgress(Math.min(82, p));
            setGenStatus(m);
          });
          speechSegments = extracted.speechSegments;
          resolvedDur = extracted.duration || duration;
        } catch {
          // Video may have no audio track — cleanly fall back to proportional timing
        }
      }

      setGenProgress(92);
      setGenStatus('Building synced Urdu captions...');
      const cues = smartGenerateUrduCaptions({
        script: scriptInput,
        totalDuration: resolvedDur,
        chunkMode,
        autoRomanToUrdu: autoRoman,
        speechSegments,
      });

      if (cues.length === 0) {
        setIsGenerating(false);
        setGenError('No caption text could be created.');
        return;
      }

      onAddGeneratedCues(cues, true);
      setGenProgress(100);
      setGenStatus(`Created ${cues.length} Urdu captions!`);
      onNotify(
        speechSegments && speechSegments.length > 0
          ? `Audio-synced ${cues.length} Urdu captions!`
          : `Generated ${cues.length} timed Urdu captions!`
      );
      setTimeout(() => {
        setIsGenerating(false);
        setSubTab('styles');
      }, 450);
    } catch (err) {
      setIsGenerating(false);
      setGenError(err instanceof Error ? err.message : 'Failed to generate captions');
    }
  };

  return (
    <div className="flex h-full flex-col space-y-2.5">
      <input
        ref={srtInputRef}
        type="file"
        accept=".srt,.txt"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportSrt(f);
          e.target.value = '';
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadVideo(f);
          e.target.value = '';
        }}
      />

      {/* Clean 3-Way Sub-Tab Switcher */}
      <div
        className="grid grid-cols-3 gap-1 rounded-xl p-1"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        {(
          [
            ['auto', 'Auto Urdu', <Sparkles key="a" className="h-3.5 w-3.5" />],
            ['styles', 'Style All', <Palette key="s" className="h-3.5 w-3.5" />],
            ['cues', `Cues (${captionLayers.length})`, <List key="c" className="h-3.5 w-3.5" />],
          ] as const
        ).map(([id, label, icon]) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className="flex h-8 items-center justify-center gap-1 rounded-lg text-[11px] font-semibold transition"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'transparent',
                color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              {icon}
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Animated Progress Bar while Extracting / Transcribing */}
      {isGenerating && (
        <div
          className="space-y-2 rounded-2xl p-3"
          style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--accent)' }}
        >
          <div className="flex items-center justify-between text-xs font-semibold">
            <span style={{ color: 'var(--accent-strong)' }}>{genStatus}</span>
            <span className="font-mono tabular-nums">{genProgress}%</span>
          </div>
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="relative h-full overflow-hidden rounded-full transition-all duration-150"
              style={{ width: `${genProgress}%`, backgroundColor: 'var(--accent)' }}
            >
              <div className="animate-qalam-shimmer absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
            </div>
          </div>
        </div>
      )}

      {genError && (
        <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-[11px] font-medium text-rose-400">
          {genError}
        </div>
      )}

      {/* ==================== SUB-TAB 1: AUTO URDU CAPTIONS ==================== */}
      {subTab === 'auto' && (
        <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
          {/* Word-Chunk Pace Selector */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Caption Pace (Words per Card)
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['short', 'Reels (3w)'],
                  ['medium', 'Balanced (6w)'],
                  ['line', 'Full Line'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setChunkMode(id)}
                  className="h-8 rounded-xl text-[11px] font-semibold transition"
                  style={{
                    backgroundColor: chunkMode === id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    color: chunkMode === id ? 'var(--accent-strong)' : 'var(--text-secondary)',
                    boxShadow: chunkMode === id ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* ENGINE 1: Live Urdu Voice Auto-Caption (Free & Instant) */}
          <div
            className="space-y-2.5 rounded-2xl p-3"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold">Live Urdu Voice Auto-Caption</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Speaks & timestamps Urdu live while video plays (Free · ur-PK)
                </div>
              </div>
              {isLiveListening && (
                <div className="flex h-3.5 items-end gap-[2px]">
                  {[0, 100, 200, 300].map((d) => (
                    <span
                      key={d}
                      className="animate-qalam-wave h-full w-[3px] rounded-full bg-rose-400"
                      style={{ animationDelay: `${d}ms` }}
                    />
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!isLiveSpeechSupported()}
              onClick={handleToggleLiveVoice}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-bold transition active:scale-[0.98] disabled:opacity-45"
              style={{
                backgroundColor: isLiveListening ? '#ef4444' : 'var(--accent)',
                color: isLiveListening ? '#ffffff' : 'var(--accent-ink)',
              }}
            >
              {isLiveListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span>
                {isLiveListening
                  ? 'Stop Auto-Listening'
                  : 'Start Live Urdu Auto-Caption (آواز سے لکھیں)'}
              </span>
            </button>

            {isLiveListening && (
              <div
                dir="rtl"
                className="rounded-xl px-3 py-2 text-right text-sm"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  fontFamily: '"Mehr Nastaliq Web", serif',
                  color: 'var(--accent-strong)',
                }}
              >
                {liveInterim || 'سن رہا ہے... اردو میں بولیں یا ویڈیو چلائیں'}
              </div>
            )}
          </div>

          {/* ENGINE 2: Clean 1-Button Direct AI Video Audio → Urdu Captions (Key lives in Settings!) */}
          <div
            className="space-y-2.5 rounded-2xl p-3"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileAudio className="h-4 w-4 shrink-0 text-emerald-400" />
                <div className="min-w-0">
                  <div className="text-xs font-bold">Auto-Generate Urdu From Video</div>
                  <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {hasAnyAiKey ? (
                      <span className="text-emerald-400">
                        Active · {effectiveModelLabel}
                      </span>
                    ) : (
                      '1-tap free Gemini / Whisper AI audio transcription'
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={hasAnyAiKey ? onOpenAiSettings : onOpenApiGuide}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition active:scale-95"
                style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                title="AI & API Key Settings"
              >
                <Settings className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={isGenerating}
              onClick={handleAiVideoTranscribe}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white transition active:scale-[0.98] disabled:opacity-50"
              style={{ backgroundColor: '#16a34a' }}
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {!hasAnyAiKey
                  ? 'Auto-Generate Urdu From Video'
                  : hasUploadedVideo
                  ? 'Auto-Generate Urdu From Video'
                  : 'Pick Video & Auto-Generate Urdu'}
              </span>
            </button>
          </div>

          {/* ENGINE 3: Offline Smart Urdu / Roman-Urdu Script Auto-Sync */}
          <div
            className="space-y-2.5 rounded-2xl p-3"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold">Smart Script Auto-Captions (Offline)</div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Paste Urdu or Roman Urdu — auto-splits & syncs to speech beats
                </div>
              </div>
            </div>

            <textarea
              dir="auto"
              rows={3}
              value={scriptInput}
              onChange={(e) => setScriptInput(e.target.value)}
              placeholder="Urdu ya Roman Urdu likhein (e.g. salam dosto video dekhein)..."
              className="w-full resize-none rounded-xl p-2.5 text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-panel)',
                color: 'var(--text-primary)',
                fontFamily: '"Mehr Nastaliq Web", "Inter", serif',
                lineHeight: 1.8,
              }}
            />

            <div className="flex flex-wrap gap-2 text-[11px]">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={autoRoman}
                  onChange={(e) => setAutoRoman(e.target.checked)}
                  className="accent-amber-500"
                />
                <span>Roman → اردو</span>
              </label>
              {hasUploadedVideo && (
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={syncToAudioBeats}
                    onChange={(e) => setSyncToAudioBeats(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Sync to Audio Speech</span>
                </label>
              )}
            </div>

            <button
              type="button"
              disabled={isGenerating}
              onClick={handleSmartOfflineGenerate}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition active:scale-[0.98] disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Wand2 className="h-4 w-4" />
              <span>Generate Auto Urdu Captions</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 2: EDIT ALL CAPTIONS + 12 PRESET STYLES ==================== */}
      {subTab === 'styles' && (
        <div className="flex-1 space-y-2.5 overflow-y-auto pr-0.5">
          {/* 2-Way Toggle: Edit All Captions (Box, Color, Font...) vs 12 One-Tap Presets */}
          <div
            className="grid grid-cols-2 gap-1 rounded-xl p-1"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <button
              type="button"
              onClick={() => setStyleMode('custom')}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition"
              style={{
                backgroundColor: styleMode === 'custom' ? 'var(--bg-panel)' : 'transparent',
                color: styleMode === 'custom' ? 'var(--accent-strong)' : 'var(--text-secondary)',
                boxShadow: styleMode === 'custom' ? 'inset 0 0 0 1px var(--accent)' : 'none',
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Edit All ({captionLayers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setStyleMode('presets')}
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition"
              style={{
                backgroundColor: styleMode === 'presets' ? 'var(--bg-panel)' : 'transparent',
                color: styleMode === 'presets' ? 'var(--accent-strong)' : 'var(--text-secondary)',
                boxShadow: styleMode === 'presets' ? 'inset 0 0 0 1px var(--accent)' : 'none',
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>12 Presets</span>
            </button>
          </div>

          {styleMode === 'custom' && (
            <>
              {captionLayers.length === 0 ? (
                <div
                  className="space-y-2.5 rounded-2xl p-4 text-center"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Generate ya add captions pehle — phir yahan se saare captions ka background, color, font, aur motion ek sath edit karein.
                  </p>
                  <button
                    type="button"
                    onClick={onAddCaptionAtPlayhead}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Caption</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* Live All-Captions Status Banner */}
                  <div
                    className="flex items-center justify-between rounded-xl px-3 py-2 text-[11px]"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-strong)',
                    }}
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      <span>
                        Editing all {captionLayers.length} caption{captionLayers.length > 1 ? 's' : ''} together
                      </span>
                    </div>
                    {onOpenMoreEffects && (
                      <button
                        type="button"
                        onClick={onOpenMoreEffects}
                        className="shrink-0 font-bold underline underline-offset-2"
                      >
                        More FX →
                      </button>
                    )}
                  </div>

                  {/* 1. Background Box Color & Shape (All Captions) */}
                  <div
                    className="space-y-2.5 rounded-2xl p-3"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <BulkSwitch
                      label="Background Color / Box"
                      checked={currentBgEnabled}
                      onChange={(v) => onUpdateAllCaptions({ bgEnabled: v }, true)}
                    />
                    {currentBgEnabled && (
                      <>
                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                          <label
                            className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white/30"
                            style={{ backgroundColor: currentBgColor }}
                            title="Pick custom background color for all captions"
                          >
                            <input
                              type="color"
                              value={currentBgColor}
                              onChange={(e) =>
                                onUpdateAllCaptions({ bgEnabled: true, bgColor: e.target.value }, true)
                              }
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            />
                            <Palette className="pointer-events-none h-3.5 w-3.5 text-white drop-shadow" />
                          </label>
                          {BG_BOX_SWATCHES.map((sw) => {
                            const selected = currentBgColor.toLowerCase() === sw.toLowerCase();
                            return (
                              <button
                                key={sw}
                                type="button"
                                onClick={() =>
                                  onUpdateAllCaptions({ bgEnabled: true, bgColor: sw }, true)
                                }
                                className="h-7 w-7 shrink-0 rounded-full transition active:scale-90"
                                style={{
                                  backgroundColor: sw,
                                  boxShadow: selected
                                    ? '0 0 0 2px var(--bg-panel), 0 0 0 3.5px var(--accent)'
                                    : 'inset 0 0 0 1px rgba(255,255,255,0.22)',
                                }}
                                aria-label={`Background color ${sw}`}
                              />
                            );
                          })}
                        </div>

                        <BulkSlider
                          label="Box Opacity"
                          value={Math.round(currentBgOpacity * 100)}
                          min={10}
                          max={100}
                          suffix="%"
                          onChange={(v) => onUpdateAllCaptions({ bgOpacity: v / 100 })}
                        />
                        <div className="grid grid-cols-2 gap-2.5">
                          <BulkSlider
                            label="Roundness"
                            value={currentBgRadius}
                            min={0}
                            max={48}
                            suffix="px"
                            onChange={(v) => onUpdateAllCaptions({ bgRadius: v })}
                          />
                          <BulkSlider
                            label="Padding"
                            value={currentBgPaddingX}
                            min={8}
                            max={52}
                            suffix="px"
                            onChange={(v) =>
                              onUpdateAllCaptions({
                                bgPaddingX: v,
                                bgPaddingY: Math.round(v * 0.52),
                              })
                            }
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* 2. Text Color & Opacity (All Captions) */}
                  <div
                    className="space-y-2.5 rounded-2xl p-3"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div className="text-xs font-semibold">Text Color (All Captions)</div>
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                      <label
                        className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white/30"
                        style={{ backgroundColor: currentTextColor }}
                        title="Pick custom text color for all captions"
                      >
                        <input
                          type="color"
                          value={currentTextColor}
                          onChange={(e) =>
                            onUpdateAllCaptions(
                              { fillMode: 'solid', color: e.target.value },
                              true
                            )
                          }
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                        <Palette className="pointer-events-none h-3.5 w-3.5 text-zinc-900 drop-shadow" />
                      </label>
                      {TEXT_COLOR_SWATCHES.map((sw) => {
                        const selected = currentTextColor.toLowerCase() === sw.toLowerCase();
                        return (
                          <button
                            key={sw}
                            type="button"
                            onClick={() =>
                              onUpdateAllCaptions({ fillMode: 'solid', color: sw }, true)
                            }
                            className="h-7 w-7 shrink-0 rounded-full transition active:scale-90"
                            style={{
                              backgroundColor: sw,
                              boxShadow: selected
                                ? '0 0 0 2px var(--bg-panel), 0 0 0 3.5px var(--accent)'
                                : 'inset 0 0 0 1px rgba(255,255,255,0.22)',
                            }}
                            aria-label={`Text color ${sw}`}
                          />
                        );
                      })}
                    </div>
                    <BulkSlider
                      label="Text Opacity"
                      value={Math.round(currentTextOpacity * 100)}
                      min={15}
                      max={100}
                      suffix="%"
                      onChange={(v) => onUpdateAllCaptions({ opacity: v / 100 })}
                    />
                  </div>

                  {/* 3. Urdu Font for All Captions */}
                  <div
                    className="space-y-2 rounded-2xl p-3"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Urdu Font (All Captions)</span>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {fonts.length} fonts
                      </span>
                    </div>
                    {quickFonts.length > 0 && (
                      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                        {quickFonts.map((f) => {
                          const active = currentCaptionFont === f.family;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => onSelectFontForAllCaptions(f)}
                              className="h-7 shrink-0 rounded-lg px-2.5 text-[11px] font-semibold transition"
                              style={{
                                backgroundColor: active ? 'var(--accent)' : 'var(--bg-panel)',
                                color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                              }}
                            >
                              {f.name.replace(' Nastaleeq', '').replace(' Nastaliq', '').replace(' Web', '')}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <select
                      value={currentCaptionFont}
                      onChange={(e) => {
                        const found = fonts.find((f) => f.family === e.target.value);
                        if (found) onSelectFontForAllCaptions(found);
                      }}
                      className="h-9 w-full rounded-xl px-2.5 text-xs font-medium outline-none"
                      style={{
                        backgroundColor: 'var(--bg-panel)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {fonts.map((f) => (
                        <option key={f.id} value={f.family}>
                          {f.name} — {f.urduName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 4. Word Highlight / Karaoke Color & Mode */}
                  <div
                    className="space-y-2.5 rounded-2xl p-3"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">Word Highlight</span>
                      <div className="flex gap-1">
                        {(
                          [
                            ['box', 'Box'],
                            ['glow', 'Glow'],
                            ['underline', 'Line'],
                            ['off', 'Off'],
                          ] as const
                        ).map(([modeId, label]) => {
                          const active = currentKaraokeMode === modeId;
                          return (
                            <button
                              key={modeId}
                              type="button"
                              onClick={() =>
                                onUpdateAllCaptions(
                                  modeId === 'off'
                                    ? { loop: 'none' }
                                    : { loop: 'karaoke', karaokeStyle: modeId },
                                  true
                                )
                              }
                              className="h-7 rounded-lg px-2 text-[11px] font-semibold transition"
                              style={{
                                backgroundColor: active ? 'var(--accent)' : 'var(--bg-panel)',
                                color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                              }}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {currentKaraokeMode !== 'off' && (
                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                        <span className="shrink-0 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          Color
                        </span>
                        <input
                          type="color"
                          value={currentKaraokeColor}
                          onChange={(e) =>
                            onUpdateAllCaptions({ karaokeActiveColor: e.target.value }, true)
                          }
                          className="h-7 w-7 shrink-0 cursor-pointer rounded-full border-0 bg-transparent"
                        />
                        {HIGHLIGHT_SWATCHES.map((sw) => {
                          const selected = currentKaraokeColor.toLowerCase() === sw.toLowerCase();
                          return (
                            <button
                              key={sw}
                              type="button"
                              onClick={() =>
                                onUpdateAllCaptions({ karaokeActiveColor: sw }, true)
                              }
                              className="h-6 w-6 shrink-0 rounded-full transition active:scale-90"
                              style={{
                                backgroundColor: sw,
                                boxShadow: selected
                                  ? '0 0 0 2px var(--bg-panel), 0 0 0 3.5px var(--accent)'
                                  : 'inset 0 0 0 1px rgba(255,255,255,0.22)',
                              }}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 5. Outline / Stroke & Drop Shadow (All Captions) */}
                  <div
                    className="space-y-2.5 rounded-2xl p-3"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <BulkSwitch
                      label="Text Outline / Stroke"
                      checked={currentStrokeEnabled}
                      onChange={(v) => onUpdateAllCaptions({ strokeEnabled: v }, true)}
                    />
                    {currentStrokeEnabled && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={currentStrokeColor}
                            onChange={(e) =>
                              onUpdateAllCaptions({ strokeColor: e.target.value }, true)
                            }
                            className="h-7 w-7 shrink-0 cursor-pointer rounded-full border-0 bg-transparent"
                          />
                          {STROKE_SWATCHES.map((sw) => (
                            <button
                              key={sw}
                              type="button"
                              onClick={() => onUpdateAllCaptions({ strokeColor: sw }, true)}
                              className="h-6 w-6 shrink-0 rounded-full border border-white/20"
                              style={{ backgroundColor: sw }}
                            />
                          ))}
                        </div>
                        <BulkSlider
                          label="Outline Thickness"
                          value={currentStrokeWidth}
                          min={1}
                          max={14}
                          suffix="px"
                          onChange={(v) => onUpdateAllCaptions({ strokeWidth: v })}
                        />
                      </div>
                    )}

                    <div className="h-px w-full" style={{ backgroundColor: 'var(--border-subtle)' }} />

                    <BulkSwitch
                      label="Drop Shadow"
                      checked={currentShadowEnabled}
                      onChange={(v) => onUpdateAllCaptions({ shadowEnabled: v }, true)}
                    />
                    {currentShadowEnabled && (
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={currentShadowColor}
                          onChange={(e) =>
                            onUpdateAllCaptions({ shadowColor: e.target.value }, true)
                          }
                          className="h-7 w-8 shrink-0 bg-transparent"
                        />
                        <div className="flex-1">
                          <BulkSlider
                            label="Shadow Blur"
                            value={currentShadowBlur}
                            min={0}
                            max={40}
                            suffix="px"
                            onChange={(v) => onUpdateAllCaptions({ shadowBlur: v })}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 6. Size, Position & Entrance Animation (All Captions) */}
                  <div
                    className="space-y-2.5 rounded-2xl p-3"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <BulkSlider
                      label="All Captions Size"
                      value={currentCaptionSize}
                      min={24}
                      max={96}
                      suffix="px"
                      onChange={(v) => onUpdateAllCaptions({ fontSize: v })}
                    />

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Position
                      </span>
                      <div className="flex gap-1">
                        {(
                          [
                            ['Top', 0.16],
                            ['Middle', 0.5],
                            ['Bottom', 0.86],
                          ] as const
                        ).map(([label, yPos]) => {
                          const active = Math.abs(currentCaptionY - yPos) < 0.09;
                          return (
                            <button
                              key={label}
                              type="button"
                              onClick={() => onUpdateAllCaptions({ y: yPos }, true)}
                              className="h-7 rounded-lg px-2.5 text-[11px] font-semibold transition"
                              style={{
                                backgroundColor: active ? 'var(--accent)' : 'var(--bg-panel)',
                                color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                              }}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <BulkSlider
                      label="Vertical Height (Y)"
                      value={Math.round(currentCaptionY * 100)}
                      min={10}
                      max={92}
                      suffix="%"
                      onChange={(v) => onUpdateAllCaptions({ y: v / 100 })}
                    />

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Entrance Motion
                      </span>
                      <select
                        value={currentEntrance}
                        onChange={(e) =>
                          onUpdateAllCaptions(
                            { entrance: e.target.value as EntranceAnimation },
                            true
                          )
                        }
                        className="h-8 rounded-lg px-2 text-[11px] font-semibold outline-none"
                        style={{
                          backgroundColor: 'var(--bg-panel)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {QUICK_ENTRANCE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {styleMode === 'presets' && (
            <>
              {/* Quick Position + Size Strip above Presets */}
              <div
                className="space-y-2 rounded-2xl p-3"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Position
                  </span>
                  <div className="flex gap-1">
                    {(
                      [
                        ['Top', 0.16],
                        ['Middle', 0.5],
                        ['Bottom', 0.86],
                      ] as const
                    ).map(([label, yPos]) => {
                      const active = Math.abs(currentCaptionY - yPos) < 0.09;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => onUpdateAllCaptions({ y: yPos }, true)}
                          className="h-7 rounded-lg px-2.5 text-[11px] font-semibold transition"
                          style={{
                            backgroundColor: active ? 'var(--accent)' : 'var(--bg-panel)',
                            color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <BulkSlider
                  label="All Captions Size"
                  value={currentCaptionSize}
                  min={24}
                  max={96}
                  suffix="px"
                  onChange={(v) => onUpdateAllCaptions({ fontSize: v })}
                />
              </div>

              {/* 12 Visual Caption Style Cards (1-Tap Applies to All Captions) */}
              <div className="grid grid-cols-2 gap-2">
                {CAPTION_STYLE_PRESETS.map((preset) => {
                  const active = activeCaptionStyleId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyCaptionStylePreset(preset)}
                      className="group relative overflow-hidden rounded-2xl text-left transition active:scale-[0.97]"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        boxShadow: active
                          ? 'inset 0 0 0 2px var(--accent)'
                          : 'inset 0 0 0 1px var(--border-subtle)',
                      }}
                    >
                      <div
                        className="relative flex h-16 w-full items-center justify-center px-2"
                        style={{ background: preset.previewBg }}
                      >
                        <span
                          dir="rtl"
                          className="rounded-md px-2 py-0.5 text-base"
                          style={{
                            fontFamily: `"${preset.patch.fontFamily || 'Mehr Nastaliq Web'}", serif`,
                            fontWeight: preset.patch.fontWeight || 400,
                            color:
                              preset.patch.fillMode === 'gradient'
                                ? preset.patch.gradientStart
                                : preset.patch.color || '#ffffff',
                            backgroundColor: preset.patch.bgEnabled
                              ? preset.patch.bgColor
                              : 'transparent',
                            textShadow: preset.patch.glowEnabled
                              ? `0 0 10px ${preset.patch.glowColor}`
                              : '0 2px 6px rgba(0,0,0,0.85)',
                          }}
                        >
                          {preset.urduName}
                        </span>

                        <span className="absolute top-1.5 left-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold text-white/90 backdrop-blur-sm">
                          {preset.tag}
                        </span>

                        {active && (
                          <span
                            className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full"
                            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <div className="px-2.5 py-1.5">
                        <div className="truncate text-[11px] font-semibold">{preset.name}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB 3: TIMED CAPTION CUES LIST ==================== */}
      {subTab === 'cues' && (
        <div className="flex flex-1 flex-col space-y-2 overflow-hidden">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={onAddCaptionAtPlayhead}
              className="flex h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add ({formatClock(currentTime)})</span>
            </button>
            <button
              type="button"
              onClick={() => srtInputRef.current?.click()}
              className="flex h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              <Upload className="h-3 w-3" />
              <span>Import SRT</span>
            </button>
            <button
              type="button"
              onClick={onExportSrt}
              className="flex h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              <Download className="h-3 w-3" />
              <span>Export SRT</span>
            </button>
            {captionLayers.length > 0 && (
              <button
                type="button"
                onClick={onClearAllCaptions}
                className="flex h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11px] font-medium text-rose-400"
                style={{ backgroundColor: 'rgba(239,68,68,0.12)' }}
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
            {captionLayers.length === 0 && (
              <div
                className="rounded-2xl p-6 text-center text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)' }}
              >
                No captions yet. Open <b>Auto Urdu</b> to generate synced Urdu captions automatically!
              </div>
            )}

            {captionLayers.map((cap, idx) => {
              const active = selectedLayerId === cap.id;
              const live = currentTime >= cap.startTime && currentTime <= cap.endTime;
              return (
                <div
                  key={cap.id}
                  onClick={() => {
                    onSelectLayer(cap.id);
                    onSeek(cap.startTime + 0.05);
                  }}
                  className="cursor-pointer rounded-2xl p-2.5 transition"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    boxShadow: active
                      ? 'inset 0 0 0 1.5px var(--accent)'
                      : live
                      ? 'inset 0 0 0 1.5px rgba(34,197,94,0.6)'
                      : 'none',
                  }}
                >
                  <div className="mb-1.5 flex items-center justify-between text-[10px]">
                    <span className="font-bold" style={{ color: 'var(--accent-strong)' }}>
                      #{idx + 1} {live ? '· LIVE' : ''}
                    </span>
                    <div className="flex items-center gap-1 font-mono">
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        max={cap.endTime - 0.2}
                        value={cap.startTime}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdateLayer(cap.id, { startTime: Math.max(0, Number(e.target.value)) }, true)
                        }
                        className="w-12 rounded-lg px-1 py-0.5 text-center"
                        style={{ backgroundColor: 'var(--bg-panel)' }}
                      />
                      <span>→</span>
                      <input
                        type="number"
                        step={0.1}
                        min={cap.startTime + 0.2}
                        max={duration}
                        value={cap.endTime}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdateLayer(
                            cap.id,
                            { endTime: Math.min(duration, Math.max(cap.startTime + 0.2, Number(e.target.value))) },
                            true
                          )
                        }
                        className="w-12 rounded-lg px-1 py-0.5 text-center"
                        style={{ backgroundColor: 'var(--bg-panel)' }}
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteLayer(cap.id);
                        }}
                        className="ml-0.5 p-1 text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <input
                    dir="rtl"
                    type="text"
                    value={cap.text}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdateLayer(cap.id, { text: e.target.value }, false)}
                    className="w-full rounded-xl px-2.5 py-1.5 text-right text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      fontFamily: `"${cap.fontFamily}", "Mehr Nastaliq Web", serif`,
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});

const BulkSwitch: React.FC<{
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between text-xs font-semibold"
  >
    <span>{label}</span>
    <span
      className="relative inline-flex h-5 w-9 items-center rounded-full transition"
      style={{ backgroundColor: checked ? 'var(--accent)' : 'var(--bg-panel)' }}
    >
      <span
        className={`h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-4.5' : 'translate-x-0.5'
        }`}
      />
    </span>
  </button>
);

const BulkSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step = 1, suffix = '', onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
      <span className="font-mono font-semibold tabular-nums">
        {value}
        {suffix}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="studio-range w-full"
    />
  </div>
);
