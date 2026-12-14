export type StudioMode = 'image' | 'video';

export type CanvasAspect = 'original' | '1:1' | '9:16' | '16:9' | '4:5' | '4:3';

export type VideoResolution = 360 | 480 | 720 | 1080;

export type FontCategory = 'all' | 'nastaliq' | 'calligraphy' | 'naskh' | 'modern' | 'custom';

export interface UrduFont {
  id: string;
  name: string;
  urduName: string;
  family: string;
  category: Exclude<FontCategory, 'all'>;
  isNastaliq?: boolean;
  defaultLineHeight: number;
  badge?: string;
  source: 'local' | 'google' | 'custom';
  fileHint?: string;
  favorite?: boolean;
}

export type EntranceAnimation =
  | 'none'
  | 'fade'
  | 'rtl-wipe'
  | 'word-pop'
  | 'slide-up'
  | 'slide-down'
  | 'slide-right'
  | 'slide-left'
  | 'zoom-in'
  | 'zoom-out'
  | 'bounce'
  | 'blur-in'
  | 'drop-in';

export type LoopAnimation =
  | 'none'
  | 'float'
  | 'pulse'
  | 'glow-breathe'
  | 'karaoke'
  | 'swing'
  | 'glitch';

export type ExitAnimation =
  | 'none'
  | 'fade'
  | 'slide-down'
  | 'slide-left'
  | 'zoom-out'
  | 'rtl-wipe';

export type KaraokeStyle = 'glow' | 'box' | 'underline';

export interface TextLayer {
  id: string;
  kind: 'text' | 'caption';
  name: string;
  text: string;
  /** Normalized center X (0..1) relative to canvas width */
  x: number;
  /** Normalized center Y (0..1) relative to canvas height */
  y: number;
  /** Max text box width as fraction of canvas width (0.15..0.96) */
  maxWidth: number;
  /** Degrees (-180..180) */
  rotation: number;
  scaleX: number;
  scaleY: number;

  fontFamily: string;
  /** Font size scaled against 1080px reference dimension */
  fontSize: number;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  lineHeight: number;
  letterSpacing: number;
  wordSpacing: number;
  align: 'right' | 'center' | 'left';
  direction: 'rtl' | 'ltr';

  fillMode: 'solid' | 'gradient';
  color: string;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number;
  opacity: number;

  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;

  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  shadowOpacity: number;

  glowEnabled: boolean;
  glowColor: string;
  glowBlur: number;

  extrudeEnabled: boolean;
  extrudeDepth: number;
  extrudeColor: string;

  bgEnabled: boolean;
  bgColor: string;
  bgOpacity: number;
  bgPaddingX: number;
  bgPaddingY: number;
  bgRadius: number;
  bgBorderColor: string;
  bgBorderWidth: number;

  /** Timeline timing in seconds */
  startTime: number;
  endTime: number;

  entrance: EntranceAnimation;
  entranceDuration: number;
  loop: LoopAnimation;
  loopSpeed: number;
  exit: ExitAnimation;
  exitDuration: number;
  karaokeActiveColor: string;
  karaokeStyle?: KaraokeStyle;
  karaokeTextColor?: string;

  visible: boolean;
  locked: boolean;
}

export type BackgroundType = 'gradient' | 'solid' | 'image' | 'video' | 'demo-video';

export type VideoFilterId =
  | 'none'
  | 'cinematic'
  | 'warm-gold'
  | 'vintage'
  | 'noir'
  | 'moody'
  | 'vivid'
  | 'emerald'
  | 'sunset'
  | 'cool-blue'
  | 'dramatic'
  | 'soft-pastel'
  | 'cyber-neon'
  | 'sepia-classic';

export interface ColorFilterPreset {
  id: VideoFilterId;
  name: string;
  urduName: string;
  previewBg: string;
  brightness: number;
  contrast: number;
  saturate: number;
  sepia: number;
  grayscale: number;
  hueRotate: number;
  tintColor?: string;
  tintOpacity?: number;
}

export interface BackgroundConfig {
  type: BackgroundType;
  solidColor: string;
  gradientStart: string;
  gradientMid?: string;
  gradientEnd: string;
  gradientAngle: number;
  pattern: 'none' | 'islamic-grid' | 'stars' | 'vignette-paper' | 'aurora';
  imageUrl?: string;
  imageFit: 'cover' | 'contain';
  videoUrl?: string;
  videoName?: string;
  /** Exact native pixel size of the uploaded photo or video so 'original' aspect exports pure media with zero canvas bars */
  mediaWidth?: number;
  mediaHeight?: number;
  demoScene: 'midnight-aurora' | 'golden-dust' | 'emerald-waves' | 'crimson-cinema';
  filterPreset?: VideoFilterId;
  filterIntensity?: number; // 0..1
  saturation?: number;      // 0..2
  brightness: number; // 0.3..1.7
  contrast: number;   // 0.5..1.8
  blur: number;       // 0..24
  overlayColor: string;
  overlayOpacity: number; // 0..0.85
  vignette: number;   // 0..1
  muted: boolean;
  volume: number;     // 0..1
}

export type UILanguage = 'en' | 'ur' | 'roman';
export type UITheme = 'studio-dark' | 'midnight-gold' | 'clean-light';

export type AIProvider = 'gemini' | 'groq';

export interface DetectedAIModel {
  id: string;
  label: string;
}

export interface AppSettings {
  language: UILanguage;
  theme: UITheme;
  showGrid: boolean;
  snapToGuides: boolean;
  showSafeZones: boolean;
  exportImageFormat: 'png' | 'jpeg' | 'webp';
  exportImageScale: 1 | 1.5 | 2;
  exportQuality: number;
  exportVideoResolution: VideoResolution;
  exportVideoFps: 24 | 30 | 60;
  exportVideoBitrateMbps: 4 | 8 | 14;
  imageAnimDuration: number;
  autoSave: boolean;
  fontPreviewSample: string;
  showWatermark: boolean;
  watermarkText: string;
  defaultFont: string;
  aiProvider: AIProvider;
  geminiApiKey?: string;
  geminiModel?: string;
  geminiModelLabel?: string;
  geminiDetectedModels?: DetectedAIModel[];
  groqApiKey?: string;
  groqModel?: string;
  groqModelLabel?: string;
  groqDetectedModels?: DetectedAIModel[];
}

export interface LayerBounds {
  id: string;
  cx: number;
  cy: number;
  width: number;
  height: number;
  rotationRad: number;
}

export interface SnapGuide {
  axis: 'x' | 'y';
  position: number; // canvas px
}

export interface StudioProject {
  version: number;
  name: string;
  mode: StudioMode;
  aspect: CanvasAspect;
  duration: number; // total timeline duration in seconds
  background: BackgroundConfig;
  layers: TextLayer[];
}

export interface StylePreset {
  id: string;
  name: string;
  urduName: string;
  previewBg: string;
  patch: Partial<TextLayer>;
}

export interface CaptionStylePreset {
  id: string;
  name: string;
  urduName: string;
  tag: string;
  previewBg: string;
  patch: Partial<TextLayer>;
}

export interface BackgroundTemplate {
  id: string;
  name: string;
  urduName: string;
  background: Partial<BackgroundConfig>;
}
