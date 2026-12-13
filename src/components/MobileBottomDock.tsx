import React, { useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Keyboard,
  Layers,
  Lock,
  Mic,
  MicOff,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Subtitles,
  Trash2,
  Type,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  ASPECT_DIMENSIONS,
  BACKGROUND_TEMPLATES,
  STYLE_PRESETS,
  URDU_QUOTES_LIBRARY,
} from '../data/presets';
import type {
  AppSettings,
  BackgroundConfig,
  CanvasAspect,
  EntranceAnimation,
  ExitAnimation,
  FontCategory,
  LoopAnimation,
  StudioMode,
  StylePreset,
  TextLayer,
  UrduFont,
} from '../types/studio';
import {
  PHONETIC_KEY_MAP,
  convertRomanToUrdu,
  formatClock,
} from '../utils/urduTools';
import { UrduKeyboard } from './UrduKeyboard';

export type MobileTab = 'text' | 'fonts' | 'style' | 'animate' | 'captions' | 'canvas';

interface MobileBottomDockProps {
  activeTab: MobileTab | null;
  onChangeTab: (tab: MobileTab | null) => void;
  mode: StudioMode;
  aspect: CanvasAspect;
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  background: BackgroundConfig;
  layers: TextLayer[];
  selectedLayer: TextLayer | null;
  fonts: UrduFont[];
  favoriteFonts: string[];
  loadingFontId: string | null;
  settings: AppSettings;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onSelectFont: (font: UrduFont) => void;
  onToggleFavoriteFont: (fontId: string) => void;
  onUploadCustomFont: (file: File) => void;
  onApplyPreset: (preset: StylePreset) => void;
  onChangeAspect: (aspect: CanvasAspect) => void;
  onUpdateBackground: (patch: Partial<BackgroundConfig>) => void;
  onUploadImage: (file: File) => void;
  onUploadVideo: (file: File) => void;
  onAddTextLayer: (text?: string) => void;
  onAddCaptionAtPlayhead: () => void;
  onSelectLayer: (id: string) => void;
  onSeek: (time: number) => void;
  onTogglePlay: () => void;
  onReplayAnim: () => void;
  onUpdateLayer: (id: string, patch: Partial<TextLayer>, recordHistory?: boolean) => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onMoveLayerOrder: (id: string, dir: 'up' | 'down') => void;
  onApplyStyleToAllCaptions: () => void;
  onAutoSplitScript: (script: string) => void;
  onImportSrt: (file: File) => void;
  onExportSrt: () => void;
  onUpdateDuration: (sec: number) => void;
}

const SWATCHES = [
  '#ffffff',
  '#f3cf7a',
  '#e5b85c',
  '#fde047',
  '#34d399',
  '#38bdf8',
  '#fb7185',
  '#c084fc',
  '#fb923c',
  '#111114',
];

const ENTRANCE_LIST: { id: EntranceAnimation; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'rtl-wipe', label: 'Urdu Write' },
  { id: 'word-pop', label: 'Word Pop' },
  { id: 'fade', label: 'Fade' },
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'slide-down', label: 'Slide Down' },
  { id: 'slide-right', label: 'Slide Right' },
  { id: 'slide-left', label: 'Slide Left' },
  { id: 'zoom-in', label: 'Elastic Zoom' },
  { id: 'zoom-out', label: 'Cinema Zoom' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'drop-in', label: 'Drop In' },
  { id: 'blur-in', label: 'Blur Focus' },
];

const LOOP_LIST: { id: LoopAnimation; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'karaoke', label: 'Karaoke Word' },
  { id: 'float', label: 'Float' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'glow-breathe', label: 'Glow Breathe' },
  { id: 'swing', label: 'Swing' },
  { id: 'glitch', label: 'Glitch' },
];

const EXIT_LIST: { id: ExitAnimation; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade Out' },
  { id: 'slide-down', label: 'Slide Down' },
  { id: 'slide-left', label: 'Slide Left' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'rtl-wipe', label: 'Urdu Wipe' },
];

const FONT_CATS: { id: FontCategory | 'favorites'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'nastaliq', label: 'Nastaliq' },
  { id: 'calligraphy', label: 'Calligraphy' },
  { id: 'naskh', label: 'Naskh' },
  { id: 'modern', label: 'Modern' },
  { id: 'favorites', label: 'Saved' },
  { id: 'custom', label: 'Custom' },
];

