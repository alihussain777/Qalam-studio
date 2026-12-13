import React, { useMemo, useRef, useState } from 'react';
import {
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
  Layers,
  Lock,
  Palette,
  Plus,
  Search,
  Sparkles,
  Star,
  Subtitles,
  Trash2,
  Type,
  Unlock,
  Upload,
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
  FontCategory,
  StudioMode,
  StylePreset,
  TextLayer,
  UrduFont,
} from '../types/studio';
import { t } from '../utils/i18n';
import { formatClock } from '../utils/urduTools';

export type LeftTab = 'fonts' | 'styles' | 'media' | 'captions' | 'poetry' | 'layers';

interface LeftSidebarProps {
  activeTab: LeftTab;
  onChangeTab: (tab: LeftTab) => void;
  mode: StudioMode;
  aspect: CanvasAspect;
  duration: number;
  currentTime: number;
  background: BackgroundConfig;
  layers: TextLayer[];
  selectedLayer: TextLayer | null;
  fonts: UrduFont[];
  favoriteFonts: string[];
  loadingFontId: string | null;
  settings: AppSettings;
  onSelectFont: (font: UrduFont) => void;
  onToggleFavoriteFont: (fontId: string) => void;
  onUploadCustomFont: (file: File) => void;
  onApplyPreset: (preset: StylePreset) => void;
  onChangeAspect: (aspect: CanvasAspect) => void;
  onUpdateBackground: (patch: Partial<BackgroundConfig>) => void;
  onUploadImage: (file: File) => void;
  onUploadVideo: (file: File) => void;
  onAddTextLayer: (text?: string) => void;
  onReplaceSelectedText: (text: string) => void;
  onAddCaptionAtPlayhead: () => void;
  onSelectLayer: (id: string) => void;
  onSeek: (time: number) => void;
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

const FONT_CATEGORIES: { id: FontCategory | 'favorites'; label: string; urdu: string }[] = [
  { id: 'all', label: 'All', urdu: 'سب' },
  { id: 'nastaliq', label: 'Nastaliq', urdu: 'نستعلیق' },
  { id: 'calligraphy', label: 'Calligraphy', urdu: 'خطاطی' },
  { id: 'naskh', label: 'Naskh', urdu: 'نسخ' },
  { id: 'modern', label: 'Modern', urdu: 'ماڈرن' },
  { id: 'favorites', label: '★', urdu: 'پسندیدہ' },
  { id: 'custom', label: 'Custom', urdu: 'کسٹم' },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  onChangeTab,
  mode,
  aspect,
  duration,
  currentTime,
  background,
  layers,
  selectedLayer,
  fonts,
  favoriteFonts,
  loadingFontId,
  settings,
  onSelectFont,
  onToggleFavoriteFont,
  onUploadCustomFont,
  onApplyPreset,
  onChangeAspect,
  onUpdateBackground,
  onUploadImage,
  onUploadVideo,
  onAddTextLayer,
  onReplaceSelectedText,
  onAddCaptionAtPlayhead,
  onSelectLayer,
  onSeek,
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
  const [showAutoScript, setShowAutoScript] = useState(false);
  const [scriptText, setScriptText] = useState(
    'السلام علیکم! قلم اسٹوڈیو میں خوش آمدید\nاب ہر اردو فونٹ میں شاندار ویڈیوز بنائیں\nکیپشنز اور اینیمیشنز صرف ایک کلک میں!'
  );
  const [quoteFilter, setQuoteFilter] = useState('All');

  const fontFileRef = useRef<HTMLInputElement>(null);
  const imageFileRef = useRef<HTMLInputElement>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);
  const srtFileRef = useRef<HTMLInputElement>(null);

