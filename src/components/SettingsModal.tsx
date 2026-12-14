import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Grid,
  KeyRound,
  Keyboard,
  Loader2,
  Palette,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type { AIProvider, AppSettings, UILanguage, UITheme, UrduFont } from '../types/studio';
import { analyzeApiKeyAndDetectModels } from '../utils/autoCaptionEngine';

export type SettingsTab = 'general' | 'ai' | 'canvas' | 'export' | 'fonts' | 'shortcuts';

interface SettingsModalProps {
  settings: AppSettings;
  fonts: UrduFont[];
  customFonts: UrduFont[];
  initialTab?: SettingsTab;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUploadCustomFont: (file: File) => void;
  onDeleteCustomFont: (id: string) => void;
  onResetSavedProject: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  fonts,
  customFonts,
  initialTab = 'general',
  onUpdateSettings,
  onUploadCustomFont,
  onDeleteCustomFont,
  onResetSavedProject,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [showKey, setShowKey] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeStatus, setAnalyzeStatus] = useState('');
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [analyzeNote, setAnalyzeNote] = useState<string | null>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const activeProvider: AIProvider = settings.aiProvider || 'gemini';
  const activeKey =
    activeProvider === 'gemini' ? settings.geminiApiKey || '' : settings.groqApiKey || '';
  const activeModel =
    activeProvider === 'gemini' ? settings.geminiModel || '' : settings.groqModel || '';
  const activeModelLabel =
    activeProvider === 'gemini'
      ? settings.geminiModelLabel || settings.geminiModel || ''
      : settings.groqModelLabel || settings.groqModel || '';
  const detectedModels =
    activeProvider === 'gemini'
      ? settings.geminiDetectedModels || []
      : settings.groqDetectedModels || [];

  const handleAnalyzeKey = async () => {
    setAnalyzeError(null);
    setAnalyzeNote(null);
    if (!activeKey.trim()) {
      setAnalyzeError('Paste your API key first, then tap Analyze & Auto-Load.');
      return;
    }

    setAnalyzing(true);
    setAnalyzeStatus('Analyzing API key...');
    try {
      const result = await analyzeApiKeyAndDetectModels(activeProvider, activeKey, (msg) =>
        setAnalyzeStatus(msg)
      );
      if (activeProvider === 'gemini') {
        onUpdateSettings({
          aiProvider: 'gemini',
          geminiApiKey: activeKey.trim(),
          geminiModel: result.activeModel,
          geminiModelLabel: result.activeLabel,
          geminiDetectedModels: result.availableModels,
        });
      } else {
        onUpdateSettings({
          aiProvider: 'groq',
          groqApiKey: activeKey.trim(),
          groqModel: result.activeModel,
          groqModelLabel: result.activeLabel,
          groqDetectedModels: result.availableModels,
        });
      }
      setAnalyzeNote(result.note);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Could not verify API key.');
    } finally {
      setAnalyzing(false);
      setAnalyzeStatus('');
    }
  };

  const handleClearKey = () => {
    setAnalyzeError(null);
    setAnalyzeNote(null);
    if (activeProvider === 'gemini') {
      onUpdateSettings({
        geminiApiKey: '',
        geminiModel: '',
        geminiModelLabel: '',
        geminiDetectedModels: [],
      });
    } else {
      onUpdateSettings({
        groqApiKey: '',
        groqModel: '',
        groqModelLabel: '',
        groqDetectedModels: [],
      });
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'general', label: 'Appearance', icon: <Palette className="h-4 w-4 shrink-0" /> },
    { id: 'ai', label: 'AI & API', icon: <KeyRound className="h-4 w-4 shrink-0" /> },
    { id: 'canvas', label: 'Canvas', icon: <Grid className="h-4 w-4 shrink-0" /> },
    { id: 'export', label: 'Export', icon: <Download className="h-4 w-4 shrink-0" /> },
    { id: 'fonts', label: `Fonts (${customFonts.length})`, icon: <Type className="h-4 w-4 shrink-0" /> },
    { id: 'shortcuts', label: 'Controls', icon: <Keyboard className="h-4 w-4 shrink-0" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl shadow-2xl pb-safe sm:h-[560px] sm:flex-row sm:rounded-3xl"
        style={{
          backgroundColor: 'var(--bg-panel)',
          border: '1px solid var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        <input
          ref={fontInputRef}
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadCustomFont(f);
            e.target.value = '';
          }}
        />

        {/* Mobile Grab Handle + Header */}
        <div className="sm:hidden">
          <div className="flex justify-center pt-2.5">
            <div className="h-1 w-10 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
          </div>
          <div className="flex items-center justify-between px-4 pt-2 pb-2.5">
            <div className="flex items-center gap-2">
              <img src="/logo.png" alt="" className="h-6 w-6 object-contain" />
              <span className="text-[15px] font-semibold">Settings</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full"
              style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div
            className="flex gap-1.5 overflow-x-auto no-scrollbar px-4 pb-3"
            style={{ borderBottom: '1px solid var(--border-subtle)' }}
          >
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className="flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                    color: active ? 'var(--accent-ink)' : 'var(--text-secondary)',
                  }}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Desktop Left Nav */}
        <div
          className="hidden w-48 shrink-0 flex-col p-3 sm:flex"
          style={{
            borderRight: '1px solid var(--border-subtle)',
            backgroundColor: 'var(--bg-input)',
          }}
        >
          <div className="flex items-center gap-2 px-2.5 pt-1 pb-3 text-sm font-semibold">
            <img src="/logo.png" alt="" className="h-6 w-6 object-contain" />
            <span>Settings</span>
          </div>
          <div className="space-y-1">
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent-strong)' : 'var(--text-secondary)',
                  }}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Content */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div
            className="hidden items-center justify-between px-5 py-3.5 sm:flex"
            style={{ borderBottom: '1px solid var(--border-subtle)' }}
          >
            <h3 className="text-sm font-semibold">{tabs.find((x) => x.id === tab)?.label}</h3>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full transition hover:opacity-75"
              style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4 pb-8 text-xs sm:p-5">
            {/* ==================== TAB 1: APPEARANCE ==================== */}
            {tab === 'general' && (
              <>
                <SettingBlock title="Interface Language">
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['en', 'English', 'Clean studio'],
                        ['roman', 'Roman Urdu', 'Aasaan Urdu'],
                        ['ur', 'اردو', 'مکمل اردو'],
                      ] as [UILanguage, string, string][]
                    ).map(([id, title, sub]) => {
                      const active = settings.language === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onUpdateSettings({ language: id })}
                          className="rounded-2xl p-2.5 text-left transition active:scale-95"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                            boxShadow: active ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                          }}
                        >
                          <div className="font-semibold">{title}</div>
                          <div className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </SettingBlock>

                <SettingBlock title="Theme">
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['studio-dark', 'Obsidian', '#09090b', '#e5b85c'],
                        ['midnight-gold', 'Warm Gold', '#141210', '#deb154'],
                        ['clean-light', 'Daylight', '#ffffff', '#c58a1e'],
                      ] as [UITheme, string, string, string][]
                    ).map(([id, label, bg, acc]) => {
                      const active = settings.theme === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onUpdateSettings({ theme: id })}
                          className="flex items-center gap-2 rounded-2xl p-2.5 transition active:scale-95"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                            boxShadow: active ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                          }}
                        >
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-black/15"
                            style={{ backgroundColor: bg }}
                          >
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: acc }} />
                          </span>
                          <span className="truncate font-semibold">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </SettingBlock>

                <SettingBlock title="Default Urdu Font">
                  <select
                    value={settings.defaultFont}
                    onChange={(e) => onUpdateSettings({ defaultFont: e.target.value })}
                    className="h-10 w-full rounded-xl px-3 text-xs outline-none"
                    style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                  >
                    {fonts.map((f) => (
                      <option key={f.id} value={f.family}>
                        {f.name} — {f.urduName}
                      </option>
                    ))}
                  </select>
                </SettingBlock>

                <SettingBlock title="Font Sample Text">
                  <input
                    dir="rtl"
                    type="text"
                    value={settings.fontPreviewSample}
                    onChange={(e) => onUpdateSettings({ fontPreviewSample: e.target.value })}
                    className="h-11 w-full rounded-xl px-3 text-right text-base outline-none"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      fontFamily: '"Mehr Nastaliq Web", serif',
                    }}
                  />
                </SettingBlock>

                <ToggleRow
                  label="Auto-Save Locally"
                  desc="Remember your design & captions automatically"
                  checked={settings.autoSave}
                  onChange={(v) => onUpdateSettings({ autoSave: v })}
                />

                <button
                  type="button"
                  onClick={onResetSavedProject}
                  className="h-10 w-full rounded-xl text-xs font-semibold text-rose-500 transition active:scale-[0.98]"
                  style={{ backgroundColor: 'rgba(239, 68, 68, 0.12)' }}
                >
                  Reset Workspace to Fresh Template
                </button>
              </>
            )}

            {/* ==================== TAB 2: PROFESSIONAL AI & API KEY AUTO-DETECTOR ==================== */}
            {tab === 'ai' && (
              <div className="space-y-4">
                <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Connect a free <b>Google Gemini</b> or <b>Groq Whisper</b> API key for 1-tap Video Audio → Urdu Auto-Captions. Paste any key and tap <b>Analyze &amp; Auto-Load</b> — Qalam Studio automatically detects and loads the latest working model for your key.
                </p>

                {/* Provider Selector */}
                <SettingBlock title="AI Transcription Provider">
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['gemini', 'Google Gemini', 'Free AI Studio key'],
                        ['groq', 'Groq Whisper', 'Free fast Urdu audio'],
                      ] as const
                    ).map(([id, title, sub]) => {
                      const active = activeProvider === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onUpdateSettings({ aiProvider: id });
                            setAnalyzeError(null);
                            setAnalyzeNote(null);
                          }}
                          className="rounded-2xl p-3 text-left transition active:scale-[0.98]"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                            boxShadow: active ? 'inset 0 0 0 1.5px var(--accent)' : 'none',
                          }}
                        >
                          <div className="font-bold">{title}</div>
                          <div className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </SettingBlock>

                {/* API Key Field */}
                <SettingBlock
                  title={activeProvider === 'gemini' ? 'Google Gemini API Key' : 'Groq API Key'}
                >
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={activeKey}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (activeProvider === 'gemini') {
                            onUpdateSettings({ geminiApiKey: val });
                          } else {
                            onUpdateSettings({ groqApiKey: val });
                          }
                        }}
                        placeholder={
                          activeProvider === 'gemini'
                            ? 'Paste AIza... key from Google AI Studio'
                            : 'Paste gsk_... key from Groq Console'
                        }
                        className="h-11 w-full rounded-xl pr-10 pl-3 font-mono text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey((s) => !s)}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1"
                        style={{ color: 'var(--text-muted)' }}
                        title={showKey ? 'Hide key' : 'Show key'}
                      >
                        {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <a
                      href={
                        activeProvider === 'gemini'
                          ? 'https://aistudio.google.com/apikey'
                          : 'https://console.groq.com/keys'
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline"
                      style={{ color: 'var(--accent-strong)' }}
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>
                        {activeProvider === 'gemini'
                          ? 'Get Free Gemini Key (aistudio.google.com)'
                          : 'Get Free Groq Key (console.groq.com)'}
                      </span>
                    </a>

                    {activeKey && (
                      <button
                        type="button"
                        onClick={handleClearKey}
                        className="text-[11px] font-medium text-rose-400 hover:underline"
                      >
                        Remove Key
                      </button>
                    )}
                  </div>
                </SettingBlock>

                {/* Analyze & Auto-Load Button */}
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={handleAnalyzeKey}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold transition active:scale-[0.98] disabled:opacity-60"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{analyzeStatus || 'Analyzing key...'}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>Analyze Key &amp; Auto-Load Best Model</span>
                    </>
                  )}
                </button>

                {analyzeError && (
                  <div className="rounded-2xl bg-rose-500/15 p-3 text-[11px] font-medium text-rose-400">
                    {analyzeError}
                  </div>
                )}

                {/* Live Connected Active Model Display */}
                {activeModel && (
                  <div
                    className="space-y-2.5 rounded-2xl p-3.5"
                    style={{
                      backgroundColor: 'rgba(34, 197, 94, 0.1)',
                      border: '1px solid rgba(34, 197, 94, 0.35)',
                    }}
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-emerald-400">
                          Auto-Loaded Active Model
                        </div>
                        <div className="mt-0.5 text-sm font-bold">{activeModelLabel}</div>
                        <div
                          className="mt-0.5 font-mono text-[10px]"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          Model ID: {activeModel}
                        </div>
                        {analyzeNote && (
                          <div className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {analyzeNote}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Switch among all detected models on this key */}
                    {detectedModels.length > 1 && (
                      <div className="space-y-1 pt-1">
                        <label
                          className="text-[10px] font-semibold"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          All Detected Models on Your Key ({detectedModels.length})
                        </label>
                        <select
                          value={activeModel}
                          onChange={(e) => {
                            const picked = detectedModels.find((m) => m.id === e.target.value);
                            if (!picked) return;
                            if (activeProvider === 'gemini') {
                              onUpdateSettings({
                                geminiModel: picked.id,
                                geminiModelLabel: picked.label,
                              });
                            } else {
                              onUpdateSettings({
                                groqModel: picked.id,
                                groqModelLabel: picked.label,
                              });
                            }
                          }}
                          className="h-9 w-full rounded-xl px-2.5 text-xs outline-none"
                          style={{
                            backgroundColor: 'var(--bg-panel)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {detectedModels.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label} ({m.id})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                <div
                  className="rounded-2xl p-3 text-[11px] leading-relaxed"
                  style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)' }}
                >
                  Privacy: Keys are stored strictly in your own browser/phone local storage and sent directly to Google or Groq only when you generate captions.
                </div>
              </div>
            )}

            {/* ==================== TAB 3: CANVAS ==================== */}
            {tab === 'canvas' && (
              <>
                <ToggleRow
                  label="Magnetic Center Snap"
                  desc="Snap Urdu text to horizontal/vertical center while dragging"
                  checked={settings.snapToGuides}
                  onChange={(v) => onUpdateSettings({ snapToGuides: v })}
                />
                <ToggleRow
                  label="Composition Grid"
                  desc="Subtle 6×6 alignment grid on canvas preview"
                  checked={settings.showGrid}
                  onChange={(v) => onUpdateSettings({ showGrid: v })}
                />
                <ToggleRow
                  label="Reels / TikTok Safe Margins"
                  desc="Preview safe area so captions stay clear of social UI"
                  checked={settings.showSafeZones}
                  onChange={(v) => onUpdateSettings({ showSafeZones: v })}
                />
                <ToggleRow
                  label="Creator Watermark"
                  desc="Add subtle Urdu/brand mark on exported images & videos"
                  checked={settings.showWatermark}
                  onChange={(v) => onUpdateSettings({ showWatermark: v })}
                />
                {settings.showWatermark && (
                  <SettingBlock title="Watermark Text">
                    <input
                      dir="rtl"
                      type="text"
                      value={settings.watermarkText}
                      onChange={(e) => onUpdateSettings({ watermarkText: e.target.value })}
                      className="h-10 w-full rounded-xl px-3 text-right text-sm outline-none"
                      style={{ backgroundColor: 'var(--bg-surface)', fontFamily: '"Gulzar", serif' }}
                    />
                  </SettingBlock>
                )}
              </>
            )}

            {/* ==================== TAB 4: EXPORT ==================== */}
            {tab === 'export' && (
              <>
                <SettingBlock title="Image Format">
                  <div className="grid grid-cols-3 gap-2">
                    {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => onUpdateSettings({ exportImageFormat: fmt })}
                        className="h-10 rounded-xl font-semibold uppercase"
                        style={{
                          backgroundColor:
                            settings.exportImageFormat === fmt ? 'var(--accent)' : 'var(--bg-surface)',
                          color:
                            settings.exportImageFormat === fmt ? 'var(--accent-ink)' : 'var(--text-primary)',
                        }}
                      >
                        .{fmt}
                      </button>
                    ))}
                  </div>
                </SettingBlock>

                <SettingBlock title="Image Resolution">
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        [1, '1080p HD'],
                        [1.5, '1620p QHD'],
                        [2, '4K Ultra'],
                      ] as const
                    ).map(([sc, label]) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => onUpdateSettings({ exportImageScale: sc })}
                        className="h-10 rounded-xl font-semibold"
                        style={{
                          backgroundColor:
                            settings.exportImageScale === sc ? 'var(--accent)' : 'var(--bg-surface)',
                          color:
                            settings.exportImageScale === sc ? 'var(--accent-ink)' : 'var(--text-primary)',
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </SettingBlock>

                <SettingBlock title="Video Quality (Resolution)">
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        [360, '360p'],
                        [480, '480p'],
                        [720, '720p HD'],
                        [1080, '1080p'],
                      ] as const
                    ).map(([res, label]) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => onUpdateSettings({ exportVideoResolution: res })}
                        className="h-10 rounded-xl text-xs font-semibold"
                        style={{
                          backgroundColor:
                            (settings.exportVideoResolution || 720) === res
                              ? 'var(--accent)'
                              : 'var(--bg-surface)',
                          color:
                            (settings.exportVideoResolution || 720) === res
                              ? 'var(--accent-ink)'
                              : 'var(--text-primary)',
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </SettingBlock>

                <SettingBlock title="Video Frame Rate">
                  <div className="grid grid-cols-3 gap-2">
                    {([24, 30, 60] as const).map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() => onUpdateSettings({ exportVideoFps: fps })}
                        className="h-10 rounded-xl font-semibold"
                        style={{
                          backgroundColor:
                            settings.exportVideoFps === fps ? 'var(--accent)' : 'var(--bg-surface)',
                          color:
                            settings.exportVideoFps === fps ? 'var(--accent-ink)' : 'var(--text-primary)',
                        }}
                      >
                        {fps} FPS
                      </button>
                    ))}
                  </div>
                </SettingBlock>

                <SettingBlock title="Video Bitrate">
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        [4, '4 Mbps'],
                        [8, '8 Mbps'],
                        [14, '14 Mbps'],
                      ] as const
                    ).map(([mbps, label]) => (
                      <button
                        key={mbps}
                        type="button"
                        onClick={() => onUpdateSettings({ exportVideoBitrateMbps: mbps })}
                        className="h-10 rounded-xl font-semibold"
                        style={{
                          backgroundColor:
                            settings.exportVideoBitrateMbps === mbps ? 'var(--accent)' : 'var(--bg-surface)',
                          color:
                            settings.exportVideoBitrateMbps === mbps ? 'var(--accent-ink)' : 'var(--text-primary)',
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </SettingBlock>

                <SettingBlock title={`Animated Clip Length: ${settings.imageAnimDuration}s`}>
                  <input
                    type="range"
                    min={3}
                    max={15}
                    value={settings.imageAnimDuration}
                    onChange={(e) => onUpdateSettings({ imageAnimDuration: Number(e.target.value) })}
                    className="studio-range w-full"
                  />
                </SettingBlock>
              </>
            )}

            {/* ==================== TAB 5: CUSTOM FONTS ==================== */}
            {tab === 'fonts' && (
              <div className="space-y-3.5">
                <p style={{ color: 'var(--text-secondary)' }}>
                  50 authentic Urdu fonts are already built in. Add any `.ttf`, `.otf`, or `.woff2` font file from your phone or PC to keep it saved permanently.
                </p>
                <button
                  type="button"
                  onClick={() => fontInputRef.current?.click()}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-xs font-semibold transition active:scale-[0.98]"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                >
                  <Upload className="h-4 w-4" />
                  <span>Install Custom Urdu Font</span>
                </button>

                {customFonts.length === 0 ? (
                  <div
                    className="rounded-2xl p-4 text-center"
                    style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)' }}
                  >
                    No custom fonts added yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {customFonts.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between rounded-2xl px-3.5 py-2.5"
                        style={{ backgroundColor: 'var(--bg-surface)' }}
                      >
                        <div>
                          <div className="font-semibold">{f.name}</div>
                          <div dir="rtl" className="text-base" style={{ fontFamily: `"${f.family}", serif` }}>
                            {settings.fontPreviewSample}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteCustomFont(f.id)}
                          className="rounded-xl p-2 text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ==================== TAB 6: CONTROLS ==================== */}
            {tab === 'shortcuts' && (
              <div className="space-y-2">
                {[
                  ['1-Finger Drag', 'Move Urdu text anywhere on canvas'],
                  ['2-Finger Pinch', 'Resize Urdu text smoothly on touchscreen'],
                  ['2-Finger Twist', 'Rotate Urdu text freely on touchscreen'],
                  ['Drag Up to Top Bar', 'Delete dragged text without blocking 9:16 canvas'],
                  ['Press & Hold Text', 'Open quick Edit / Style / Copy / Lock / Delete menu'],
                  ['Space', 'Play / Pause preview (Desktop)'],
                ].map(([key, desc]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>{desc}</span>
                    <span
                      className="shrink-0 rounded-lg px-2 py-1 font-mono text-[10px] font-semibold"
                      style={{ backgroundColor: 'var(--bg-panel)' }}
                    >
                      {key}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

function SettingBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-semibold">{title}</div>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  desc,
  checked,
  onChange,
}: {
  label: string;
  desc: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-4 rounded-2xl p-3.5"
      style={{ backgroundColor: 'var(--bg-surface)' }}
    >
      <div>
        <div className="font-semibold">{label}</div>
        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {desc}
        </div>
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className="relative h-6 w-11 shrink-0 rounded-full transition"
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