export const MobileBottomDock: React.FC<MobileBottomDockProps> = ({
  activeTab,
  onChangeTab,
  mode,
  aspect,
  duration,
  currentTime,
  isPlaying,
  background,
  layers,
  selectedLayer,
  fonts,
  favoriteFonts,
  loadingFontId,
  settings,
  textareaRef,
  onSelectFont,
  onToggleFavoriteFont,
  onUploadCustomFont,
  onApplyPreset,
  onChangeAspect,
  onUpdateBackground,
  onUploadImage,
  onUploadVideo,
  onAddTextLayer,
  onAddCaptionAtPlayhead,
  onSelectLayer,
  onSeek,
  onTogglePlay,
  onReplayAnim,
  onUpdateLayer,
  onDeleteLayer,
  onDuplicateLayer,
  onMoveLayerOrder,
  onApplyStyleToAllCaptions,
  onAutoSplitScript,
  onImportSrt,
  onExportSrt,
  onUpdateDuration,
}) => {
  const [fontSearch, setFontSearch] = useState('');
  const [fontCat, setFontCat] = useState<FontCategory | 'favorites'>('all');
  const [styleSub, setStyleSub] = useState<'presets' | 'color' | 'shadow' | 'effects' | 'box'>('presets');
  const [animSub, setAnimSub] = useState<'in' | 'loop' | 'out'>('in');
  const [canvasSub, setCanvasSub] = useState<'media' | 'bg' | 'layers'>('media');
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [showQuotes, setShowQuotes] = useState(false);
  const [phoneticMode, setPhoneticMode] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [showAutoScript, setShowAutoScript] = useState(false);
  const [scriptText, setScriptText] = useState(
    'السلام علیکم! قلم اسٹوڈیو میں خوش آمدید\nاب ہر اردو فونٹ میں شاندار ویڈیوز بنائیں\nکیپشنز اور اینیمیشنز صرف ایک ٹیپ میں!'
  );

  const fontFileRef = useRef<HTMLInputElement>(null);
  const imgFileRef = useRef<HTMLInputElement>(null);
  const vidFileRef = useRef<HTMLInputElement>(null);
  const srtFileRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);

  const filteredFonts = useMemo(() => {
    const q = fontSearch.trim().toLowerCase();
    return fonts.filter((f) => {
      if (fontCat === 'favorites' && !favoriteFonts.includes(f.id)) return false;
      if (fontCat !== 'all' && fontCat !== 'favorites' && f.category !== fontCat) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.urduName.includes(q);
    });
  }, [fonts, fontCat, fontSearch, favoriteFonts]);

  const captionLayers = useMemo(
    () => layers.filter((l) => l.kind === 'caption').sort((a, b) => a.startTime - b.startTime),
    [layers]
  );

  const update = (patch: Partial<TextLayer>, record = false) => {
    if (selectedLayer) onUpdateLayer(selectedLayer.id, patch, record);
  };

  const handleInsertText = (snippet: string) => {
    if (!selectedLayer) {
      onAddTextLayer(snippet);
      return;
    }
    const ta = textareaRef.current;
    if (!ta) {
      update({ text: selectedLayer.text + snippet }, true);
      return;
    }
    const start = ta.selectionStart ?? selectedLayer.text.length;
    const end = ta.selectionEnd ?? selectedLayer.text.length;
    const next = selectedLayer.text.slice(0, start) + snippet + selectedLayer.text.slice(end);
    update({ text: next }, true);
    requestAnimationFrame(() => {
      ta.focus();
      const pos = start + snippet.length;
      ta.setSelectionRange(pos, pos);
    });
  };

  const handleBackspace = () => {
    if (!selectedLayer) return;
    update({ text: selectedLayer.text.slice(0, -1) }, true);
  };

  const toggleVoice = () => {
    if (isListening && recRef.current) {
      recRef.current.stop();
      setIsListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as Record<string, new () => {
        lang: string;
        onresult: (ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }>).SpeechRecognition ||
      (window as unknown as Record<string, new () => {
        lang: string;
        onresult: (ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }>).webkitSpeechRecognition;

    if (!SpeechRec) return;
    const rec = new SpeechRec();
    rec.lang = 'ur-PK';
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      if (last?.[0]?.transcript) {
        handleInsertText((selectedLayer?.text ? ' ' : '') + last[0].transcript);
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const navItems: { id: MobileTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'text', label: 'Text', icon: <Type className="h-[18px] w-[18px]" /> },
    { id: 'fonts', label: 'Fonts', icon: <BookOpen className="h-[18px] w-[18px]" /> },
    { id: 'style', label: 'Style', icon: <Palette className="h-[18px] w-[18px]" /> },
    { id: 'animate', label: 'Motion', icon: <Sparkles className="h-[18px] w-[18px]" /> },
    {
      id: 'captions',
      label: 'Captions',
      icon: <Subtitles className="h-[18px] w-[18px]" />,
      badge: captionLayers.length > 0 ? captionLayers.length : undefined,
    },
    { id: 'canvas', label: 'Canvas', icon: <ImageIcon className="h-[18px] w-[18px]" /> },
  ];

  return (
    <div
      className="flex shrink-0 flex-col lg:hidden"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderTop: '1px solid var(--border-subtle)',
      }}
    >
      {/* Hidden native Android Gallery / File Pickers */}
      <input
        ref={fontFileRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadCustomFont(f);
          e.target.value = '';
        }}
      />
      <input
        ref={imgFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadImage(f);
          e.target.value = '';
        }}
      />
      <input
        ref={vidFileRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadVideo(f);
          e.target.value = '';
        }}
      />
      <input
        ref={srtFileRef}
        type="file"
        accept=".srt,.txt"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportSrt(f);
          e.target.value = '';
        }}
      />

      {/* Compact Android Video Scrubber Bar (always visible in Video Mode) */}
      {mode === 'video' && (
        <div
          className="flex items-center gap-2.5 px-3 py-2"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-95"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-0.5" />}
          </button>

          <span className="shrink-0 font-mono text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {formatClock(currentTime)}
          </span>

          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={0.05}
            value={currentTime}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="studio-range flex-1"
          />

          <button
            type="button"
            onClick={() => onUpdateBackground({ muted: !background.muted })}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
            style={{ color: background.muted ? '#ef4444' : 'var(--text-secondary)' }}
          >
            {background.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onAddCaptionAtPlayhead}
            className="flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition active:scale-95"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent-strong)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Cue</span>
          </button>
        </div>
      )}

      {/* Active Tool Bottom Sheet Panel */}
      {activeTab && (
        <div
          className="flex max-h-[44dvh] flex-col overflow-hidden"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          {/* Sheet Header Handle + Clear Gold Checkmark Done Button */}
          <div
            className="flex items-center justify-between px-4 py-2"
            style={{ borderBottom: '1px solid var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--accent)' }}
              />
              <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                {activeTab === 'fonts'
                  ? `Urdu Fonts (${fonts.length})`
                  : activeTab === 'captions'
                  ? `Video Captions (${captionLayers.length})`
                  : activeTab === 'canvas'
                  ? 'Media, Canvas & Layers'
                  : activeTab === 'animate'
                  ? 'Animations'
                  : activeTab === 'style'
                  ? 'Style & Effects'
                  : 'Edit Urdu Text'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onChangeTab(null)}
              className="flex h-8.5 items-center gap-1.5 rounded-full px-4 text-xs font-bold shadow-sm transition active:scale-95"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-ink)',
                boxShadow: '0 2px 10px rgba(229, 184, 92, 0.28)',
              }}
            >
              <Check className="h-3.5 w-3.5 stroke-[2.8]" />
              <span>Done</span>
            </button>
          </div>

          {/* Scrollable Sheet Content */}
          <div className="flex-1 overflow-y-auto px-3.5 pb-3.5">
            {/* ================ TAB 1: TEXT ================ */}
            {activeTab === 'text' && (
              <div className="space-y-3">
                {!selectedLayer ? (
                  <div className="py-6 text-center">
                    <p className="mb-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Tap any text on the canvas or add new Urdu text.
                    </p>
                    <button
                      type="button"
                      onClick={() => onAddTextLayer()}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add Urdu Text</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Quick Action Chip Rail */}
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                      <button
                        type="button"
                        onClick={() => onAddTextLayer()}
                        className="flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>New Text</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => update({ text: convertRomanToUrdu(selectedLayer.text) }, true)}
                        className="flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-medium"
                        style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent-strong)' }}
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        <span>Roman→اردو</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowKeyboard((k) => !k)}
                        className="flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-medium"
                        style={{
                          backgroundColor: showKeyboard ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          color: showKeyboard ? 'var(--accent-strong)' : 'var(--text-primary)',
                        }}
                      >
                        <Keyboard className="h-3.5 w-3.5" />
                        <span>Urdu Keys</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhoneticMode((p) => !p)}
                        className="flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-medium"
                        style={{
                          backgroundColor: phoneticMode ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          color: phoneticMode ? 'var(--accent-strong)' : 'var(--text-primary)',
                        }}
                      >
                        <span>Phonetic ا/A</span>
                      </button>
                      <button
                        type="button"
                        onClick={toggleVoice}
                        className="flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-medium"
                        style={{
                          backgroundColor: isListening ? 'rgba(239,68,68,0.18)' : 'var(--bg-surface)',
                          color: isListening ? '#f87171' : 'var(--text-primary)',
                        }}
                      >
                        {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                        <span>{isListening ? 'Stop' : 'Voice'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowQuotes((q) => !q)}
                        className="flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-medium"
                        style={{
                          backgroundColor: showQuotes ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          color: showQuotes ? 'var(--accent-strong)' : 'var(--text-primary)',
                        }}
                      >
                        <span>Shayari</span>
                      </button>
                    </div>

                    <textarea
                      ref={textareaRef}
                      dir={selectedLayer.direction}
                      rows={2}
                      value={selectedLayer.text}
                      onChange={(e) => update({ text: e.target.value }, false)}
                      onBlur={() => update({ text: selectedLayer.text }, true)}
                      onKeyDown={(e) => {
                        if (!phoneticMode || e.ctrlKey || e.metaKey || e.altKey) return;
                        const mapped = PHONETIC_KEY_MAP[e.key];
                        if (mapped) {
                          e.preventDefault();
                          handleInsertText(mapped);
                        }
                      }}
                      placeholder="یہاں اردو لکھیں..."
                      className="w-full resize-none rounded-2xl px-3.5 py-2.5 text-right text-lg outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                        fontFamily: `"${selectedLayer.fontFamily}", "Mehr Nastaliq Web", serif`,
                        lineHeight: 1.85,
                      }}
                    />

                    {showKeyboard && (
                      <UrduKeyboard
                        fontFamily={selectedLayer.fontFamily}
                        onInsert={handleInsertText}
                        onBackspace={handleBackspace}
                        onClose={() => setShowKeyboard(false)}
                      />
                    )}

                    {showQuotes && (
                      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                        {URDU_QUOTES_LIBRARY.map((q, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              update({ text: q.text }, true);
                              setShowQuotes(false);
                            }}
                            className="w-52 shrink-0 rounded-2xl p-2.5 text-right transition active:scale-95"
                            style={{ backgroundColor: 'var(--bg-surface)' }}
                          >
                            <div className="text-[10px] font-medium" style={{ color: 'var(--accent-strong)' }}>
                              {q.category}
                            </div>
                            <div
                              dir="rtl"
                              className="mt-1 line-clamp-2 text-sm leading-relaxed"
                              style={{ fontFamily: '"Jameel Noori Nastaleeq", serif' }}
                            >
                              {q.text}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Size, Line Height, Alignment & Rotation */}
                    <div className="space-y-3 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <MobileSlider
                        label="Size"
                        value={selectedLayer.fontSize}
                        min={16}
                        max={200}
                        suffix="px"
                        onChange={(v) => update({ fontSize: v })}
                      />
                      <MobileSlider
                        label="Line Spacing"
                        value={Number(selectedLayer.lineHeight.toFixed(2))}
                        min={1.0}
                        max={3.0}
                        step={0.05}
                        onChange={(v) => update({ lineHeight: v })}
                      />
                      <MobileSlider
                        label="Rotation"
                        value={selectedLayer.rotation}
                        min={-180}
                        max={180}
                        suffix="°"
                        onChange={(v) => update({ rotation: v })}
                      />
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex gap-1">
                          {(
                            [
                              ['right', <AlignRight key="r" className="h-4 w-4" />],
                              ['center', <AlignCenter key="c" className="h-4 w-4" />],
                              ['left', <AlignLeft key="l" className="h-4 w-4" />],
                            ] as const
                          ).map(([al, icon]) => (
                            <button
                              key={al}
                              type="button"
                              onClick={() => update({ align: al }, true)}
                              className="flex h-9 w-10 items-center justify-center rounded-xl transition"
                              style={{
                                backgroundColor:
                                  selectedLayer.align === al ? 'var(--accent)' : 'var(--bg-panel)',
                                color:
                                  selectedLayer.align === al ? 'var(--accent-ink)' : 'var(--text-secondary)',
                              }}
                            >
                              {icon}
                            </button>
                          ))}
                        </div>

                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              update({ fontWeight: selectedLayer.fontWeight >= 700 ? 400 : 700 }, true)
                            }
                            className="h-9 w-10 rounded-xl text-xs font-bold"
                            style={{
                              backgroundColor:
                                selectedLayer.fontWeight >= 700 ? 'var(--accent)' : 'var(--bg-panel)',
                              color:
                                selectedLayer.fontWeight >= 700 ? 'var(--accent-ink)' : 'var(--text-secondary)',
                            }}
                          >
                            B
                          </button>
                          <button
                            type="button"
                            onClick={() => update({ x: 0.5, y: 0.5, rotation: 0 }, true)}
                            className="flex h-9 items-center gap-1 rounded-xl px-3 text-[11px] font-medium"
                            style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Reset</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ================ TAB 2: 50+ URDU FONTS ================ */}
            {activeTab === 'fonts' && (
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2"
                      style={{ color: 'var(--text-muted)' }}
                    />
                    <input
                      type="text"
                      value={fontSearch}
                      onChange={(e) => setFontSearch(e.target.value)}
                      placeholder="Search 50+ Urdu fonts..."
                      className="h-9 w-full rounded-xl pr-3 pl-9 text-xs outline-none"
                      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => fontFileRef.current?.click()}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {/* Swipeable Category Chips */}
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {FONT_CATS.map((c) => {
                    const active = fontCat === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setFontCat(c.id)}
                        className="h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold transition"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                          color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                        }}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>

                {/* Tactile Font Cards Grid */}
                <div className="grid grid-cols-2 gap-2">
                  {filteredFonts.map((font) => {
                    const isSelected = selectedLayer?.fontFamily === font.family;
                    const isFav = favoriteFonts.includes(font.id);
                    const isLoading = loadingFontId === font.id;
                    return (
                      <div
                        key={font.id}
                        onClick={() => onSelectFont(font)}
                        className="relative cursor-pointer rounded-2xl p-2.5 transition active:scale-[0.98]"
                        style={{
                          backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          boxShadow: isSelected ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[11px] font-semibold">{font.name}</span>
                          <div className="flex shrink-0 items-center gap-1">
                            {isLoading && (
                              <span
                                className="h-3 w-3 animate-spin rounded-full border-2 border-t-transparent"
                                style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
                              />
                            )}
                            {isSelected && !isLoading && (
                              <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-strong)' }} />
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleFavoriteFont(font.id);
                              }}
                              className="p-0.5"
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  isFav ? 'fill-amber-400 text-amber-400' : 'text-zinc-500'
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                        <div
                          dir="rtl"
                          className="mt-1 truncate text-right text-base"
                          style={{
                            fontFamily: `"${font.family}", "Noto Nastaliq Urdu", serif`,
                            lineHeight: font.isNastaliq ? 1.95 : 1.5,
                          }}
                        >
                          {settings.fontPreviewSample || font.urduName}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ================ TAB 3: STYLE, COLOR, OPACITY, SHADOW, GLOW, BOX ================ */}
            {activeTab === 'style' && (
              <div className="space-y-3">
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {(
                    [
                      ['presets', 'Presets'],
                      ['color', 'Color & Opacity'],
                      ['shadow', 'Shadow'],
                      ['effects', 'Stroke & Glow'],
                      ['box', 'Backdrop Box'],
                    ] as const
                  ).map(([id, label]) => {
                    const active = styleSub === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setStyleSub(id)}
                        className="h-8 shrink-0 rounded-full px-3 text-[11px] font-semibold transition"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                          color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {styleSub === 'presets' && (
                  <div className="grid grid-cols-3 gap-2">
                    {STYLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onApplyPreset(preset)}
                        className="overflow-hidden rounded-2xl text-center transition active:scale-95"
                        style={{ backgroundColor: 'var(--bg-surface)' }}
                      >
                        <div
                          className="flex h-14 items-center justify-center px-1"
                          style={{ background: preset.previewBg }}
                        >
                          <span
                            dir="rtl"
                            className="text-base"
                            style={{
                              fontFamily: `"${preset.patch.fontFamily || 'Jameel Noori Nastaleeq'}", serif`,
                              color:
                                preset.patch.fillMode === 'gradient'
                                  ? preset.patch.gradientStart
                                  : preset.patch.color || '#fff',
                            }}
                          >
                            {preset.urduName}
                          </span>
                        </div>
                        <div className="truncate px-1.5 py-1.5 text-[10px] font-medium">
                          {preset.name}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {styleSub !== 'presets' && !selectedLayer && (
                  <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Select an Urdu text layer on the canvas first.
                  </p>
                )}

                {styleSub === 'color' && selectedLayer && (
                  <div className="space-y-3 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['solid', 'gradient'] as const).map((fm) => (
                        <button
                          key={fm}
                          type="button"
                          onClick={() => update({ fillMode: fm }, true)}
                          className="h-9 rounded-xl text-xs font-semibold capitalize"
                          style={{
                            backgroundColor:
                              selectedLayer.fillMode === fm ? 'var(--accent)' : 'var(--bg-panel)',
                            color:
                              selectedLayer.fillMode === fm ? 'var(--accent-ink)' : 'var(--text-secondary)',
                          }}
                        >
                          {fm}
                        </button>
                      ))}
                    </div>

                    {selectedLayer.fillMode === 'solid' ? (
                      <>
                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                          <input
                            type="color"
                            value={selectedLayer.color}
                            onChange={(e) => update({ color: e.target.value }, true)}
                            className="h-8 w-8 shrink-0 cursor-pointer rounded-full border-0 bg-transparent"
                          />
                          {SWATCHES.map((sw) => (
                            <button
                              key={sw}
                              type="button"
                              onClick={() => update({ color: sw }, true)}
                              className="h-7 w-7 shrink-0 rounded-full border border-white/20 transition active:scale-90"
                              style={{ backgroundColor: sw }}
                            />
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-around">
                          <label className="flex items-center gap-2 text-xs">
                            <input
                              type="color"
                              value={selectedLayer.gradientStart}
                              onChange={(e) => update({ gradientStart: e.target.value }, true)}
                              className="h-8 w-10 rounded bg-transparent"
                            />
                            <span>Start</span>
                          </label>
                          <label className="flex items-center gap-2 text-xs">
                            <input
                              type="color"
                              value={selectedLayer.gradientEnd}
                              onChange={(e) => update({ gradientEnd: e.target.value }, true)}
                              className="h-8 w-10 rounded bg-transparent"
                            />
                            <span>End</span>
                          </label>
                        </div>
                        <MobileSlider
                          label="Gradient Angle"
                          value={selectedLayer.gradientAngle}
                          min={0}
                          max={360}
                          suffix="°"
                          onChange={(v) => update({ gradientAngle: v })}
                        />
                      </div>
                    )}

                    <MobileSlider
                      label="Opacity"
                      value={Math.round(selectedLayer.opacity * 100)}
                      min={5}
                      max={100}
                      suffix="%"
                      onChange={(v) => update({ opacity: v / 100 })}
                    />
                  </div>
                )}

                {styleSub === 'shadow' && selectedLayer && (
                  <div className="space-y-3 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                    <MobileSwitch
                      label="Drop Shadow"
                      checked={selectedLayer.shadowEnabled}
                      onChange={(v) => update({ shadowEnabled: v }, true)}
                    />
                    {selectedLayer.shadowEnabled && (
                      <>
                        <div className="flex items-center justify-between text-xs">
                          <span style={{ color: 'var(--text-secondary)' }}>Shadow Color</span>
                          <input
                            type="color"
                            value={selectedLayer.shadowColor}
                            onChange={(e) => update({ shadowColor: e.target.value }, true)}
                            className="h-7 w-10 bg-transparent"
                          />
                        </div>
                        <MobileSlider
                          label="Blur"
                          value={selectedLayer.shadowBlur}
                          min={0}
                          max={60}
                          suffix="px"
                          onChange={(v) => update({ shadowBlur: v })}
                        />
                        <MobileSlider
                          label="Offset X"
                          value={selectedLayer.shadowOffsetX}
                          min={-40}
                          max={40}
                          suffix="px"
                          onChange={(v) => update({ shadowOffsetX: v })}
                        />
                        <MobileSlider
                          label="Offset Y"
                          value={selectedLayer.shadowOffsetY}
                          min={-40}
                          max={40}
                          suffix="px"
                          onChange={(v) => update({ shadowOffsetY: v })}
                        />
                        <MobileSlider
                          label="Strength"
                          value={Math.round(selectedLayer.shadowOpacity * 100)}
                          min={5}
                          max={100}
                          suffix="%"
                          onChange={(v) => update({ shadowOpacity: v / 100 })}
                        />
                      </>
                    )}
                  </div>
                )}

                {styleSub === 'effects' && selectedLayer && (
                  <div className="space-y-2.5">
                    <div className="space-y-2.5 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <MobileSwitch
                        label="Outline / Stroke"
                        checked={selectedLayer.strokeEnabled}
                        onChange={(v) => update({ strokeEnabled: v }, true)}
                      />
                      {selectedLayer.strokeEnabled && (
                        <>
                          <div className="flex items-center justify-between text-xs">
                            <span style={{ color: 'var(--text-secondary)' }}>Color</span>
                            <input
                              type="color"
                              value={selectedLayer.strokeColor}
                              onChange={(e) => update({ strokeColor: e.target.value }, true)}
                              className="h-7 w-10 bg-transparent"
                            />
                          </div>
                          <MobileSlider
                            label="Thickness"
                            value={selectedLayer.strokeWidth}
                            min={1}
                            max={18}
                            suffix="px"
                            onChange={(v) => update({ strokeWidth: v })}
                          />
                        </>
                      )}
                    </div>

                    <div className="space-y-2.5 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <MobileSwitch
                        label="Outer Glow"
                        checked={selectedLayer.glowEnabled}
                        onChange={(v) => update({ glowEnabled: v }, true)}
                      />
                      {selectedLayer.glowEnabled && (
                        <>
                          <div className="flex items-center justify-between text-xs">
                            <span style={{ color: 'var(--text-secondary)' }}>Glow Color</span>
                            <input
                              type="color"
                              value={selectedLayer.glowColor}
                              onChange={(e) => update({ glowColor: e.target.value }, true)}
                              className="h-7 w-10 bg-transparent"
                            />
                          </div>
                          <MobileSlider
                            label="Intensity"
                            value={selectedLayer.glowBlur}
                            min={4}
                            max={60}
                            suffix="px"
                            onChange={(v) => update({ glowBlur: v })}
                          />
                        </>
                      )}
                    </div>

                    <div className="space-y-2.5 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <MobileSwitch
                        label="3D Extrude"
                        checked={selectedLayer.extrudeEnabled}
                        onChange={(v) => update({ extrudeEnabled: v }, true)}
                      />
                      {selectedLayer.extrudeEnabled && (
                        <>
                          <div className="flex items-center justify-between text-xs">
                            <span style={{ color: 'var(--text-secondary)' }}>Depth Color</span>
                            <input
                              type="color"
                              value={selectedLayer.extrudeColor}
                              onChange={(e) => update({ extrudeColor: e.target.value }, true)}
                              className="h-7 w-10 bg-transparent"
                            />
                          </div>
                          <MobileSlider
                            label="Depth"
                            value={selectedLayer.extrudeDepth}
                            min={1}
                            max={20}
                            suffix="px"
                            onChange={(v) => update({ extrudeDepth: v })}
                          />
                        </>
                      )}
                    </div>
                  </div>
                )}

                {styleSub === 'box' && selectedLayer && (
                  <div className="space-y-3 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                    <MobileSwitch
                      label="Text Background Pill"
                      checked={selectedLayer.bgEnabled}
                      onChange={(v) => update({ bgEnabled: v }, true)}
                    />
                    {selectedLayer.bgEnabled && (
                      <>
                        <div className="flex items-center justify-between text-xs">
                          <span style={{ color: 'var(--text-secondary)' }}>Box Color</span>
                          <input
                            type="color"
                            value={selectedLayer.bgColor}
                            onChange={(e) => update({ bgColor: e.target.value }, true)}
                            className="h-7 w-10 bg-transparent"
                          />
                        </div>
                        <MobileSlider
                          label="Opacity"
                          value={Math.round(selectedLayer.bgOpacity * 100)}
                          min={5}
                          max={100}
                          suffix="%"
                          onChange={(v) => update({ bgOpacity: v / 100 })}
                        />
                        <MobileSlider
                          label="Corner Radius"
                          value={selectedLayer.bgRadius}
                          min={0}
                          max={64}
                          suffix="px"
                          onChange={(v) => update({ bgRadius: v })}
                        />
                        <MobileSlider
                          label="Padding"
                          value={selectedLayer.bgPaddingX}
                          min={6}
                          max={70}
                          suffix="px"
                          onChange={(v) => update({ bgPaddingX: v, bgPaddingY: Math.round(v * 0.55) })}
                        />
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ================ TAB 4: REAL WORKING ANIMATIONS ================ */}
            {activeTab === 'animate' && (
              <div className="space-y-3">
                {!selectedLayer ? (
                  <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Select a text layer on canvas to animate it.
                  </p>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex gap-1.5">
                        {(
                          [
                            ['in', 'In'],
                            ['loop', 'Loop / Karaoke'],
                            ['out', 'Out'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setAnimSub(id)}
                            className="h-8 rounded-full px-3 text-[11px] font-semibold"
                            style={{
                              backgroundColor: animSub === id ? 'var(--accent)' : 'var(--bg-surface)',
                              color: animSub === id ? 'var(--accent-ink)' : 'var(--text-secondary)',
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={onReplayAnim}
                        className="flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
                        style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent-strong)' }}
                      >
                        <Play className="h-3 w-3" />
                        <span>Replay</span>
                      </button>
                    </div>

                    {animSub === 'in' && (
                      <>
                        <div className="grid grid-cols-3 gap-1.5">
                          {ENTRANCE_LIST.map((opt) => {
                            const active = selectedLayer.entrance === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  update({ entrance: opt.id }, true);
                                  onReplayAnim();
                                }}
                                className="h-10 rounded-xl px-2 text-[11px] font-medium transition active:scale-95"
                                style={{
                                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                                  color: active ? 'var(--accent-strong)' : 'var(--text-primary)',
                                  boxShadow: active ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                                }}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        {selectedLayer.entrance !== 'none' && (
                          <div className="rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                            <MobileSlider
                              label="Duration"
                              value={Number(selectedLayer.entranceDuration.toFixed(1))}
                              min={0.2}
                              max={3.0}
                              step={0.1}
                              suffix="s"
                              onChange={(v) => update({ entranceDuration: v })}
                            />
                          </div>
                        )}
                      </>
                    )}

                    {animSub === 'loop' && (
                      <>
                        <div className="grid grid-cols-3 gap-1.5">
                          {LOOP_LIST.map((opt) => {
                            const active = selectedLayer.loop === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  update({ loop: opt.id }, true);
                                  onReplayAnim();
                                }}
                                className="h-10 rounded-xl px-2 text-[11px] font-medium transition active:scale-95"
                                style={{
                                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                                  color: active ? 'var(--accent-strong)' : 'var(--text-primary)',
                                  boxShadow: active ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                                }}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        {selectedLayer.loop !== 'none' && (
                          <div className="space-y-2.5 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                            <MobileSlider
                              label="Speed"
                              value={Number(selectedLayer.loopSpeed.toFixed(1))}
                              min={0.4}
                              max={2.5}
                              step={0.1}
                              suffix="×"
                              onChange={(v) => update({ loopSpeed: v })}
                            />
                            {selectedLayer.loop === 'karaoke' && (
                              <div className="flex items-center justify-between text-xs">
                                <span style={{ color: 'var(--text-secondary)' }}>Highlight Color</span>
                                <input
                                  type="color"
                                  value={selectedLayer.karaokeActiveColor}
                                  onChange={(e) => update({ karaokeActiveColor: e.target.value }, true)}
                                  className="h-7 w-10 bg-transparent"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {animSub === 'out' && (
                      <div className="grid grid-cols-3 gap-1.5">
                        {EXIT_LIST.map((opt) => {
                          const active = selectedLayer.exit === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => update({ exit: opt.id }, true)}
                              className="h-10 rounded-xl px-2 text-[11px] font-medium transition active:scale-95"
                              style={{
                                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                                color: active ? 'var(--accent-strong)' : 'var(--text-primary)',
                                boxShadow: active ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ================ TAB 5: VIDEO URDU CAPTIONS ================ */}
            {activeTab === 'captions' && (
              <div className="space-y-2.5">
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={onAddCaptionAtPlayhead}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add at {formatClock(currentTime)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAutoScript((s) => !s)}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-medium"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <Wand2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                    <span>Auto-Script</span>
                  </button>
                  <button
                    type="button"
                    onClick={onApplyStyleToAllCaptions}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-medium"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Style All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => srtFileRef.current?.click()}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-medium"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>SRT</span>
                  </button>
                  <button
                    type="button"
                    onClick={onExportSrt}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-medium"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>SRT</span>
                  </button>
                </div>

                {showAutoScript && (
                  <div className="space-y-2 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                    <textarea
                      dir="rtl"
                      rows={3}
                      value={scriptText}
                      onChange={(e) => setScriptText(e.target.value)}
                      className="w-full rounded-xl p-2.5 text-right text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--bg-panel)',
                        fontFamily: '"Mehr Nastaliq Web", serif',
                        lineHeight: 1.9,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onAutoSplitScript(scriptText);
                        setShowAutoScript(false);
                      }}
                      className="h-9 w-full rounded-xl text-xs font-semibold"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                    >
                      Generate Synced Captions
                    </button>
                  </div>
                )}

                <div className="space-y-2">
                  {captionLayers.map((cap, idx) => {
                    const active = selectedLayer?.id === cap.id;
                    return (
                      <div
                        key={cap.id}
                        onClick={() => {
                          onSelectLayer(cap.id);
                          onSeek(cap.startTime + 0.05);
                        }}
                        className="rounded-2xl p-2.5"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          boxShadow: active ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                        }}
                      >
                        <div className="mb-1.5 flex items-center justify-between text-[11px]">
                          <span className="font-semibold" style={{ color: 'var(--accent-strong)' }}>
                            Cue {idx + 1}
                          </span>
                          <div className="flex items-center gap-1 font-mono">
                            <input
                              type="number"
                              step={0.1}
                              value={cap.startTime}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                onUpdateLayer(cap.id, { startTime: Math.max(0, Number(e.target.value)) }, true)
                              }
                              className="w-12 rounded-lg px-1 py-0.5 text-center text-[11px]"
                              style={{ backgroundColor: 'var(--bg-panel)' }}
                            />
                            <span>–</span>
                            <input
                              type="number"
                              step={0.1}
                              value={cap.endTime}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                onUpdateLayer(
                                  cap.id,
                                  { endTime: Math.min(duration, Math.max(cap.startTime + 0.2, Number(e.target.value))) },
                                  true
                                )
                              }
                              className="w-12 rounded-lg px-1 py-0.5 text-center text-[11px]"
                              style={{ backgroundColor: 'var(--bg-panel)' }}
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteLayer(cap.id);
                              }}
                              className="ml-1 p-1 text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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

            {/* ================ TAB 6: MEDIA, CANVAS, FILTERS & LAYERS ================ */}
            {activeTab === 'canvas' && (
              <div className="space-y-3">
                <div className="flex gap-1.5">
                  {(
                    [
                      ['media', 'Photo & Video'],
                      ['bg', 'Backgrounds'],
                      ['layers', `Layers (${layers.length})`],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCanvasSub(id)}
                      className="h-8 rounded-full px-3 text-[11px] font-semibold"
                      style={{
                        backgroundColor: canvasSub === id ? 'var(--accent)' : 'var(--bg-surface)',
                        color: canvasSub === id ? 'var(--accent-ink)' : 'var(--text-secondary)',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {canvasSub === 'media' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => imgFileRef.current?.click()}
                        className="flex h-16 items-center justify-center gap-2 rounded-2xl text-xs font-semibold transition active:scale-95"
                        style={{ backgroundColor: 'var(--bg-surface)' }}
                      >
                        <ImageIcon className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                        <span>Pick Photo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => vidFileRef.current?.click()}
                        className="flex h-16 items-center justify-center gap-2 rounded-2xl text-xs font-semibold transition active:scale-95"
                        style={{ backgroundColor: 'var(--bg-surface)' }}
                      >
                        <Film className="h-5 w-5 text-emerald-400" />
                        <span>Pick Video</span>
                      </button>
                    </div>

                    {/* Aspect Ratio Chips */}
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                      {(Object.keys(ASPECT_DIMENSIONS) as CanvasAspect[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => onChangeAspect(key)}
                          className="h-9 shrink-0 rounded-xl px-3.5 text-xs font-semibold"
                          style={{
                            backgroundColor: aspect === key ? 'var(--accent)' : 'var(--bg-surface)',
                            color: aspect === key ? 'var(--accent-ink)' : 'var(--text-primary)',
                          }}
                        >
                          {key}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2.5 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      {mode === 'video' && (
                        <div className="flex items-center justify-between text-xs">
                          <span style={{ color: 'var(--text-secondary)' }}>Clip Length (sec)</span>
                          <input
                            type="number"
                            min={3}
                            max={120}
                            value={Math.round(duration)}
                            onChange={(e) => onUpdateDuration(Math.max(3, Number(e.target.value) || 10))}
                            className="w-16 rounded-lg px-2 py-1 text-center font-mono text-xs"
                            style={{ backgroundColor: 'var(--bg-panel)' }}
                          />
                        </div>
                      )}
                      <MobileSlider
                        label="Dark Overlay"
                        value={Math.round(background.overlayOpacity * 100)}
                        min={0}
                        max={85}
                        suffix="%"
                        onChange={(v) => onUpdateBackground({ overlayOpacity: v / 100 })}
                      />
                      <MobileSlider
                        label="Brightness"
                        value={Math.round(background.brightness * 100)}
                        min={35}
                        max={165}
                        suffix="%"
                        onChange={(v) => onUpdateBackground({ brightness: v / 100 })}
                      />
                      <MobileSlider
                        label="Blur"
                        value={background.blur}
                        min={0}
                        max={24}
                        suffix="px"
                        onChange={(v) => onUpdateBackground({ blur: v })}
                      />
                    </div>
                  </div>
                )}

                {canvasSub === 'bg' && (
                  <div className="grid grid-cols-2 gap-2">
                    {BACKGROUND_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => onUpdateBackground(tpl.background)}
                        className="flex items-center gap-2.5 rounded-2xl p-2 text-left transition active:scale-95"
                        style={{ backgroundColor: 'var(--bg-surface)' }}
                      >
                        <span
                          className="h-9 w-9 shrink-0 rounded-xl"
                          style={{
                            background:
                              tpl.background.type === 'solid'
                                ? tpl.background.solidColor
                                : `linear-gradient(${tpl.background.gradientAngle || 135}deg, ${tpl.background.gradientStart}, ${tpl.background.gradientEnd})`,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{tpl.name}</div>
                          <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {tpl.urduName}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {canvasSub === 'layers' && (
                  <div className="space-y-1.5">
                    {[...layers].reverse().map((layer) => {
                      const active = selectedLayer?.id === layer.id;
                      return (
                        <div
                          key={layer.id}
                          onClick={() => onSelectLayer(layer.id)}
                          className="flex items-center gap-2 rounded-2xl px-3 py-2"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          }}
                        >
                          <Layers className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                          <div
                            dir="rtl"
                            className="min-w-0 flex-1 truncate text-right text-sm"
                            style={{ fontFamily: `"${layer.fontFamily}", serif` }}
                          >
                            {layer.text || layer.name}
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveLayerOrder(layer.id, 'up');
                              }}
                              className="p-1.5"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveLayerOrder(layer.id, 'down');
                              }}
                              className="p-1.5"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateLayer(layer.id, { visible: !layer.visible }, true);
                              }}
                              className="p-1.5"
                            >
                              {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 opacity-45" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateLayer(layer.id, { locked: !layer.locked }, true);
                              }}
                              className="p-1.5"
                            >
                              {layer.locked ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5 opacity-55" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDuplicateLayer(layer.id);
                              }}
                              className="p-1.5"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteLayer(layer.id);
                              }}
                              className="p-1.5 text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fixed Native Android Bottom Navigation Dock */}
      <nav className="grid grid-cols-6 px-1 pt-1.5 pb-safe">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(active ? null : item.id)}
              className="relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 transition active:scale-95"
              style={{
                color: active ? 'var(--accent-strong)' : 'var(--text-secondary)',
              }}
            >
              <div
                className="flex h-7 w-11 items-center justify-center rounded-full transition"
                style={{ backgroundColor: active ? 'var(--accent-soft)' : 'transparent' }}
              >
                {item.icon}
              </div>
              <span className="text-[10px] font-medium">{item.label}</span>
              {item.badge !== undefined && (
                <span
                  className="absolute top-1 right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};

function MobileSlider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
        <span className="font-mono text-[11px] font-semibold tabular-nums">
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
}

function MobileSwitch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold">{label}</span>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className="relative h-6 w-11 rounded-full transition"
        style={{ backgroundColor: checked ? 'var(--accent)' : 'var(--border-strong)' }}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
            checked ? 'left-5.5' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}