  const filteredFonts = useMemo(() => {
    const q = fontSearch.trim().toLowerCase();
    return fonts.filter((f) => {
      if (fontCat === 'favorites' && !favoriteFonts.includes(f.id)) return false;
      if (fontCat !== 'all' && fontCat !== 'favorites' && f.category !== fontCat) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.urduName.includes(q) ||
        f.category.toLowerCase().includes(q) ||
        (f.badge?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [fonts, fontCat, fontSearch, favoriteFonts]);

  const captionLayers = useMemo(
    () => layers.filter((l) => l.kind === 'caption').sort((a, b) => a.startTime - b.startTime),
    [layers]
  );

  const quoteCategories = ['All', 'شاعری', 'اسلامی', 'حوصلہ افزائی', 'ویڈیو ہُک', 'تہوار'];

  const railItems: { id: LeftTab; icon: React.ReactNode; label: string }[] = [
    { id: 'fonts', icon: <Type className="h-4 w-4" />, label: t(settings.language, 'fonts') },
    { id: 'styles', icon: <Sparkles className="h-4 w-4" />, label: t(settings.language, 'styles') },
    { id: 'media', icon: <ImageIcon className="h-4 w-4" />, label: t(settings.language, 'media') },
    { id: 'captions', icon: <Subtitles className="h-4 w-4" />, label: t(settings.language, 'captions') },
    { id: 'poetry', icon: <BookOpen className="h-4 w-4" />, label: t(settings.language, 'poetry') },
    { id: 'layers', icon: <Layers className="h-4 w-4" />, label: t(settings.language, 'layers') },
  ];

  return (
    <aside
      className="flex h-full shrink-0 border-r"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Hidden file inputs */}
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
        ref={imageFileRef}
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
        ref={videoFileRef}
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

      {/* Slim Vertical Icon Rail */}
      <nav
        className="flex w-16 flex-col items-center gap-1 border-r py-2.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {railItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className="group relative flex w-13 flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-medium transition"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent-strong)' : 'var(--text-secondary)',
              }}
            >
              {active && (
                <span
                  className="absolute top-2 bottom-2 left-0 w-0.5 rounded-r-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
              {item.icon}
              <span className="max-w-full truncate px-0.5">{item.label}</span>
              {item.id === 'captions' && captionLayers.length > 0 && (
                <span
                  className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  {captionLayers.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Panel Body */}
      <div className="flex w-56 flex-col overflow-hidden lg:w-64 xl:w-76">
        {/* ======================== FONTS TAB (50+ URDU FONTS) ======================== */}
        {activeTab === 'fonts' && (
          <div className="flex h-full flex-col">
            <div
              className="space-y-2.5 border-b p-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    Urdu Fonts Library
                  </h2>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {fonts.length} authentic Nastaliq, Calligraphy & Naskh fonts
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fontFileRef.current?.click()}
                  className="flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent-strong)',
                  }}
                  title="Upload custom .ttf / .otf / .woff2 font"
                >
                  <Upload className="h-3 w-3" />
                  <span>+ Font</span>
                </button>
              </div>

              {/* Search */}
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  value={fontSearch}
                  onChange={(e) => setFontSearch(e.target.value)}
                  placeholder={t(settings.language, 'searchFonts')}
                  className="w-full rounded-lg border py-1.5 pr-3 pl-8 text-xs outline-none focus:border-amber-500"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap gap-1">
                {FONT_CATEGORIES.map((c) => {
                  const active = fontCat === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setFontCat(c.id)}
                      className="rounded-full border px-2 py-0.5 text-[11px] font-medium transition"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg-input)',
                        color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      }}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Font Cards */}
            <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
              {filteredFonts.length === 0 && (
                <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No matching fonts. Upload any `.ttf` / `.woff2` font using the <b>+ Font</b> button!
                </div>
              )}

              {filteredFonts.map((font) => {
                const isSelected = selectedLayer?.fontFamily === font.family;
                const isFav = favoriteFonts.includes(font.id);
                const isLoading = loadingFontId === font.id;

                return (
                  <div
                    key={font.id}
                    onClick={() => onSelectFont(font)}
                    className="group cursor-pointer rounded-xl border p-2.5 transition"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-input)',
                      borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="mb-1 flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="truncate text-xs font-semibold"
                          style={{ color: isSelected ? 'var(--accent-strong)' : 'var(--text-primary)' }}
                        >
                          {font.name}
                        </span>
                        {font.badge && (
                          <span
                            className="shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-semibold"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {font.badge}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {isLoading && (
                          <span className="h-3 w-3 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
                        )}
                        {isSelected && !isLoading && (
                          <Check className="h-3.5 w-3.5 text-amber-400" />
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavoriteFont(font.id);
                          }}
                          className="rounded p-0.5 transition hover:bg-white/10"
                          title="Favorite Font"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              isFav ? 'fill-amber-400 text-amber-400' : 'text-slate-500'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Live Urdu Sample rendered IN THAT ACTUAL FONT */}
                    <div
                      dir="rtl"
                      className="truncate py-1 text-right text-lg leading-loose"
                      style={{
                        fontFamily: `"${font.family}", "Noto Nastaliq Urdu", serif`,
                        color: 'var(--text-primary)',
                        lineHeight: font.isNastaliq ? 2.0 : 1.55,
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

        {/* ======================== STYLES PRESETS TAB ======================== */}
        {activeTab === 'styles' && (
          <div className="flex h-full flex-col">
            <div className="border-b p-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <h2 className="text-sm font-bold">Stylish Urdu Presets</h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                1-click calligraphy, neon, 3D poster & Reels caption styles
              </p>
            </div>
            <div className="grid flex-1 grid-cols-2 content-start gap-2 overflow-y-auto p-3">
              {STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="group flex flex-col overflow-hidden rounded-xl border text-left transition hover:scale-[1.02] hover:border-amber-400/70"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="flex h-20 w-full items-center justify-center px-2 text-center"
                    style={{ background: preset.previewBg }}
                  >
                    <span
                      dir="rtl"
                      className="text-xl"
                      style={{
                        fontFamily: `"${preset.patch.fontFamily || 'Jameel Noori Nastaleeq'}", serif`,
                        color:
                          preset.patch.fillMode === 'gradient'
                            ? preset.patch.gradientStart
                            : preset.patch.color || '#ffffff',
                        textShadow: preset.patch.glowEnabled
                          ? `0 0 12px ${preset.patch.glowColor}`
                          : '0 2px 8px rgba(0,0,0,0.8)',
                      }}
                    >
                      {preset.urduName}
                    </span>
                  </div>
                  <div
                    className="px-2 py-1.5"
                    style={{ backgroundColor: 'var(--bg-input)' }}
                  >
                    <div className="truncate text-[11px] font-semibold">{preset.name}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ======================== CANVAS & MEDIA TAB ======================== */}
        {activeTab === 'media' && (
          <div className="flex-1 space-y-4 overflow-y-auto p-3">
            {/* Upload Photo or Video */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Upload Your Media
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => imageFileRef.current?.click()}
                  className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed p-3 text-xs font-semibold transition hover:border-amber-400 hover:bg-amber-500/10"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-input)' }}
                >
                  <ImageIcon className="h-5 w-5 text-amber-400" />
                  <span>Upload Image</span>
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>PNG, JPG, WebP</span>
                </button>

                <button
                  type="button"
                  onClick={() => videoFileRef.current?.click()}
                  className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed p-3 text-xs font-semibold transition hover:border-emerald-400 hover:bg-emerald-500/10"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-input)' }}
                >
                  <Film className="h-5 w-5 text-emerald-400" />
                  <span>Upload Video</span>
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>MP4, WebM, MOV</span>
                </button>
              </div>
              {background.videoName && background.type === 'video' && (
                <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-300">
                  <span className="truncate">Video: {background.videoName}</span>
                  <span>{duration.toFixed(1)}s</span>
                </div>
              )}
            </div>

            {/* Aspect Ratios */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Canvas Ratio
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(ASPECT_DIMENSIONS) as CanvasAspect[]).map((key) => {
                  const active = aspect === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onChangeAspect(key)}
                      className="rounded-lg border px-2 py-1.5 text-center transition"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-strong)' : 'var(--text-primary)',
                      }}
                    >
                      <div className="text-xs font-bold">{key}</div>
                      <div className="truncate text-[9px] opacity-70">{ASPECT_DIMENSIONS[key].tag.split('/')[0]}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Animated Demo Video Scenes (great for testing Video & Captions immediately) */}
            {mode === 'video' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Motion Video Scenes
                  </span>
                  <div className="flex items-center gap-1 text-[11px]">
                    <span style={{ color: 'var(--text-muted)' }}>Length:</span>
                    <input
                      type="number"
                      min={3}
                      max={120}
                      value={Math.round(duration)}
                      onChange={(e) => onUpdateDuration(Math.max(3, Number(e.target.value) || 10))}
                      className="w-12 rounded border px-1.5 py-0.5 text-center text-xs"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                    <span style={{ color: 'var(--text-muted)' }}>s</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['midnight-aurora', 'Midnight Aurora', '#121836'],
                      ['golden-dust', 'Golden Dust', '#3a2008'],
                      ['emerald-waves', 'Emerald Waves', '#053a30'],
                      ['crimson-cinema', 'Crimson Cinema', '#36091b'],
                    ] as const
                  ).map(([id, label, color]) => {
                    const active = background.type === 'demo-video' && background.demoScene === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdateBackground({ type: 'demo-video', demoScene: id })}
                        className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        }}
                      >
                        <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: color }} />
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Artistic Background Templates */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Poetry & Poster Backgrounds
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {BACKGROUND_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onUpdateBackground(tpl.background)}
                    className="flex items-center gap-2 rounded-lg border p-1.5 text-left transition hover:border-amber-400/60"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <span
                      className="h-7 w-7 shrink-0 rounded-md border border-white/15"
                      style={{
                        background:
                          tpl.background.type === 'solid'
                            ? tpl.background.solidColor
                            : `linear-gradient(${tpl.background.gradientAngle || 135}deg, ${tpl.background.gradientStart}, ${tpl.background.gradientEnd})`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-semibold">{tpl.name}</div>
                      <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {tpl.urduName}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Background Colors, Pattern & Filters */}
            <div
              className="space-y-3 rounded-xl border p-3"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Palette className="h-3.5 w-3.5 text-amber-400" />
                <span>Background Adjustments</span>
              </div>

              {(background.type === 'gradient' || background.type === 'solid') && (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <label className="flex flex-1 items-center gap-1.5 text-[11px]">
                      <input
                        type="color"
                        value={background.type === 'solid' ? background.solidColor : background.gradientStart}
                        onChange={(e) =>
                          background.type === 'solid'
                            ? onUpdateBackground({ solidColor: e.target.value })
                            : onUpdateBackground({ gradientStart: e.target.value })
                        }
                        className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                      />
                      <span>{background.type === 'solid' ? 'Color' : 'Start'}</span>
                    </label>
                    {background.type === 'gradient' && (
                      <label className="flex flex-1 items-center gap-1.5 text-[11px]">
                        <input
                          type="color"
                          value={background.gradientEnd}
                          onChange={(e) => onUpdateBackground({ gradientEnd: e.target.value })}
                          className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                        />
                        <span>End</span>
                      </label>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {(['none', 'islamic-grid', 'stars', 'aurora', 'vignette-paper'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => onUpdateBackground({ pattern: p })}
                        className="rounded-md border px-2 py-0.5 text-[10px] capitalize"
                        style={{
                          backgroundColor: background.pattern === p ? 'var(--accent-soft)' : 'transparent',
                          borderColor: background.pattern === p ? 'var(--accent)' : 'var(--border-subtle)',
                          color: background.pattern === p ? 'var(--accent-strong)' : 'var(--text-secondary)',
                        }}
                      >
                        {p.replace('-', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(background.type === 'image' || background.type === 'video') && (
                <div className="flex gap-1.5">
                  {(['cover', 'contain'] as const).map((fit) => (
                    <button
                      key={fit}
                      type="button"
                      onClick={() => onUpdateBackground({ imageFit: fit })}
                      className="flex-1 rounded-md border py-1 text-[11px] font-medium capitalize"
                      style={{
                        backgroundColor: background.imageFit === fit ? 'var(--accent-soft)' : 'transparent',
                        borderColor: background.imageFit === fit ? 'var(--accent)' : 'var(--border-subtle)',
                      }}
                    >
                      Fit: {fit}
                    </button>
                  ))}
                </div>
              )}

              <SliderRow
                label="Dark Overlay"
                value={Math.round(background.overlayOpacity * 100)}
                min={0}
                max={85}
                suffix="%"
                onChange={(v) => onUpdateBackground({ overlayOpacity: v / 100 })}
              />
              <SliderRow
                label="Vignette"
                value={Math.round(background.vignette * 100)}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => onUpdateBackground({ vignette: v / 100 })}
              />
              <SliderRow
                label="Brightness"
                value={Math.round(background.brightness * 100)}
                min={35}
                max={165}
                suffix="%"
                onChange={(v) => onUpdateBackground({ brightness: v / 100 })}
              />
              <SliderRow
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

        {/* ======================== VIDEO CAPTIONS STUDIO TAB ======================== */}
        {activeTab === 'captions' && (
          <div className="flex h-full flex-col">
            <div className="space-y-2 border-b p-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold">Urdu Video Captions</h2>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Timed subtitles, karaoke & SRT tools
                  </p>
                </div>
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  {captionLayers.length} cues
                </span>
              </div>

              <button
                type="button"
                onClick={onAddCaptionAtPlayhead}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition hover:brightness-110"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                <Plus className="h-4 w-4" />
                <span>Add Urdu Caption at {formatClock(currentTime)}</span>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAutoScript((s) => !s)}
                  className="flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition hover:bg-white/5"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <Wand2 className="h-3.5 w-3.5 text-amber-400" />
                  <span>Auto-Script</span>
                </button>
                <button
                  type="button"
                  onClick={onApplyStyleToAllCaptions}
                  className="flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition hover:bg-white/5"
                  style={{ borderColor: 'var(--border-strong)' }}
                  title="Copy selected caption's font, color & animation to ALL captions"
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Style All</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => srtFileRef.current?.click()}
                  className="flex items-center justify-center gap-1 rounded-lg border py-1 text-[11px] transition hover:bg-white/5"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <Upload className="h-3 w-3" />
                  <span>{t(settings.language, 'importSrt')}</span>
                </button>
                <button
                  type="button"
                  onClick={onExportSrt}
                  className="flex items-center justify-center gap-1 rounded-lg border py-1 text-[11px] transition hover:bg-white/5"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <Download className="h-3 w-3" />
                  <span>{t(settings.language, 'exportSrt')}</span>
                </button>
              </div>

              {/* Auto-Split Urdu Script Box */}
              {showAutoScript && (
                <div
                  className="space-y-2 rounded-xl border p-2.5"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--accent)' }}
                >
                  <p className="text-[11px] font-semibold text-amber-300">
                    Paste Urdu lines (1 line = 1 synced caption):
                  </p>
                  <textarea
                    dir="rtl"
                    rows={4}
                    value={scriptText}
                    onChange={(e) => setScriptText(e.target.value)}
                    className="w-full rounded-lg border p-2 text-right text-sm outline-none focus:border-amber-400"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-subtle)',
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
                    className="w-full rounded-xl py-2 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    Generate Timed Captions
                  </button>
                </div>
              )}
            </div>

            {/* Caption Cue List */}
            <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
              {captionLayers.length === 0 && (
                <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No captions yet. Click <b>Add Urdu Caption</b> or use <b>Auto-Script</b> to turn any Urdu speech/poetry into timed video captions!
                </div>
              )}

              {captionLayers.map((cap, idx) => {
                const isSelected = selectedLayer?.id === cap.id;
                const isLiveNow = currentTime >= cap.startTime && currentTime <= cap.endTime;
                return (
                  <div
                    key={cap.id}
                    onClick={() => {
                      onSelectLayer(cap.id);
                      onSeek(cap.startTime + 0.05);
                    }}
                    className="cursor-pointer rounded-xl border p-2.5 transition"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-input)',
                      borderColor: isSelected
                        ? 'var(--accent)'
                        : isLiveNow
                        ? 'rgba(16, 185, 129, 0.5)'
                        : 'var(--border-subtle)',
                    }}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                        #{idx + 1} {isLiveNow ? '• LIVE' : ''}
                      </span>
                      <div className="flex items-center gap-1 text-[10px]">
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          max={cap.endTime - 0.2}
                          value={cap.startTime}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            onUpdateLayer(cap.id, { startTime: Math.max(0, Number(e.target.value)) }, true)
                          }
                          className="w-12 rounded border px-1 py-0.5 text-center font-mono"
                          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
                        />
                        <span>→</span>
                        <input
                          type="number"
                          step="0.1"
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
                          className="w-12 rounded border px-1 py-0.5 text-center font-mono"
                          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteLayer(cap.id);
                          }}
                          className="ml-1 rounded p-1 text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <textarea
                      dir="rtl"
                      rows={2}
                      value={cap.text}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onUpdateLayer(cap.id, { text: e.target.value }, false)}
                      className="w-full resize-none rounded-lg border px-2 py-1 text-right text-sm outline-none focus:border-amber-400"
                      style={{
                        backgroundColor: 'var(--bg-panel)',
                        borderColor: 'var(--border-subtle)',
                        fontFamily: `"${cap.fontFamily}", "Mehr Nastaliq Web", serif`,
                        lineHeight: 1.85,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================== URDU POETRY & QUOTES TAB ======================== */}
        {activeTab === 'poetry' && (
          <div className="flex h-full flex-col">
            <div className="space-y-2 border-b p-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <h2 className="text-sm font-bold">Urdu Shayari & Quotes</h2>
              <div className="flex flex-wrap gap-1">
                {quoteCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setQuoteFilter(cat)}
                    className="rounded-full border px-2 py-0.5 text-[11px]"
                    style={{
                      backgroundColor: quoteFilter === cat ? 'var(--accent)' : 'var(--bg-input)',
                      color: quoteFilter === cat ? 'var(--accent-ink)' : 'var(--text-secondary)',
                      borderColor: quoteFilter === cat ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
              {URDU_QUOTES_LIBRARY.filter(
                (q) => quoteFilter === 'All' || q.category === quoteFilter
              ).map((q, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border p-3"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="mb-1 flex items-center justify-between text-[10px]">
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-300">
                      {q.category}
                    </span>
                    {q.author && <span style={{ color: 'var(--text-muted)' }}>{q.author}</span>}
                  </div>
                  <p
                    dir="rtl"
                    className="my-2 whitespace-pre-line text-right text-base leading-loose"
                    style={{ fontFamily: '"Jameel Noori Nastaleeq", "Mehr Nastaliq Web", serif' }}
                  >
                    {q.text}
                  </p>
                  <div className="flex gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onAddTextLayer(q.text)}
                      className="flex-1 rounded-lg py-1 text-[11px] font-semibold"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                    >
                      + Add to Canvas
                    </button>
                    {selectedLayer && (
                      <button
                        type="button"
                        onClick={() => onReplaceSelectedText(q.text)}
                        className="rounded-lg border px-2.5 py-1 text-[11px]"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        Replace
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ======================== LAYERS TAB ======================== */}
        {activeTab === 'layers' && (
          <div className="flex h-full flex-col">
            <div
              className="flex items-center justify-between border-b p-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <h2 className="text-sm font-bold">Canvas Layers ({layers.length})</h2>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Reorder, lock, hide or duplicate text
                </p>
              </div>
              <button
                type="button"
                onClick={() => onAddTextLayer()}
                className="rounded-lg px-2.5 py-1 text-xs font-bold"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                + Text
              </button>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
              {[...layers].reverse().map((layer) => {
                const isSelected = selectedLayer?.id === layer.id;
                return (
                  <div
                    key={layer.id}
                    onClick={() => onSelectLayer(layer.id)}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border p-2 transition"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-input)',
                      borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                      opacity: layer.visible ? 1 : 0.55,
                    }}
                  >
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        layer.kind === 'caption' ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div
                        dir="rtl"
                        className="truncate text-right text-sm"
                        style={{ fontFamily: `"${layer.fontFamily}", "Mehr Nastaliq Web", serif` }}
                      >
                        {layer.text || layer.name}
                      </div>
                      <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {layer.fontFamily} • {layer.fontSize}px
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveLayerOrder(layer.id, 'up');
                        }}
                        className="rounded p-1 hover:bg-white/10"
                        title="Bring Forward"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveLayerOrder(layer.id, 'down');
                        }}
                        className="rounded p-1 hover:bg-white/10"
                        title="Send Backward"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateLayer(layer.id, { visible: !layer.visible }, true);
                        }}
                        className="rounded p-1 hover:bg-white/10"
                        title={layer.visible ? 'Hide' : 'Show'}
                      >
                        {layer.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateLayer(layer.id, { locked: !layer.locked }, true);
                        }}
                        className="rounded p-1 hover:bg-white/10"
                        title={layer.locked ? 'Unlock' : 'Lock'}
                      >
                        {layer.locked ? <Lock className="h-3 w-3 text-amber-400" /> : <Unlock className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicateLayer(layer.id);
                        }}
                        className="rounded p-1 hover:bg-white/10"
                        title="Duplicate"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteLayer(layer.id);
                        }}
                        className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                        title="Delete"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

function SliderRow({
  label,
  value,
  min,
  max,
  suffix = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
        <span className="font-mono font-semibold" style={{ color: 'var(--text-primary)' }}>
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-range w-full"
      />
    </div>
  );
}
