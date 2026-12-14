import { COLOR_FILTER_PRESETS } from '../data/presets';
import type {
  AppSettings,
  BackgroundConfig,
  ColorFilterPreset,
  LayerBounds,
  SnapGuide,
  StudioMode,
  TextLayer,
} from '../types/studio';

export interface RenderFrameOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  mode: StudioMode;
  time: number;
  isPlaying: boolean;
  background: BackgroundConfig;
  layers: TextLayer[];
  bgImage: HTMLImageElement | null;
  bgVideo: HTMLVideoElement | null;
  selectedLayerId: string | null;
  settings: AppSettings;
  snapGuides?: SnapGuide[];
  isExport?: boolean;
  /** When true (e.g. static HD image export), renders all visible layers at 100% resting state instead of t=0 entrance fade */
  freezeAnimations?: boolean;
}

export interface RenderFrameResult {
  bounds: LayerBounds[];
}

/* ---------------- Easing Helpers ---------------- */
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeOutBounce = (x: number) => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
};

const rgbaCache = new Map<string, string>();
function hexToRgba(hex: string, alpha: number): string {
  const aKey = Math.round(clamp01(alpha) * 1000);
  const cacheKey = `${hex}|${aKey}`;
  const hit = rgbaCache.get(cacheKey);
  if (hit) return hit;

  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const out = `rgba(${r}, ${g}, ${b}, ${aKey / 1000})`;
  if (rgbaCache.size > 256) rgbaCache.clear();
  rgbaCache.set(cacheKey, out);
  return out;
}

/* ---------------- Mobile GPU Performance Caches ---------------- */
let bgCacheCanvas: HTMLCanvasElement | null = null;
let bgCacheKey = '';
let bgCacheImageRef: HTMLImageElement | null = null;

interface CachedTextLayout {
  lines: string[];
  lineWidths: number[];
  maxLineWidth: number;
  totalWordCount: number;
}

const textLayoutCache = new Map<string, CachedTextLayout>();

/** Call when a new Urdu font finishes loading so HarfBuzz metrics recompute cleanly. */
export function clearRendererTextCache(): void {
  textLayoutCache.clear();
}

