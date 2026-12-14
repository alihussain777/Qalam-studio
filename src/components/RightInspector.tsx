import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Clock,
  Keyboard,
  Mic,
  MicOff,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Type,
  Wand2,
} from 'lucide-react';
import type {
  AppSettings,
  EntranceAnimation,
  ExitAnimation,
  LoopAnimation,
  StudioMode,
  TextLayer,
  UrduFont,
} from '../types/studio';
import { t } from '../utils/i18n';
import { PHONETIC_KEY_MAP, convertRomanToUrdu } from '../utils/urduTools';
import { UrduKeyboard } from './UrduKeyboard';

interface RightInspectorProps {
  mode: StudioMode;
  duration: number;
  currentTime: number;
  layer: TextLayer | null;
  captionCount: number;
  applyCaptionStyleToAll: boolean;
  onToggleApplyCaptionStyleToAll: (val: boolean) => void;
  onSyncSelectedCaptionStyleToAll: () => void;
  fonts: UrduFont[];
  settings: AppSettings;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onUpdateLayer: (id: string, patch: Partial<TextLayer>, recordHistory?: boolean) => void;
  onSelectFont: (font: UrduFont) => void;
  onReplayAnim: () => void;
  onAddTextLayer: () => void;
  onOpenFontsTab: () => void;
}

type InspectorTab = 'text' | 'style' | 'animate' | 'timing';

const COLOR_SWATCHES = [
  '#ffffff',
  '#fbbf24',
  '#f59e0b',
  '#fde047',
  '#34d399',
  '#22d3ee',
  '#f43f5e',
  '#a78bfa',
  '#fb923c',
  '#111827',
];

const ENTRANCE_OPTIONS: { id: EntranceAnimation; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'rtl-wipe', label: 'Urdu Write →←' },
  { id: 'word-pop', label: 'Word Pop' },
  { id: 'fade', label: 'Fade In' },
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

const LOOP_OPTIONS: { id: LoopAnimation; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'karaoke', label: 'Karaoke Word' },
  { id: 'float', label: 'Soft Float' },
  { id: 'pulse', label: 'Heartbeat' },
  { id: 'glow-breathe', label: 'Glow Breathe' },
  { id: 'swing', label: 'Gentle Swing' },
  { id: 'glitch', label: 'RGB Glitch' },
];

const EXIT_OPTIONS: { id: ExitAnimation; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade Out' },
  { id: 'slide-down', label: 'Slide Down' },
  { id: 'slide-left', label: 'Slide Left' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'rtl-wipe', label: 'Urdu Wipe' },
];

