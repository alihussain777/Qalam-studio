import type { UILanguage } from '../types/studio';

export type DictKey =
  | 'appTitle'
  | 'imageMode'
  | 'videoMode'
  | 'addText'
  | 'addCaption'
  | 'uploadMedia'
  | 'export'
  | 'settings'
  | 'fonts'
  | 'styles'
  | 'media'
  | 'captions'
  | 'layers'
  | 'poetry'
  | 'textContent'
  | 'typography'
  | 'colorEffects'
  | 'backgroundBox'
  | 'animation'
  | 'transform'
  | 'urduKeyboard'
  | 'voiceUrdu'
  | 'searchFonts'
  | 'uploadFont'
  | 'playPreview'
  | 'pausePreview'
  | 'applyAllCaptions'
  | 'autoSplitScript'
  | 'importSrt'
  | 'exportSrt'
  | 'exportImage'
  | 'exportAnimatedVideo'
  | 'exportVideo'
  | 'undo'
  | 'redo'
  | 'resetProject'
  | 'noLayerSelected';

const DICT: Record<UILanguage, Record<DictKey, string>> = {
  en: {
    appTitle: 'Qalam Studio',
    imageMode: 'Image Studio',
    videoMode: 'Video & Captions',
    addText: 'Add Urdu Text',
    addCaption: 'Add Caption',
    uploadMedia: 'Upload Media',
    export: 'Export',
    settings: 'Settings',
    fonts: 'Fonts',
    styles: 'Styles',
    media: 'Canvas',
    captions: 'Captions',
    layers: 'Layers',
    poetry: 'Quotes',
    textContent: 'Urdu Text',
    typography: 'Typography',
    colorEffects: 'Color & Effects',
    backgroundBox: 'Text Backdrop',
    animation: 'Animations',
    transform: 'Position & Size',
    urduKeyboard: 'Urdu Keyboard',
    voiceUrdu: 'Voice Type',
    searchFonts: 'Search 50+ Urdu fonts...',
    uploadFont: 'Add Custom Font',
    playPreview: 'Play',
    pausePreview: 'Pause',
    applyAllCaptions: 'Apply Style to All Captions',
    autoSplitScript: 'Auto-Caption Script',
    importSrt: 'Import SRT',
    exportSrt: 'Export SRT',
    exportImage: 'Download Image',
    exportAnimatedVideo: 'Export Animated Clip',
    exportVideo: 'Render Video (With Urdu)',
    undo: 'Undo',
    redo: 'Redo',
    resetProject: 'New Project',
    noLayerSelected: 'Click any Urdu text on the canvas or add a new layer to customize.',
  },
  roman: {
    appTitle: 'Qalam Studio',
    imageMode: 'Image Pr Likhein',
    videoMode: 'Video & Captions',
    addText: 'Naya Urdu Text',
    addCaption: 'Caption Lagayein',
    uploadMedia: 'Photo/Video Dalein',
    export: 'Save / Export',
    settings: 'App Settings',
    fonts: 'Urdu Fonts',
    styles: 'Stylish Presets',
    media: 'Background',
    captions: 'Video Captions',
    layers: 'Layers',
    poetry: 'Shayari',
    textContent: 'Urdu Likhein',
    typography: 'Font & Size',
    colorEffects: 'Rang, Shadow & Glow',
    backgroundBox: 'Text Background Box',
    animation: 'Real Animations',
    transform: 'Drag / Rotate / Size',
    urduKeyboard: 'Urdu Keyboard',
    voiceUrdu: 'Bol Kr Likhein',
    searchFonts: '50+ Urdu fonts search karein...',
    uploadFont: 'Apna Font Add Karein',
    playPreview: 'Chalayein',
    pausePreview: 'Rokein',
    applyAllCaptions: 'Sab Captions Pr Ye Style Lagayein',
    autoSplitScript: 'Script Se Auto-Captions Banayein',
    importSrt: 'SRT File Dalein',
    exportSrt: 'SRT Download',
    exportImage: 'HD Image Download',
    exportAnimatedVideo: 'Animated Video Clip Save',
    exportVideo: 'Video Export (Urdu K Sath)',
    undo: 'Wapas',
    redo: 'Dobara',
    resetProject: 'Naya Project',
    noLayerSelected: 'Canvas pr kisi Urdu text pr click karein ya naya text add karein.',
  },
  ur: {
    appTitle: 'قلم اسٹوڈیو',
    imageMode: 'تصویر',
    videoMode: 'ویڈیو',
    addText: 'نیا متن',
    addCaption: 'کیپشن',
    uploadMedia: 'میڈیا اپلوڈ',
    export: 'ایکسپورٹ',
    settings: 'سیٹنگز',
    fonts: 'فونٹس',
    styles: 'اسٹائلز',
    media: 'کینوس',
    captions: 'کیپشن',
    layers: 'لیئرز',
    poetry: 'شاعری',
    textContent: 'اردو تحریر',
    typography: 'فونٹ اور سائز',
    colorEffects: 'رنگ، شیڈو اور گلو',
    backgroundBox: 'متن کا بیک گراؤنڈ',
    animation: 'اینیمیشنز',
    transform: 'پوزیشن اور روٹیشن',
    urduKeyboard: 'اردو کی بورڈ',
    voiceUrdu: 'آواز سے لکھیں',
    searchFonts: '50+ اردو فونٹس تلاش کریں...',
    uploadFont: 'اپنا فونٹ شامل کریں',
    playPreview: 'چلائیں',
    pausePreview: 'روکیں',
    applyAllCaptions: 'تمام کیپشنز پر اسٹائل لگائیں',
    autoSplitScript: 'اسکرپٹ سے آٹو کیپشن بنائیں',
    importSrt: 'SRT اپلوڈ',
    exportSrt: 'SRT ڈاؤنلوڈ',
    exportImage: 'تصویر ڈاؤنلوڈ',
    exportAnimatedVideo: 'اینیمیٹڈ کلپ سیو',
    exportVideo: 'ویڈیو ایکسپورٹ کریں',
    undo: 'واپس',
    redo: 'دوبارہ',
    resetProject: 'نیا پروجیکٹ',
    noLayerSelected: 'کسی اردو متن پر کلک کریں یا نیا متن شامل کریں۔',
  },
};

export function t(lang: UILanguage, key: DictKey): string {
  return DICT[lang]?.[key] ?? DICT.en[key];
}