function getCachedUrduLayout(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthPx: number,
  fontKey: string
): CachedTextLayout {
  const key = `${fontKey}|${Math.round(maxWidthPx)}|${text}`;
  const hit = textLayoutCache.get(key);
  if (hit) return hit;

  const lines = wrapUrduLines(ctx, text, maxWidthPx);
  const lineWidths = lines.map((l) => ctx.measureText(l).width);
  const maxLineWidth = lineWidths.length > 0 ? Math.max(...lineWidths) : 0;
  const totalWordCount = lines.reduce(
    (sum, l) => sum + l.split(/\s+/).filter(Boolean).length,
    0
  );

  const entry: CachedTextLayout = { lines, lineWidths, maxLineWidth, totalWordCount };
  if (textLayoutCache.size > 220) {
    // Evict oldest half cleanly
    let count = 0;
    for (const k of textLayoutCache.keys()) {
      textLayoutCache.delete(k);
      if (++count >= 110) break;
    }
  }
  textLayoutCache.set(key, entry);
  return entry;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/* ---------------- Animated Demo Background Scenes ---------------- */
function drawDemoVideoScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: BackgroundConfig['demoScene'],
  time: number
) {
  const palettes = {
    'midnight-aurora': ['#040712', '#121836', '#2a1647', '#f59e0b', '#38bdf8'],
    'golden-dust': ['#0d0905', '#271708', '#45240b', '#fbbf24', '#f97316'],
    'emerald-waves': ['#021b17', '#053a30', '#0a2540', '#10b981', '#2dd4bf'],
    'crimson-cinema': ['#12050b', '#36091b', '#1b0d29', '#f43f5e', '#fb923c'],
  };
  const [c0, c1, c2, glowA, glowB] = palettes[scene] || palettes['midnight-aurora'];

  const grad = ctx.createLinearGradient(
    0,
    0,
    w * (0.5 + 0.35 * Math.cos(time * 0.35)),
    h
  );
  grad.addColorStop(0, c0);
  grad.addColorStop(0.55, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Flowing aurora orbs (3 lush orbs for smooth 60fps mobile GPU compositing)
  for (let i = 0; i < 3; i++) {
    const ox = w * (0.5 + 0.38 * Math.sin(time * (0.35 + i * 0.11) + i * 1.9));
    const oy = h * (0.45 + 0.32 * Math.cos(time * (0.28 + i * 0.09) + i * 2.3));
    const radius = Math.min(w, h) * (0.38 + 0.08 * Math.sin(time * 0.7 + i));
    const orb = ctx.createRadialGradient(ox, oy, 0, ox, oy, radius);
    orb.addColorStop(0, hexToRgba(i % 2 === 0 ? glowA : glowB, 0.24));
    orb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb;
    ctx.fillRect(0, 0, w, h);
  }

  // Drifting golden/stardust particles
  ctx.save();
  for (let i = 0; i < 26; i++) {
    const seed = (i + 1) * 97.31;
    const px = ((Math.sin(seed) * 0.5 + 0.5) * w + time * (16 + (i % 5) * 9)) % w;
    const py = (((Math.cos(seed * 1.3) * 0.5 + 0.5) * h - time * (12 + (i % 7) * 6)) % h + h) % h;
    const size = (1.5 + (i % 4) * 1.1) * (Math.min(w, h) / 1080);
    const twinkle = 0.25 + 0.55 * Math.abs(Math.sin(time * 1.4 + seed));
    ctx.fillStyle = hexToRgba(i % 3 === 0 ? glowA : '#ffffff', twinkle);
    ctx.beginPath();
    ctx.arc(px, py, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle flowing horizon wave lines
  ctx.save();
  ctx.strokeStyle = hexToRgba(glowA, 0.12);
  ctx.lineWidth = Math.max(1.5, w * 0.0018);
  const waveStep = Math.max(24, w / 32);
  for (let wIdx = 0; wIdx < 3; wIdx++) {
    ctx.beginPath();
    const baseY = h * (0.62 + wIdx * 0.09);
    for (let x = 0; x <= w; x += waveStep) {
      const y =
        baseY +
        Math.sin((x / w) * Math.PI * 3 + time * (0.9 + wIdx * 0.25) + wIdx) * (h * 0.032);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------------- Static Background Patterns ---------------- */
function drawPatternOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pattern: BackgroundConfig['pattern'],
  time: number
) {
  if (pattern === 'none') return;
  ctx.save();

  if (pattern === 'islamic-grid') {
    const step = Math.max(64, Math.min(w, h) / 10);
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.065)';
    ctx.lineWidth = Math.max(1, w / 900);
    for (let x = 0; x <= w + step; x += step) {
      for (let y = 0; y <= h + step; y += step) {
        ctx.beginPath();
        ctx.moveTo(x, y - step * 0.35);
        ctx.lineTo(x + step * 0.35, y);
        ctx.lineTo(x, y + step * 0.35);
        ctx.lineTo(x - step * 0.35, y);
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else if (pattern === 'stars') {
    for (let i = 0; i < 65; i++) {
      const s = (i + 1) * 137.5;
      const sx = ((Math.sin(s) * 43758.5453) % 1 + 1) % 1 * w;
      const sy = ((Math.cos(s * 1.7) * 23421.631) % 1 + 1) % 1 * h;
      const r = (1.1 + (i % 3) * 0.9) * (Math.min(w, h) / 1080);
      const alpha = 0.22 + 0.48 * Math.abs(Math.sin(time * 1.1 + s));
      ctx.fillStyle = `rgba(255, 245, 215, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'aurora') {
    const g1 = ctx.createRadialGradient(w * 0.22, h * 0.25, 0, w * 0.22, h * 0.25, w * 0.55);
    g1.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(w * 0.82, h * 0.78, 0, w * 0.82, h * 0.78, w * 0.52);
    g2.addColorStop(0, 'rgba(99, 102, 241, 0.16)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);
  } else if (pattern === 'vignette-paper') {
    // Subtle organic paper speckles + double ornamental inner border
    ctx.strokeStyle = 'rgba(120, 82, 42, 0.24)';
    ctx.lineWidth = Math.max(2, w * 0.0025);
    const m = Math.min(w, h) * 0.045;
    ctx.strokeRect(m, m, w - m * 2, h - m * 2);
    ctx.lineWidth = Math.max(1, w * 0.0012);
    const m2 = m + Math.min(w, h) * 0.012;
    ctx.strokeRect(m2, m2, w - m2 * 2, h - m2 * 2);
  }

  ctx.restore();
}

const FILTER_MAP = new Map<string, ColorFilterPreset>(
  COLOR_FILTER_PRESETS.map((f) => [f.id, f])
);

function buildBackgroundFilter(bg: BackgroundConfig, w: number): {
  filterStr: string;
  tintColor?: string;
  tintOpacity: number;
} {
  const preset = bg.filterPreset && bg.filterPreset !== 'none' ? FILTER_MAP.get(bg.filterPreset) : undefined;
  const k = clamp01(bg.filterIntensity ?? 1);

  const lerp1 = (target: number) => 1 + (target - 1) * k;
  const lerp0 = (target: number) => target * k;

  const brightness = (bg.brightness ?? 1) * (preset ? lerp1(preset.brightness) : 1);
  const contrast = (bg.contrast ?? 1) * (preset ? lerp1(preset.contrast) : 1);
  const saturate = (bg.saturation ?? 1) * (preset ? lerp1(preset.saturate) : 1);
  const sepia = preset ? lerp0(preset.sepia) : 0;
  const grayscale = preset ? lerp0(preset.grayscale) : 0;
  const hueRotate = preset ? lerp0(preset.hueRotate) : 0;
  const blur = bg.blur ?? 0;

  const parts: string[] = [];
  if (Math.abs(brightness - 1) > 0.01) parts.push(`brightness(${brightness.toFixed(3)})`);
  if (Math.abs(contrast - 1) > 0.01) parts.push(`contrast(${contrast.toFixed(3)})`);
  if (Math.abs(saturate - 1) > 0.01) parts.push(`saturate(${saturate.toFixed(3)})`);
  if (sepia > 0.01) parts.push(`sepia(${sepia.toFixed(3)})`);
  if (grayscale > 0.01) parts.push(`grayscale(${grayscale.toFixed(3)})`);
  if (Math.abs(hueRotate) > 0.3) parts.push(`hue-rotate(${hueRotate.toFixed(1)}deg)`);
  if (blur > 0.1) parts.push(`blur(${(blur * (w / 1080)).toFixed(2)}px)`);

  return {
    filterStr: parts.length > 0 ? parts.join(' ') : 'none',
    tintColor: preset?.tintColor,
    tintOpacity: preset?.tintOpacity ? preset.tintOpacity * k : 0,
  };
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bg: BackgroundConfig,
  bgImage: HTMLImageElement | null,
  bgVideo: HTMLVideoElement | null,
  time: number
) {
  ctx.save();

  const { filterStr, tintColor, tintOpacity } = buildBackgroundFilter(bg, w);
  const needsFilter = filterStr !== 'none';

  if (bg.type === 'video') {
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, w, h);
    if (bgVideo && bgVideo.readyState >= 2) {
      if (needsFilter) ctx.filter = filterStr;
      const vw = bgVideo.videoWidth || w;
      const vh = bgVideo.videoHeight || h;
      const scale =
        bg.imageFit === 'contain'
          ? Math.min(w / vw, h / vh)
          : Math.max(w / vw, h / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      ctx.drawImage(bgVideo, (w - dw) / 2, (h - dh) / 2, dw, dh);
      if (needsFilter) ctx.filter = 'none';
    }
  } else if (bg.type === 'demo-video') {
    if (needsFilter) ctx.filter = filterStr;
    drawDemoVideoScene(ctx, w, h, bg.demoScene, time);
    if (needsFilter) ctx.filter = 'none';
  } else if (bg.type === 'image' && bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
    if (needsFilter) ctx.filter = filterStr;
    const iw = bgImage.naturalWidth;
    const ih = bgImage.naturalHeight;
    const scale =
      bg.imageFit === 'contain'
        ? Math.min(w / iw, h / ih)
        : Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bgImage, (w - dw) / 2, (h - dh) / 2, dw, dh);
    if (needsFilter) ctx.filter = 'none';
  } else if (bg.type === 'solid') {
    if (needsFilter) ctx.filter = filterStr;
    ctx.fillStyle = bg.solidColor;
    ctx.fillRect(0, 0, w, h);
    drawPatternOverlay(ctx, w, h, bg.pattern, time);
    if (needsFilter) ctx.filter = 'none';
  } else {
    if (needsFilter) ctx.filter = filterStr;
    const rad = ((bg.gradientAngle - 90) * Math.PI) / 180;
    const x0 = w / 2 - (Math.cos(rad) * w) / 2;
    const y0 = h / 2 - (Math.sin(rad) * h) / 2;
    const x1 = w / 2 + (Math.cos(rad) * w) / 2;
    const y1 = h / 2 + (Math.sin(rad) * h) / 2;
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, bg.gradientStart);
    if (bg.gradientMid) grad.addColorStop(0.5, bg.gradientMid);
    grad.addColorStop(1, bg.gradientEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    drawPatternOverlay(ctx, w, h, bg.pattern, time);
    if (needsFilter) ctx.filter = 'none';
  }

  // Cinematic filter color-grade wash
  if (tintColor && tintOpacity > 0.005) {
    ctx.fillStyle = hexToRgba(tintColor, tintOpacity);
    ctx.fillRect(0, 0, w, h);
  }

  // Tint overlay
  if (bg.overlayOpacity > 0.005) {
    ctx.fillStyle = hexToRgba(bg.overlayColor, bg.overlayOpacity);
    ctx.fillRect(0, 0, w, h);
  }

  // Soft cinematic vignette
  if (bg.vignette > 0.01) {
    const vGrad = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.25,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.78
    );
    vGrad.addColorStop(0, 'rgba(0,0,0,0)');
    vGrad.addColorStop(1, `rgba(0,0,0,${clamp01(bg.vignette * 0.85)})`);
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}

/* ---------------- Text Wrapping (Preserves RTL Urdu Ligatures) ---------------- */
function wrapUrduLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthPx: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidthPx) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  return lines.length > 0 ? lines : [' '];
}

/* ---------------- Animation Kinematics ---------------- */
interface AnimTransform {
  alpha: number;
  dx: number;
  dy: number;
  scaleX: number;
  scaleY: number;
  rotOffsetDeg: number;
  blurPx: number;
  rtlClipProgress: number; // 1 = fully visible, 0..1 opens right-to-left
  visibleWordRatio: number; // 1 = all words visible
  karaokeProgress: number; // -1 = inactive, 0..1 across duration
  glowBoost: number;
  glitchX: number;
}

function computeAnimation(
  layer: TextLayer,
  time: number,
  mode: StudioMode,
  isPlaying: boolean,
  isExport: boolean,
  freezeAnimations: boolean,
  scaleUnit: number
): AnimTransform {
  const base: AnimTransform = {
    alpha: 1,
    dx: 0,
    dy: 0,
    scaleX: 1,
    scaleY: 1,
    rotOffsetDeg: 0,
    blurPx: 0,
    rtlClipProgress: 1,
    visibleWordRatio: 1,
    karaokeProgress: -1,
    glowBoost: 0,
    glitchX: 0,
  };

  // Static HD image export OR paused editor view: show full resting text at 100% visibility!
  if (freezeAnimations || (!isPlaying && !isExport)) {
    return base;
  }

  const start = mode === 'image' ? 0 : layer.startTime;
  const end = mode === 'image' ? 999 : layer.endTime;
  const elapsed = Math.max(0, time - start);
  const remaining = Math.max(0, end - time);
  const dur = Math.max(0.2, end - start);

  // Entrance phase
  const entDur = Math.max(0.15, layer.entranceDuration);
  const entT = clamp01(elapsed / entDur);

  if (layer.entrance !== 'none' && entT < 1) {
    const e = easeOutCubic(entT);
    switch (layer.entrance) {
      case 'fade':
        base.alpha *= e;
        break;
      case 'rtl-wipe':
        base.rtlClipProgress = e;
        base.alpha *= clamp01(entT * 4);
        break;
      case 'word-pop':
        base.visibleWordRatio = entT;
        base.scaleX *= 0.94 + 0.06 * e;
        base.scaleY *= 0.94 + 0.06 * e;
        break;
      case 'slide-up':
        base.dy += (1 - e) * 75 * scaleUnit;
        base.alpha *= e;
        break;
      case 'slide-down':
        base.dy -= (1 - e) * 75 * scaleUnit;
        base.alpha *= e;
        break;
      case 'slide-right':
        base.dx -= (1 - e) * 110 * scaleUnit;
        base.alpha *= e;
        break;
      case 'slide-left':
        base.dx += (1 - e) * 110 * scaleUnit;
        base.alpha *= e;
        break;
      case 'zoom-in': {
        const s = 0.35 + 0.65 * easeOutBack(entT);
        base.scaleX *= s;
        base.scaleY *= s;
        base.alpha *= clamp01(entT * 2);
        break;
      }
      case 'zoom-out': {
        const s = 1.65 - 0.65 * e;
        base.scaleX *= s;
        base.scaleY *= s;
        base.alpha *= e;
        break;
      }
      case 'bounce': {
        const b = easeOutBounce(entT);
        base.dy -= (1 - b) * 120 * scaleUnit;
        base.alpha *= clamp01(entT * 3);
        break;
      }
      case 'drop-in': {
        const s = 1.35 - 0.35 * easeOutBounce(entT);
        base.scaleX *= s;
        base.scaleY *= s;
        base.dy -= (1 - e) * 90 * scaleUnit;
        base.alpha *= clamp01(entT * 2.5);
        break;
      }
      case 'blur-in':
        base.blurPx = (1 - e) * 18 * scaleUnit;
        base.alpha *= e;
        base.scaleX *= 1.08 - 0.08 * e;
        base.scaleY *= 1.08 - 0.08 * e;
        break;
    }
  }

  // Loop phase
  const spd = layer.loopSpeed || 1;
  switch (layer.loop) {
    case 'float':
      base.dy += Math.sin(elapsed * 2.4 * spd) * 12 * scaleUnit;
      break;
    case 'pulse': {
      const p = 1 + Math.sin(elapsed * 3.4 * spd) * 0.055;
      base.scaleX *= p;
      base.scaleY *= p;
      break;
    }
    case 'glow-breathe':
      base.glowBoost = (Math.sin(elapsed * 3.0 * spd) * 0.5 + 0.5) * 26 * scaleUnit;
      break;
    case 'swing':
      base.rotOffsetDeg += Math.sin(elapsed * 2.6 * spd) * 4.5;
      break;
    case 'glitch': {
      const gate = Math.sin(elapsed * 11 * spd);
      if (gate > 0.86) {
        base.glitchX = Math.sin(elapsed * 85) * 10 * scaleUnit;
      }
      break;
    }
    case 'karaoke': {
      const kDur = mode === 'image' ? Math.max(2.5, 4.5 / spd) : dur;
      base.karaokeProgress = clamp01((elapsed % kDur) / kDur);
      break;
    }
    case 'none':
    default:
      break;
  }

  // Exit phase (video mode only)
  if (mode === 'video' && layer.exit !== 'none') {
    const exDur = Math.max(0.15, layer.exitDuration);
    if (remaining < exDur) {
      const exT = clamp01(1 - remaining / exDur); // 0 -> 1 leaving
      const e = easeOutCubic(exT);
      switch (layer.exit) {
        case 'fade':
          base.alpha *= 1 - e;
          break;
        case 'slide-down':
          base.dy += e * 70 * scaleUnit;
          base.alpha *= 1 - e;
          break;
        case 'slide-left':
          base.dx -= e * 100 * scaleUnit;
          base.alpha *= 1 - e;
          break;
        case 'zoom-out':
          base.scaleX *= 1 - e * 0.4;
          base.scaleY *= 1 - e * 0.4;
          base.alpha *= 1 - e;
          break;
        case 'rtl-wipe':
          base.rtlClipProgress = Math.min(base.rtlClipProgress, 1 - e);
          break;
      }
    }
  }

  return base;
}

/* ---------------- Main Frame Renderer ---------------- */
export function renderStudioFrame(opts: RenderFrameOptions): RenderFrameResult {
  const {
    ctx,
    width,
    height,
    mode,
    time,
    isPlaying,
    background,
    layers,
    bgImage,
    bgVideo,
    selectedLayerId,
    settings,
    snapGuides,
    isExport = false,
    freezeAnimations = false,
  } = opts;

  const scaleUnit = Math.min(width, height) / 1080;
  const bounds: LayerBounds[] = [];

  ctx.clearRect(0, 0, width, height);

  // 1. Background (use fast GPU offscreen cache for static photos/gradients/patterns during live editing!)
  const canUseBgCache =
    !isExport &&
    typeof document !== 'undefined' &&
    background.type !== 'video' &&
    background.type !== 'demo-video' &&
    !(background.pattern === 'stars' && isPlaying);

  if (canUseBgCache) {
    const nextBgKey = [
      width,
      height,
      background.type,
      background.solidColor,
      background.gradientStart,
      background.gradientMid || '',
      background.gradientEnd,
      background.gradientAngle,
      background.pattern,
      background.imageUrl || '',
      background.imageFit,
      background.filterPreset || 'none',
      background.filterIntensity ?? 1,
      background.saturation ?? 1,
      background.brightness,
      background.contrast,
      background.blur,
      background.overlayColor,
      background.overlayOpacity,
      background.vignette,
      bgImage && bgImage.complete ? `${bgImage.naturalWidth}x${bgImage.naturalHeight}` : '0',
    ].join('|');

    if (!bgCacheCanvas) {
      bgCacheCanvas = document.createElement('canvas');
    }
    if (
      bgCacheKey !== nextBgKey ||
      bgCacheImageRef !== bgImage ||
      bgCacheCanvas.width !== width ||
      bgCacheCanvas.height !== height
    ) {
      bgCacheCanvas.width = width;
      bgCacheCanvas.height = height;
      const cacheCtx = bgCacheCanvas.getContext('2d', { alpha: false });
      if (cacheCtx) {
        drawBackground(cacheCtx, width, height, background, bgImage, null, time);
      }
      bgCacheKey = nextBgKey;
      bgCacheImageRef = bgImage;
    }
    ctx.drawImage(bgCacheCanvas, 0, 0);
  } else {
    drawBackground(ctx, width, height, background, bgImage, bgVideo, time);
  }

  // 2. Editor Grid & Safe Zones (never drawn in export)
  if (!isExport) {
    if (settings.showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = Math.max(1, scaleUnit);
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo((width / 6) * i, 0);
        ctx.lineTo((width / 6) * i, height);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, (height / 6) * i);
        ctx.lineTo(width, (height / 6) * i);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (settings.showSafeZones) {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
      ctx.setLineDash([10 * scaleUnit, 8 * scaleUnit]);
      ctx.lineWidth = Math.max(1.5, 2 * scaleUnit);
      const sx = width * 0.08;
      const syTop = height * 0.12;
      const syBot = height * 0.18;
      ctx.strokeRect(sx, syTop, width - sx * 2, height - syTop - syBot);
      ctx.font = `600 ${Math.round(20 * scaleUnit)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
      ctx.textAlign = 'left';
      ctx.fillText('Reels / TikTok Safe Area', sx + 10 * scaleUnit, syTop + 26 * scaleUnit);
      ctx.restore();
    }
  }

  // 3. Render Text & Caption Layers
  for (const layer of layers) {
    if (!layer.visible) continue;
    // Video captions belong to timed Video mode and should not pile up in Photo mode
    if (mode === 'image' && layer.kind === 'caption') continue;
    if (mode === 'video') {
      const inRange = time >= layer.startTime - 0.02 && time <= layer.endTime + 0.02;
      if (!inRange) continue;
    }

    const anim = computeAnimation(
      layer,
      time,
      mode,
      isPlaying,
      isExport,
      freezeAnimations,
      scaleUnit
    );
    if (anim.alpha <= 0.01) continue;

    const fontPx = Math.max(12, layer.fontSize * scaleUnit);
    const maxW = Math.max(120 * scaleUnit, width * layer.maxWidth);

    ctx.save();
    const fontSpec = `${layer.fontStyle} ${layer.fontWeight} ${fontPx}px "${layer.fontFamily}", "Noto Nastaliq Urdu", serif`;
    ctx.font = fontSpec;
    ctx.direction = layer.direction;
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${layer.letterSpacing * scaleUnit}px`;
    }
    if ('wordSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { wordSpacing: string }).wordSpacing = `${layer.wordSpacing * scaleUnit}px`;
    }

    const layoutKey = `${fontSpec}|${layer.direction}|${layer.letterSpacing}|${layer.wordSpacing}`;
    const cachedLayout = getCachedUrduLayout(ctx, layer.text || ' ', maxW, layoutKey);
    const rawLines = cachedLayout.lines;
    const totalWordCount = cachedLayout.totalWordCount;

    const maxVisibleWords =
      anim.visibleWordRatio < 1
        ? Math.max(1, Math.ceil(totalWordCount * anim.visibleWordRatio))
        : totalWordCount;

    let displayLines = rawLines;
    if (maxVisibleWords < totalWordCount) {
      let rem = maxVisibleWords;
      displayLines = rawLines.map((l) => {
        if (rem <= 0) return '';
        const ws = l.split(/\s+/).filter(Boolean);
        if (ws.length <= rem) {
          rem -= ws.length;
          return l;
        }
        const slice = ws.slice(0, rem).join(' ');
        rem = 0;
        return slice;
      });
    }

    const blockW = Math.max(fontPx * 1.4, cachedLayout.maxLineWidth);
    const lineStep = fontPx * layer.lineHeight;
    // Generous vertical metrics for Nastaliq descenders & nuqtas
    const topPad = fontPx * 0.46;
    const bottomPad = fontPx * 0.5;
    const blockH = Math.max(
      fontPx * 1.3,
      (rawLines.length - 1) * lineStep + topPad + bottomPad
    );

    const padX = layer.bgEnabled ? layer.bgPaddingX * scaleUnit : 18 * scaleUnit;
    const padY = layer.bgEnabled ? layer.bgPaddingY * scaleUnit : 14 * scaleUnit;
    const boxW = blockW + padX * 2;
    const boxH = blockH + padY * 2;

    const cx = layer.x * width + anim.dx;
    const cy = layer.y * height + anim.dy;
    const rotRad = ((layer.rotation + anim.rotOffsetDeg) * Math.PI) / 180;

    // Store bounds for hit-testing (use logical non-animated scale when paused)
    bounds.push({
      id: layer.id,
      cx,
      cy,
      width: boxW * Math.abs(layer.scaleX),
      height: boxH * Math.abs(layer.scaleY),
      rotationRad: (layer.rotation * Math.PI) / 180,
    });

    ctx.translate(cx, cy);
    ctx.rotate(rotRad);
    ctx.scale(layer.scaleX * anim.scaleX, layer.scaleY * anim.scaleY);
    ctx.globalAlpha = clamp01(layer.opacity * anim.alpha);

    if (anim.blurPx > 0.3) {
      ctx.filter = `blur(${anim.blurPx.toFixed(1)}px)`;
    }

    // RTL wipe clip (opens smoothly from RIGHT edge to LEFT edge so Urdu calligraphy writes naturally!)
    if (anim.rtlClipProgress < 0.999) {
      const clipMargin = 40 * scaleUnit;
      const fullClipW = boxW + clipMargin * 2;
      const revealW = fullClipW * clamp01(anim.rtlClipProgress);
      const rightEdge = boxW / 2 + clipMargin;
      ctx.beginPath();
      ctx.rect(rightEdge - revealW, -boxH / 2 - clipMargin, revealW, boxH + clipMargin * 2);
      ctx.clip();
    }

    // Background pill/card behind text
    if (layer.bgEnabled) {
      ctx.save();
      drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, layer.bgRadius * scaleUnit);
      ctx.fillStyle = hexToRgba(layer.bgColor, layer.bgOpacity);
      ctx.fill();
      if (layer.bgBorderWidth > 0) {
        ctx.strokeStyle = layer.bgBorderColor;
        ctx.lineWidth = layer.bgBorderWidth * scaleUnit;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Prepare Text Fill Style (Solid or Linear Gradient)
    let fillStyle: string | CanvasGradient = layer.color;
    if (layer.fillMode === 'gradient') {
      const gRad = ((layer.gradientAngle - 90) * Math.PI) / 180;
      const gx0 = -Math.cos(gRad) * (blockW * 0.55);
      const gy0 = -Math.sin(gRad) * (blockH * 0.55);
      const gx1 = Math.cos(gRad) * (blockW * 0.55);
      const gy1 = Math.sin(gRad) * (blockH * 0.55);
      const grad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
      grad.addColorStop(0, layer.gradientStart);
      grad.addColorStop(1, layer.gradientEnd);
      fillStyle = grad;
    }

    ctx.textBaseline = 'middle';
    ctx.textAlign = layer.align;

    const textAnchorX =
      layer.align === 'center' ? 0 : layer.align === 'right' ? blockW / 2 : -blockW / 2;
    const firstLineY = -blockH / 2 + topPad;

    // Active word index for Karaoke loop
    const karaokeTargetIdx =
      anim.karaokeProgress >= 0 && totalWordCount > 0
        ? Math.min(totalWordCount - 1, Math.floor(anim.karaokeProgress * totalWordCount))
        : -1;

    // Helper to render lines with a given painter
    const paintAllLines = (
      modePass: 'extrude' | 'glow' | 'stroke' | 'fill' | 'glitch-cyan' | 'glitch-red'
    ) => {
      for (let i = 0; i < displayLines.length; i++) {
        const line = displayLines[i];
        if (!line) continue;
        const ly = firstLineY + i * lineStep;

        if (modePass === 'extrude') {
          ctx.fillStyle = layer.extrudeColor;
          const depth = Math.max(1, Math.round(layer.extrudeDepth * scaleUnit));
          for (let d = depth; d >= 1; d--) {
            ctx.fillText(line, textAnchorX + d * 0.7, ly + d);
          }
        } else if (modePass === 'glow') {
          ctx.save();
          ctx.shadowColor = layer.glowColor;
          ctx.shadowBlur = (layer.glowBlur + anim.glowBoost) * scaleUnit;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;
          ctx.fillStyle = fillStyle;
          ctx.fillText(line, textAnchorX, ly);
          ctx.restore();
        } else if (modePass === 'stroke') {
          ctx.save();
          ctx.lineJoin = 'round';
          ctx.miterLimit = 2;
          ctx.lineWidth = layer.strokeWidth * 2 * scaleUnit;
          ctx.strokeStyle = layer.strokeColor;
          ctx.strokeText(line, textAnchorX, ly);
          ctx.restore();
        } else if (modePass === 'glitch-cyan') {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.75)';
          ctx.fillText(line, textAnchorX - anim.glitchX, ly - 1.5 * scaleUnit);
        } else if (modePass === 'glitch-red') {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.75)';
          ctx.fillText(line, textAnchorX + anim.glitchX, ly + 1.5 * scaleUnit);
        } else if (modePass === 'fill') {
          ctx.save();
          if (layer.shadowEnabled) {
            ctx.shadowColor = hexToRgba(layer.shadowColor, layer.shadowOpacity);
            ctx.shadowBlur = layer.shadowBlur * scaleUnit;
            ctx.shadowOffsetX = layer.shadowOffsetX * scaleUnit;
            ctx.shadowOffsetY = layer.shadowOffsetY * scaleUnit;
          }
          ctx.fillStyle = fillStyle;
          ctx.fillText(line, textAnchorX, ly);
          ctx.restore();
        }
      }
    };

    // Pass 1: 3D Extrude
    if (layer.extrudeEnabled && layer.extrudeDepth > 0) {
      paintAllLines('extrude');
    }

    // Pass 2: Outer Glow
    if (layer.glowEnabled || anim.glowBoost > 0.5) {
      paintAllLines('glow');
    }

    // Pass 3: Glitch RGB split
    if (Math.abs(anim.glitchX) > 0.5) {
      paintAllLines('glitch-cyan');
      paintAllLines('glitch-red');
    }

    // Pass 4: Stroke / Outline
    if (layer.strokeEnabled && layer.strokeWidth > 0) {
      paintAllLines('stroke');
    }

    // Pass 5: Main Fill + Shadow
    paintAllLines('fill');

    // Pass 6: Karaoke Active Word Highlight (RTL-aware, preserves ligatures!)
    if (karaokeTargetIdx >= 0) {
      let runningWord = 0;
      for (let i = 0; i < displayLines.length; i++) {
        const line = displayLines[i];
        const words = line.split(/\s+/).filter(Boolean);
        const ly = firstLineY + i * lineStep;
        const lw = ctx.measureText(line).width;
        const lineRight =
          layer.align === 'center'
            ? lw / 2
            : layer.align === 'right'
            ? blockW / 2
            : -blockW / 2 + lw;

        for (let wIdx = 0; wIdx < words.length; wIdx++) {
          if (runningWord === karaokeTargetIdx) {
            const word = words[wIdx];
            const prefix = wIdx === 0 ? '' : `${words.slice(0, wIdx).join(' ')} `;
            const prefixW = ctx.measureText(prefix).width;
            const wordW = ctx.measureText(word).width;
            const wordRightX = lineRight - prefixW;

            ctx.save();
            const kStyle = layer.karaokeStyle || 'glow';
            const padW = 10 * scaleUnit;
            const rectX = wordRightX - wordW - padW;
            const rectY = ly - fontPx * 0.54;
            const rectW = wordW + padW * 2;
            const rectH = fontPx * 1.12;

            if (kStyle === 'box') {
              // Viral CapCut/Reels solid accent badge behind active Urdu word
              drawRoundedRect(ctx, rectX, rectY, rectW, rectH, 12 * scaleUnit);
              ctx.fillStyle = layer.karaokeActiveColor;
              ctx.shadowColor = hexToRgba(layer.karaokeActiveColor, 0.45);
              ctx.shadowBlur = 12 * scaleUnit;
              ctx.fill();

              ctx.shadowBlur = 0;
              ctx.textAlign = 'right';
              ctx.fillStyle = layer.karaokeTextColor || '#09090b';
              ctx.fillText(word, wordRightX, ly);
            } else if (kStyle === 'underline') {
              // Sleek glowing accent underline beneath active spoken Urdu word
              const barH = Math.max(4, 5.5 * scaleUnit);
              drawRoundedRect(
                ctx,
                wordRightX - wordW - 4 * scaleUnit,
                ly + fontPx * 0.44,
                wordW + 8 * scaleUnit,
                barH,
                barH / 2
              );
              ctx.fillStyle = layer.karaokeActiveColor;
              ctx.shadowColor = layer.karaokeActiveColor;
              ctx.shadowBlur = 10 * scaleUnit;
              ctx.fill();

              ctx.textAlign = 'right';
              ctx.shadowBlur = 8 * scaleUnit;
              ctx.fillStyle = layer.karaokeActiveColor;
              ctx.fillText(word, wordRightX, ly);
            } else {
              // Classic soft tint pill + glowing Urdu word highlight
              drawRoundedRect(ctx, rectX, rectY, rectW, rectH, 10 * scaleUnit);
              ctx.fillStyle = hexToRgba(layer.karaokeActiveColor, 0.22);
              ctx.fill();

              ctx.textAlign = 'right';
              ctx.shadowColor = layer.karaokeActiveColor;
              ctx.shadowBlur = 14 * scaleUnit;
              ctx.fillStyle = layer.karaokeActiveColor;
              ctx.fillText(word, wordRightX, ly);
            }
            ctx.restore();
          }
          runningWord++;
        }
      }
    }

    ctx.restore();
  }

  // 4. Optional subtle watermark (controlled in App Settings)
  if (settings.showWatermark && settings.watermarkText.trim()) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.font = `600 ${Math.round(24 * scaleUnit)}px "Gulzar", "Plus Jakarta Sans", serif`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6 * scaleUnit;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(settings.watermarkText, width - 26 * scaleUnit, height - 22 * scaleUnit);
    ctx.restore();
  }

  // 5. Snap Guides & Active Selection Bounding Box + Handles (editor preview only)
  if (!isExport) {
    if (snapGuides && snapGuides.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = Math.max(1.5, 2 * scaleUnit);
      ctx.setLineDash([8 * scaleUnit, 6 * scaleUnit]);
      for (const g of snapGuides) {
        ctx.beginPath();
        if (g.axis === 'x') {
          ctx.moveTo(g.position, 0);
          ctx.lineTo(g.position, height);
        } else {
          ctx.moveTo(0, g.position);
          ctx.lineTo(width, g.position);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    if (selectedLayerId) {
      const b = bounds.find((item) => item.id === selectedLayerId);
      if (b) {
        ctx.save();
        ctx.translate(b.cx, b.cy);
        ctx.rotate(b.rotationRad);

        // Selection dashed frame
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = Math.max(2, 2.5 * scaleUnit);
        ctx.strokeRect(-b.width / 2, -b.height / 2, b.width, b.height);

        // Corner resize handles
        const handleSize = Math.max(11, 14 * scaleUnit);
        const corners = [
          [-b.width / 2, -b.height / 2],
          [b.width / 2, -b.height / 2],
          [b.width / 2, b.height / 2],
          [-b.width / 2, b.height / 2],
        ];
        for (const [hx, hy] of corners) {
          ctx.fillStyle = '#0b0d12';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = Math.max(2, 2.5 * scaleUnit);
          ctx.beginPath();
          ctx.arc(hx, hy, handleSize * 0.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Top Rotation Stem + Knob
        const stemLen = 38 * scaleUnit;
        ctx.beginPath();
        ctx.moveTo(0, -b.height / 2);
        ctx.lineTo(0, -b.height / 2 - stemLen);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = Math.max(1.8, 2 * scaleUnit);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, -b.height / 2 - stemLen, handleSize * 0.65, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
        ctx.strokeStyle = '#0b0d12';
        ctx.lineWidth = Math.max(1.5, 2 * scaleUnit);
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  return { bounds };
}

/* ---------------- Hit-Testing Helpers ---------------- */
export type HitHandle = 'none' | 'move' | 'resize-nw' | 'resize-ne' | 'resize-se' | 'resize-sw' | 'rotate';

export interface HitResult {
  layerId: string | null;
  handle: HitHandle;
}

export function hitTestCanvas(
  px: number,
  py: number,
  bounds: LayerBounds[],
  selectedLayerId: string | null,
  canvasWidth: number,
  canvasHeight: number
): HitResult {
  const scaleUnit = Math.min(canvasWidth, canvasHeight) / 1080;
  const hitRadius = Math.max(20, 26 * scaleUnit);
  const stemLen = 38 * scaleUnit;

  // First check handles of currently selected layer
  if (selectedLayerId) {
    const sel = bounds.find((b) => b.id === selectedLayerId);
    if (sel) {
      const dx = px - sel.cx;
      const dy = py - sel.cy;
      const cos = Math.cos(-sel.rotationRad);
      const sin = Math.sin(-sel.rotationRad);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;

      // Rotate knob
      if (Math.hypot(lx, ly - (-sel.height / 2 - stemLen)) <= hitRadius * 1.15) {
        return { layerId: sel.id, handle: 'rotate' };
      }

      const cornerChecks: [number, number, HitHandle][] = [
        [-sel.width / 2, -sel.height / 2, 'resize-nw'],
        [sel.width / 2, -sel.height / 2, 'resize-ne'],
        [sel.width / 2, sel.height / 2, 'resize-se'],
        [-sel.width / 2, sel.height / 2, 'resize-sw'],
      ];
      for (const [cx, cy, h] of cornerChecks) {
        if (Math.hypot(lx - cx, ly - cy) <= hitRadius) {
          return { layerId: sel.id, handle: h };
        }
      }
    }
  }

  // Top-most layer body hit test (iterate in reverse draw order)
  for (let i = bounds.length - 1; i >= 0; i--) {
    const b = bounds[i];
    const dx = px - b.cx;
    const dy = py - b.cy;
    const cos = Math.cos(-b.rotationRad);
    const sin = Math.sin(-b.rotationRad);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    if (Math.abs(lx) <= b.width / 2 + 6 && Math.abs(ly) <= b.height / 2 + 6) {
      return { layerId: b.id, handle: 'move' };
    }
  }

  return { layerId: null, handle: 'none' };
}
