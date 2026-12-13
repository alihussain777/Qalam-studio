import React, { useRef, useState } from 'react';
import {
  Download,
  Grid,
  Keyboard,
  Palette,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings, UILanguage, UITheme, UrduFont } from '../types/studio';

interface SettingsModalProps {
  settings: AppSettings;
  fonts: UrduFont[];
  customFonts: UrduFont[];
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUploadCustomFont: (file: File) => void;
  onDeleteCustomFont: (id: string) => void;
  onResetSavedProject: () => void;
  onClose: () => void;
}

type SettingsTab = 'general' | 'canvas' | 'export' | 'fonts' | 'shortcuts';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  fonts,
  customFonts,
  onUpdateSettings,
  onUploadCustomFont,
  onDeleteCustomFont,
  onResetSavedProject,
  onClose,
}) => {
  const [tab, setTab] = useState<SettingsTab>('general');
  const fontInputRef = useRef<HTMLInputElement>(null);

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'general', label: 'Appearance', icon: <Palette className="h-4 w-4 shrink-0" /> },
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
        className="flex h-[84dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl shadow-2xl pb-safe sm:h-[540px] sm:flex-row sm:rounded-3xl"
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
          {/* Swipeable Mobile Tabs */}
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

            {tab === 'shortcuts' && (
              <div className="space-y-2">
                {[
                  ['1-Finger Drag', 'Move Urdu text anywhere on canvas'],
                  ['2-Finger Pinch', 'Resize Urdu text smoothly on touchscreen'],
                  ['2-Finger Twist', 'Rotate Urdu text freely on touchscreen'],
                  ['Double-Tap Text', 'Jump directly into Urdu text editor'],
                  ['Space', 'Play / Pause preview (Desktop)'],
                  ['Ctrl+Z / Ctrl+Y', 'Undo / Redo (Desktop)'],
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