export const RightInspector: React.FC<RightInspectorProps> = ({
  mode,
  duration,
  currentTime,
  layer,
  captionCount,
  applyCaptionStyleToAll,
  onToggleApplyCaptionStyleToAll,
  onSyncSelectedCaptionStyleToAll,
  fonts,
  settings,
  textareaRef,
  onUpdateLayer,
  onSelectFont,
  onReplayAnim,
  onAddTextLayer,
  onOpenFontsTab,
}) => {
  const [tab, setTab] = useState<InspectorTab>('text');
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [phoneticMode, setPhoneticMode] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  if (!layer) {
    return (
      <aside
        className="flex h-full w-64 shrink-0 flex-col items-center justify-center border-l p-6 text-center lg:w-72 xl:w-84"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-strong)' }}
        >
          <Type className="h-6 w-6" />
        </div>
        <p className="mb-4 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {t(settings.language, 'noLayerSelected')}
        </p>
        <button
          type="button"
          onClick={onAddTextLayer}
          className="flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition hover:brightness-110"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          <Plus className="h-4 w-4" />
          <span>{t(settings.language, 'addText')}</span>
        </button>
      </aside>
    );
  }

  const update = (patch: Partial<TextLayer>, recordHistory = false) =>
    onUpdateLayer(layer.id, patch, recordHistory);

  const handleInsertText = (snippet: string) => {
    const ta = textareaRef.current;
    if (!ta) {
      update({ text: layer.text + snippet }, true);
      return;
    }
    const start = ta.selectionStart ?? layer.text.length;
    const end = ta.selectionEnd ?? layer.text.length;
    const next = layer.text.slice(0, start) + snippet + layer.text.slice(end);
    update({ text: next }, true);
    requestAnimationFrame(() => {
      ta.focus();
      const pos = start + snippet.length;
      ta.setSelectionRange(pos, pos);
    });
  };

  const handleBackspace = () => {
    const ta = textareaRef.current;
    if (!ta) {
      update({ text: layer.text.slice(0, -1) }, true);
      return;
    }
    const start = ta.selectionStart ?? layer.text.length;
    const end = ta.selectionEnd ?? layer.text.length;
    if (start !== end) {
      const next = layer.text.slice(0, start) + layer.text.slice(end);
      update({ text: next }, true);
      requestAnimationFrame(() => ta.setSelectionRange(start, start));
    } else if (start > 0) {
      const next = layer.text.slice(0, start - 1) + layer.text.slice(end);
      update({ text: next }, true);
      requestAnimationFrame(() => ta.setSelectionRange(start - 1, start - 1));
    }
  };

  const handlePhoneticKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!phoneticMode || e.ctrlKey || e.metaKey || e.altKey) return;
    const mapped = PHONETIC_KEY_MAP[e.key];
    if (mapped) {
      e.preventDefault();
      handleInsertText(mapped);
    }
  };

  const toggleVoiceUrdu = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as Record<string, new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }>).SpeechRecognition ||
      (window as unknown as Record<string, new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }>).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceNotice('Voice dictation requires Chrome/Edge.');
      setTimeout(() => setVoiceNotice(null), 3000);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'ur-PK';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      if (last?.[0]?.transcript) {
        handleInsertText((layer.text ? ' ' : '') + last[0].transcript);
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      setVoiceNotice('Mic unavailable or permission denied.');
      setTimeout(() => setVoiceNotice(null), 3000);
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  return (
    <aside
      className="flex h-full w-64 shrink-0 flex-col border-l lg:w-72 xl:w-84"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Always-accessible Urdu Text Composer */}
      <div className="space-y-2 border-b p-3" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs font-bold">{t(settings.language, 'textContent')}</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => update({ text: convertRomanToUrdu(layer.text) }, true)}
              className="flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition hover:border-amber-400"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-strong)' }}
              title="Convert Roman Urdu text to Urdu script"
            >
              <Wand2 className="h-3 w-3" />
              <span>Roman→اردو</span>
            </button>

            <button
              type="button"
              onClick={() => setPhoneticMode((p) => !p)}
              className="rounded-md border px-2 py-0.5 text-[10px] font-semibold transition"
              style={{
                backgroundColor: phoneticMode ? 'var(--accent)' : 'transparent',
                color: phoneticMode ? 'var(--accent-ink)' : 'var(--text-secondary)',
                borderColor: phoneticMode ? 'var(--accent)' : 'var(--border-subtle)',
              }}
              title="Live Phonetic Urdu Typing (A=ا, B=ب, K=ک...)"
            >
              ا/A
            </button>

            <button
              type="button"
              onClick={() => setShowKeyboard((k) => !k)}
              className="rounded-md border p-1 transition"
              style={{
                backgroundColor: showKeyboard ? 'var(--accent-soft)' : 'transparent',
                color: showKeyboard ? 'var(--accent-strong)' : 'var(--text-secondary)',
                borderColor: showKeyboard ? 'var(--accent)' : 'var(--border-subtle)',
              }}
              title={t(settings.language, 'urduKeyboard')}
            >
              <Keyboard className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleVoiceUrdu}
              className={`rounded-md border p-1 transition ${isListening ? 'animate-pulse bg-rose-500/20 text-rose-400' : ''}`}
              style={{
                borderColor: isListening ? '#f43f5e' : 'var(--border-subtle)',
                color: isListening ? '#fb7185' : 'var(--text-secondary)',
              }}
              title="Urdu Voice Dictation (ur-PK)"
            >
              {isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <textarea
          ref={textareaRef}
          dir={layer.direction}
          rows={3}
          value={layer.text}
          onChange={(e) => update({ text: e.target.value }, false)}
          onBlur={() => update({ text: layer.text }, true)}
          onKeyDown={handlePhoneticKeyDown}
          placeholder="یہاں اردو لکھیں یا Roman Urdu ٹائپ کریں..."
          className="w-full resize-none rounded-xl border px-3 py-2 text-right text-lg outline-none focus:border-amber-500"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
            fontFamily: `"${layer.fontFamily}", "Mehr Nastaliq Web", serif`,
            lineHeight: 1.85,
          }}
        />

        {voiceNotice && <p className="text-[10px] text-amber-400">{voiceNotice}</p>}

        {showKeyboard && (
          <UrduKeyboard
            fontFamily={layer.fontFamily}
            onInsert={handleInsertText}
            onBackspace={handleBackspace}
            onClose={() => setShowKeyboard(false)}
          />
        )}
      </div>

      {/* Caption Style Scope Bar (All Captions vs This Only) */}
      {layer.kind === 'caption' && captionCount > 1 && (
        <div
          className="flex items-center justify-between gap-1.5 border-b px-3 py-1.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div
            className="flex rounded-full p-0.5"
            style={{ backgroundColor: 'var(--bg-panel)' }}
          >
            <button
              type="button"
              onClick={() => onToggleApplyCaptionStyleToAll(true)}
              className="rounded-full px-2 py-0.5 text-[10px] font-bold transition"
              style={{
                backgroundColor: applyCaptionStyleToAll ? 'var(--accent)' : 'transparent',
                color: applyCaptionStyleToAll ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              All Captions ({captionCount})
            </button>
            <button
              type="button"
              onClick={() => onToggleApplyCaptionStyleToAll(false)}
              className="rounded-full px-2 py-0.5 text-[10px] font-semibold transition"
              style={{
                backgroundColor: !applyCaptionStyleToAll ? 'var(--accent)' : 'transparent',
                color: !applyCaptionStyleToAll ? 'var(--accent-ink)' : 'var(--text-secondary)',
              }}
            >
              This Only
            </button>
          </div>
          {applyCaptionStyleToAll ? (
            <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Synced
            </span>
          ) : (
            <button
              type="button"
              onClick={onSyncSelectedCaptionStyleToAll}
              className="rounded-full px-2 py-0.5 text-[10px] font-bold transition hover:brightness-110"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-strong)',
              }}
            >
              Copy to All
            </button>
          )}
        </div>
      )}

      {/* Inspector Tabs */}
      <div
        className="grid grid-cols-4 border-b p-1.5 text-[11px] font-semibold"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {(
          [
            ['text', 'Text', <Type key="t" className="h-3.5 w-3.5" />],
            ['style', 'Style', <Palette key="s" className="h-3.5 w-3.5" />],
            ['animate', 'Animate', <Sparkles key="a" className="h-3.5 w-3.5" />],
            ['timing', 'Timing', <Clock key="c" className="h-3.5 w-3.5" />],
          ] as const
        ).map(([id, label, icon]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="flex items-center justify-center gap-1 rounded-lg py-1.5 transition"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                color: active ? 'var(--accent-strong)' : 'var(--text-secondary)',
              }}
            >
              {icon}
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Controls */}
      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {/* ==================== TEXT & TRANSFORM TAB ==================== */}
        {tab === 'text' && (
          <>
            {/* Quick Font Dropdown + Browse All 50+ */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Urdu Font ({fonts.length} available)
                </span>
                <button
                  type="button"
                  onClick={onOpenFontsTab}
                  className="text-[11px] font-semibold hover:underline"
                  style={{ color: 'var(--accent-strong)' }}
                >
                  Browse All →
                </button>
              </div>
              <select
                value={layer.fontFamily}
                onChange={(e) => {
                  const found = fonts.find((f) => f.family === e.target.value);
                  if (found) onSelectFont(found);
                }}
                className="w-full rounded-lg border px-2.5 py-2 text-xs font-medium outline-none focus:border-amber-500"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {fonts.map((f) => (
                  <option key={f.id} value={f.family}>
                    {f.name} — {f.urduName}
                  </option>
                ))}
              </select>
            </div>

            <Slider
              label="Font Size"
              value={layer.fontSize}
              min={16}
              max={200}
              suffix="px"
              onChange={(v) => update({ fontSize: v })}
              onCommit={() => update({ fontSize: layer.fontSize }, true)}
            />
            <Slider
              label="Line Height (Nastaliq spacing)"
              value={Number(layer.lineHeight.toFixed(2))}
              min={1.0}
              max={3.2}
              step={0.05}
              onChange={(v) => update({ lineHeight: v })}
              onCommit={() => update({ lineHeight: layer.lineHeight }, true)}
            />
            <Slider
              label="Word Spacing"
              value={layer.wordSpacing}
              min={-10}
              max={40}
              suffix="px"
              onChange={(v) => update({ wordSpacing: v })}
              onCommit={() => update({ wordSpacing: layer.wordSpacing }, true)}
            />
            <Slider
              label="Max Text Width"
              value={Math.round(layer.maxWidth * 100)}
              min={20}
              max={96}
              suffix="%"
              onChange={(v) => update({ maxWidth: v / 100 })}
              onCommit={() => update({ maxWidth: layer.maxWidth }, true)}
            />

            {/* Alignment + Bold / Italic / Direction */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Alignment & Weight
              </div>
              <div className="grid grid-cols-6 gap-1">
                {(
                  [
                    ['right', <AlignRight key="r" className="h-3.5 w-3.5" />],
                    ['center', <AlignCenter key="c" className="h-3.5 w-3.5" />],
                    ['left', <AlignLeft key="l" className="h-3.5 w-3.5" />],
                  ] as const
                ).map(([al, icon]) => (
                  <button
                    key={al}
                    type="button"
                    onClick={() => update({ align: al }, true)}
                    className="flex items-center justify-center rounded-lg border py-1.5"
                    style={{
                      backgroundColor: layer.align === al ? 'var(--accent-soft)' : 'var(--bg-input)',
                      borderColor: layer.align === al ? 'var(--accent)' : 'var(--border-subtle)',
                      color: layer.align === al ? 'var(--accent-strong)' : 'var(--text-secondary)',
                    }}
                    title={`Align ${al}`}
                  >
                    {icon}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => update({ fontWeight: layer.fontWeight >= 700 ? 400 : 700 }, true)}
                  className="rounded-lg border py-1.5 text-xs font-extrabold"
                  style={{
                    backgroundColor: layer.fontWeight >= 700 ? 'var(--accent-soft)' : 'var(--bg-input)',
                    borderColor: layer.fontWeight >= 700 ? 'var(--accent)' : 'var(--border-subtle)',
                    color: layer.fontWeight >= 700 ? 'var(--accent-strong)' : 'var(--text-secondary)',
                  }}
                  title="Bold"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() =>
                    update({ fontStyle: layer.fontStyle === 'italic' ? 'normal' : 'italic' }, true)
                  }
                  className="rounded-lg border py-1.5 text-xs italic"
                  style={{
                    backgroundColor: layer.fontStyle === 'italic' ? 'var(--accent-soft)' : 'var(--bg-input)',
                    borderColor: layer.fontStyle === 'italic' ? 'var(--accent)' : 'var(--border-subtle)',
                    color: layer.fontStyle === 'italic' ? 'var(--accent-strong)' : 'var(--text-secondary)',
                  }}
                  title="Italic"
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() => update({ direction: layer.direction === 'rtl' ? 'ltr' : 'rtl' }, true)}
                  className="rounded-lg border py-1.5 text-[10px] font-bold uppercase"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  title="Toggle RTL / LTR"
                >
                  {layer.direction}
                </button>
              </div>
            </div>

            {/* Position & Rotation */}
            <div
              className="space-y-2.5 rounded-xl border p-3"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">Position & Rotation</span>
                <button
                  type="button"
                  onClick={() => update({ x: 0.5, y: 0.5, rotation: 0, scaleX: 1, scaleY: 1 }, true)}
                  className="flex items-center gap-1 text-[10px] hover:underline"
                  style={{ color: 'var(--accent-strong)' }}
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>
              <Slider
                label="Rotation"
                value={layer.rotation}
                min={-180}
                max={180}
                suffix="°"
                onChange={(v) => update({ rotation: v })}
                onCommit={() => update({ rotation: layer.rotation }, true)}
              />
              <Slider
                label="Horizontal (X)"
                value={Math.round(layer.x * 100)}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => update({ x: v / 100 })}
                onCommit={() => update({ x: layer.x }, true)}
              />
              <Slider
                label="Vertical (Y)"
                value={Math.round(layer.y * 100)}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => update({ y: v / 100 })}
                onCommit={() => update({ y: layer.y }, true)}
              />
            </div>
          </>
        )}

        {/* ==================== COLOR, OPACITY, SHADOW, GLOW & BOX TAB ==================== */}
        {tab === 'style' && (
          <>
            {/* Solid vs Gradient Fill */}
            <SectionCard title="Color & Gradient Fill">
              <div className="grid grid-cols-2 gap-1.5">
                {(['solid', 'gradient'] as const).map((fm) => (
                  <button
                    key={fm}
                    type="button"
                    onClick={() => update({ fillMode: fm }, true)}
                    className="rounded-lg border py-1.5 text-xs font-semibold capitalize"
                    style={{
                      backgroundColor: layer.fillMode === fm ? 'var(--accent-soft)' : 'var(--bg-panel)',
                      borderColor: layer.fillMode === fm ? 'var(--accent)' : 'var(--border-subtle)',
                      color: layer.fillMode === fm ? 'var(--accent-strong)' : 'var(--text-secondary)',
                    }}
                  >
                    {fm}
                  </button>
                ))}
              </div>

              {layer.fillMode === 'solid' ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      Text Color
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={layer.color}
                        onChange={(e) => update({ color: e.target.value }, true)}
                        className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent"
                      />
                      <span className="font-mono text-[11px] uppercase">{layer.color}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw}
                        type="button"
                        onClick={() => update({ color: sw }, true)}
                        className="h-5 w-5 rounded-full border border-white/25 transition hover:scale-110"
                        style={{ backgroundColor: sw }}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <label className="flex flex-1 items-center gap-1.5 text-[11px]">
                      <input
                        type="color"
                        value={layer.gradientStart}
                        onChange={(e) => update({ gradientStart: e.target.value }, true)}
                        className="h-7 w-9 cursor-pointer rounded bg-transparent"
                      />
                      <span>Start</span>
                    </label>
                    <label className="flex flex-1 items-center gap-1.5 text-[11px]">
                      <input
                        type="color"
                        value={layer.gradientEnd}
                        onChange={(e) => update({ gradientEnd: e.target.value }, true)}
                        className="h-7 w-9 cursor-pointer rounded bg-transparent"
                      />
                      <span>End</span>
                    </label>
                  </div>
                  <Slider
                    label="Gradient Angle"
                    value={layer.gradientAngle}
                    min={0}
                    max={360}
                    suffix="°"
                    onChange={(v) => update({ gradientAngle: v })}
                    onCommit={() => update({ gradientAngle: layer.gradientAngle }, true)}
                  />
                </div>
              )}

              <Slider
                label="Opacity"
                value={Math.round(layer.opacity * 100)}
                min={5}
                max={100}
                suffix="%"
                onChange={(v) => update({ opacity: v / 100 })}
                onCommit={() => update({ opacity: layer.opacity }, true)}
              />
            </SectionCard>

            {/* Drop Shadow */}
            <ToggleSection
              title="Drop Shadow"
              enabled={layer.shadowEnabled}
              onToggle={(val) => update({ shadowEnabled: val }, true)}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span style={{ color: 'var(--text-secondary)' }}>Shadow Color</span>
                <input
                  type="color"
                  value={layer.shadowColor}
                  onChange={(e) => update({ shadowColor: e.target.value }, true)}
                  className="h-6 w-9 cursor-pointer bg-transparent"
                />
              </div>
              <Slider
                label="Blur"
                value={layer.shadowBlur}
                min={0}
                max={60}
                suffix="px"
                onChange={(v) => update({ shadowBlur: v })}
              />
              <Slider
                label="Offset X"
                value={layer.shadowOffsetX}
                min={-40}
                max={40}
                suffix="px"
                onChange={(v) => update({ shadowOffsetX: v })}
              />
              <Slider
                label="Offset Y"
                value={layer.shadowOffsetY}
                min={-40}
                max={40}
                suffix="px"
                onChange={(v) => update({ shadowOffsetY: v })}
              />
              <Slider
                label="Shadow Opacity"
                value={Math.round(layer.shadowOpacity * 100)}
                min={5}
                max={100}
                suffix="%"
                onChange={(v) => update({ shadowOpacity: v / 100 })}
              />
            </ToggleSection>

            {/* Outline / Stroke */}
            <ToggleSection
              title="Text Outline / Stroke"
              enabled={layer.strokeEnabled}
              onToggle={(val) => update({ strokeEnabled: val }, true)}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span style={{ color: 'var(--text-secondary)' }}>Stroke Color</span>
                <input
                  type="color"
                  value={layer.strokeColor}
                  onChange={(e) => update({ strokeColor: e.target.value }, true)}
                  className="h-6 w-9 cursor-pointer bg-transparent"
                />
              </div>
              <Slider
                label="Thickness"
                value={layer.strokeWidth}
                min={1}
                max={18}
                suffix="px"
                onChange={(v) => update({ strokeWidth: v })}
              />
            </ToggleSection>

            {/* Neon Glow */}
            <ToggleSection
              title="Neon Glow"
              enabled={layer.glowEnabled}
              onToggle={(val) => update({ glowEnabled: val }, true)}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span style={{ color: 'var(--text-secondary)' }}>Glow Color</span>
                <input
                  type="color"
                  value={layer.glowColor}
                  onChange={(e) => update({ glowColor: e.target.value }, true)}
                  className="h-6 w-9 cursor-pointer bg-transparent"
                />
              </div>
              <Slider
                label="Glow Intensity"
                value={layer.glowBlur}
                min={4}
                max={64}
                suffix="px"
                onChange={(v) => update({ glowBlur: v })}
              />
            </ToggleSection>

            {/* 3D Extrude */}
            <ToggleSection
              title="3D Extrude Depth"
              enabled={layer.extrudeEnabled}
              onToggle={(val) => update({ extrudeEnabled: val }, true)}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span style={{ color: 'var(--text-secondary)' }}>3D Depth Color</span>
                <input
                  type="color"
                  value={layer.extrudeColor}
                  onChange={(e) => update({ extrudeColor: e.target.value }, true)}
                  className="h-6 w-9 cursor-pointer bg-transparent"
                />
              </div>
              <Slider
                label="Depth"
                value={layer.extrudeDepth}
                min={1}
                max={20}
                suffix="px"
                onChange={(v) => update({ extrudeDepth: v })}
              />
            </ToggleSection>

            {/* Background Pill / Caption Box */}
            <ToggleSection
              title="Text Background Box"
              enabled={layer.bgEnabled}
              onToggle={(val) => update({ bgEnabled: val }, true)}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span style={{ color: 'var(--text-secondary)' }}>Box Color</span>
                <input
                  type="color"
                  value={layer.bgColor}
                  onChange={(e) => update({ bgColor: e.target.value }, true)}
                  className="h-6 w-9 cursor-pointer bg-transparent"
                />
              </div>
              <Slider
                label="Box Opacity"
                value={Math.round(layer.bgOpacity * 100)}
                min={5}
                max={100}
                suffix="%"
                onChange={(v) => update({ bgOpacity: v / 100 })}
              />
              <Slider
                label="Padding X"
                value={layer.bgPaddingX}
                min={4}
                max={80}
                suffix="px"
                onChange={(v) => update({ bgPaddingX: v })}
              />
              <Slider
                label="Padding Y"
                value={layer.bgPaddingY}
                min={4}
                max={50}
                suffix="px"
                onChange={(v) => update({ bgPaddingY: v })}
              />
              <Slider
                label="Corner Radius"
                value={layer.bgRadius}
                min={0}
                max={80}
                suffix="px"
                onChange={(v) => update({ bgRadius: v })}
              />
              <div className="flex items-center justify-between text-[11px]">
                <span style={{ color: 'var(--text-secondary)' }}>Border Color</span>
                <input
                  type="color"
                  value={layer.bgBorderColor}
                  onChange={(e) => update({ bgBorderColor: e.target.value }, true)}
                  className="h-6 w-9 cursor-pointer bg-transparent"
                />
              </div>
              <Slider
                label="Border Width"
                value={layer.bgBorderWidth}
                min={0}
                max={8}
                suffix="px"
                onChange={(v) => update({ bgBorderWidth: v })}
              />
            </ToggleSection>
          </>
        )}

        {/* ==================== REAL WORKING ANIMATIONS TAB ==================== */}
        {tab === 'animate' && (
          <>
            <button
              type="button"
              onClick={onReplayAnim}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition hover:brightness-110"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <Play className="h-3.5 w-3.5" />
              <span>Play Live Animation Preview</span>
            </button>

            <SectionCard title="Entrance Animation (آغاز)">
              <div className="grid grid-cols-2 gap-1.5">
                {ENTRANCE_OPTIONS.map((opt) => {
                  const active = layer.entrance === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        update({ entrance: opt.id }, true);
                        onReplayAnim();
                      }}
                      className="rounded-lg border px-2 py-1.5 text-[11px] font-medium transition"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-panel)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-strong)' : 'var(--text-primary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {layer.entrance !== 'none' && (
                <Slider
                  label="Entrance Duration"
                  value={Number(layer.entranceDuration.toFixed(2))}
                  min={0.2}
                  max={3.0}
                  step={0.1}
                  suffix="s"
                  onChange={(v) => update({ entranceDuration: v })}
                  onCommit={() => update({ entranceDuration: layer.entranceDuration }, true)}
                />
              )}
            </SectionCard>

            <SectionCard title="Continuous / Karaoke Loop">
              <div className="grid grid-cols-2 gap-1.5">
                {LOOP_OPTIONS.map((opt) => {
                  const active = layer.loop === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        update({ loop: opt.id }, true);
                        onReplayAnim();
                      }}
                      className="rounded-lg border px-2 py-1.5 text-[11px] font-medium transition"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-panel)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-strong)' : 'var(--text-primary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {layer.loop !== 'none' && (
                <Slider
                  label="Loop Speed"
                  value={Number(layer.loopSpeed.toFixed(1))}
                  min={0.4}
                  max={2.5}
                  step={0.1}
                  suffix="×"
                  onChange={(v) => update({ loopSpeed: v })}
                />
              )}
              {layer.loop === 'karaoke' && (
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: 'var(--text-secondary)' }}>Active Karaoke Word Color</span>
                  <input
                    type="color"
                    value={layer.karaokeActiveColor}
                    onChange={(e) => update({ karaokeActiveColor: e.target.value }, true)}
                    className="h-6 w-9 cursor-pointer bg-transparent"
                  />
                </div>
              )}
            </SectionCard>

            <SectionCard title="Exit Animation (اختتام — Video)">
              <div className="grid grid-cols-2 gap-1.5">
                {EXIT_OPTIONS.map((opt) => {
                  const active = layer.exit === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => update({ exit: opt.id }, true)}
                      className="rounded-lg border px-2 py-1.5 text-[11px] font-medium transition"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-panel)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-strong)' : 'var(--text-primary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {layer.exit !== 'none' && (
                <Slider
                  label="Exit Duration"
                  value={Number(layer.exitDuration.toFixed(2))}
                  min={0.2}
                  max={2.0}
                  step={0.1}
                  suffix="s"
                  onChange={(v) => update({ exitDuration: v })}
                />
              )}
            </SectionCard>
          </>
        )}

        {/* ==================== TIMING TAB ==================== */}
        {tab === 'timing' && (
          <SectionCard title="Layer Timeline Timing">
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {mode === 'video'
                ? 'Control exact seconds when this Urdu text or caption appears on your video.'
                : 'Timing applies in Video Mode and Animated Video Clip exports.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px]">
                <span style={{ color: 'var(--text-secondary)' }}>Start (sec)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={Math.max(0, layer.endTime - 0.2)}
                  value={layer.startTime}
                  onChange={(e) =>
                    update({ startTime: Math.max(0, Number(e.target.value)) }, true)
                  }
                  className="w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
                />
              </label>
              <label className="space-y-1 text-[11px]">
                <span style={{ color: 'var(--text-secondary)' }}>End (sec)</span>
                <input
                  type="number"
                  step={0.1}
                  min={layer.startTime + 0.2}
                  max={duration}
                  value={layer.endTime}
                  onChange={(e) =>
                    update(
                      { endTime: Math.min(duration, Math.max(layer.startTime + 0.2, Number(e.target.value))) },
                      true
                    )
                  }
                  className="w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  update({ startTime: Number(Math.min(currentTime, layer.endTime - 0.3).toFixed(2)) }, true)
                }
                className="rounded-lg border py-1.5 text-[11px] font-medium hover:bg-white/5"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Start = Now ({currentTime.toFixed(1)}s)
              </button>
              <button
                type="button"
                onClick={() =>
                  update({ endTime: Number(Math.max(currentTime, layer.startTime + 0.3).toFixed(2)) }, true)
                }
                className="rounded-lg border py-1.5 text-[11px] font-medium hover:bg-white/5"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                End = Now ({currentTime.toFixed(1)}s)
              </button>
            </div>

            <button
              type="button"
              onClick={() => update({ startTime: 0, endTime: duration }, true)}
              className="w-full rounded-lg border py-1.5 text-[11px] font-semibold"
              style={{
                borderColor: 'var(--accent)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-strong)',
              }}
            >
              Show Across Full Video (0s → {duration.toFixed(1)}s)
            </button>

            <div className="pt-2">
              <div className="mb-1 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Layer Type
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['text', 'caption'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => update({ kind: k }, true)}
                    className="rounded-lg border py-1.5 text-xs font-semibold capitalize"
                    style={{
                      backgroundColor: layer.kind === k ? 'var(--accent-soft)' : 'var(--bg-panel)',
                      borderColor: layer.kind === k ? 'var(--accent)' : 'var(--border-subtle)',
                      color: layer.kind === k ? 'var(--accent-strong)' : 'var(--text-secondary)',
                    }}
                  >
                    {k === 'caption' ? 'Video Caption' : 'Overlay Text'}
                  </button>
                ))}
              </div>
            </div>
          </SectionCard>
        )}
      </div>
    </aside>
  );
};

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      className="space-y-2.5 rounded-xl border p-3"
      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="text-xs font-bold">{title}</div>
      {children}
    </div>
  );
}

function ToggleSection({
  title,
  enabled,
  onToggle,
  children,
}: {
  title: string;
  enabled: boolean;
  onToggle: (val: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="rounded-xl border p-3"
      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold">{title}</span>
        <button
          type="button"
          onClick={() => onToggle(!enabled)}
          className={`relative h-5 w-9 rounded-full transition ${
            enabled ? 'bg-amber-500' : 'bg-slate-600/70'
          }`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${
              enabled ? 'left-4.5' : 'left-0.5'
            }`}
          />
        </button>
      </div>
      {enabled && <div className="mt-3 space-y-2.5 border-t pt-2.5" style={{ borderColor: 'var(--border-subtle)' }}>{children}</div>}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (val: number) => void;
  onCommit?: () => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
        <span className="font-mono font-semibold">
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
        onMouseUp={() => onCommit?.()}
        onTouchEnd={() => onCommit?.()}
        className="studio-range w-full"
      />
    </div>
  );
}
