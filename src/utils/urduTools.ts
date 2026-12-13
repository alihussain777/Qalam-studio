import type { TextLayer, UrduFont } from '../types/studio';

/** Phonetic Urdu keyboard rows (normal & shift layers) */
export interface UrduKeyDef {
  base: string;
  shift: string;
  latin: string;
}

export const URDU_KEYBOARD_ROWS: UrduKeyDef[][] = [
  [
    { base: '۱', shift: '!', latin: '1' },
    { base: '۲', shift: '؎', latin: '2' },
    { base: '۳', shift: '؍', latin: '3' },
    { base: '۴', shift: '₽', latin: '4' },
    { base: '۵', shift: '٪', latin: '5' },
    { base: '۶', shift: 'ؑ', latin: '6' },
    { base: '۷', shift: 'ؒ', latin: '7' },
    { base: '۸', shift: 'ؓ', latin: '8' },
    { base: '۹', shift: '(', latin: '9' },
    { base: '۰', shift: ')', latin: '0' },
  ],
  [
    { base: 'ق', shift: 'ْ', latin: 'q' },
    { base: 'و', shift: 'ؤ', latin: 'w' },
    { base: 'ع', shift: 'ؑ', latin: 'e' },
    { base: 'ر', shift: 'ڑ', latin: 'r' },
    { base: 'ت', shift: 'ٹ', latin: 't' },
    { base: 'ے', shift: 'ۓ', latin: 'y' },
    { base: 'ء', shift: 'ئ', latin: 'u' },
    { base: 'ی', shift: 'ٰ', latin: 'i' },
    { base: 'ہ', shift: 'ۃ', latin: 'o' },
    { base: 'پ', shift: 'ُ', latin: 'p' },
  ],
  [
    { base: 'ا', shift: 'آ', latin: 'a' },
    { base: 'س', shift: 'ص', latin: 's' },
    { base: 'د', shift: 'ڈ', latin: 'd' },
    { base: 'ف', shift: 'ٖ', latin: 'f' },
    { base: 'گ', shift: 'غ', latin: 'g' },
    { base: 'ح', shift: 'ھ', latin: 'h' },
    { base: 'ج', shift: 'ض', latin: 'j' },
    { base: 'ک', shift: 'خ', latin: 'k' },
    { base: 'ل', shift: 'ؒ', latin: 'l' },
    { base: '؛', shift: ':', latin: ';' },
  ],
  [
    { base: 'ز', shift: 'ذ', latin: 'z' },
    { base: 'ش', shift: 'ژ', latin: 'x' },
    { base: 'چ', shift: 'ث', latin: 'c' },
    { base: 'ط', shift: 'ظ', latin: 'v' },
    { base: 'ب', shift: 'ِ', latin: 'b' },
    { base: 'ن', shift: 'ں', latin: 'n' },
    { base: 'م', shift: 'َ', latin: 'm' },
    { base: '،', shift: 'ّ', latin: ',' },
    { base: '۔', shift: '؟', latin: '.' },
  ],
];

export const URDU_DECORATIONS = ['﷽', 'ﷺ', '۝', '۞', '✦', '❖', '❦', '━━❖━━', '﴿', '﴾', '—', '،', '۔', '؟', '؎', 'ؑ'];

/** Direct phonetic keystroke map for live Roman-key typing mode */
export const PHONETIC_KEY_MAP: Record<string, string> = {
  a: 'ا', A: 'آ',
  b: 'ب', B: 'بھ',
  c: 'چ', C: 'ث',
  d: 'د', D: 'ڈ',
  e: 'ع', E: 'ٰ',
  f: 'ف', F: 'ِ',
  g: 'گ', G: 'غ',
  h: 'ح', H: 'ھ',
  i: 'ی', I: 'ئ',
  j: 'ج', J: 'ض',
  k: 'ک', K: 'خ',
  l: 'ل', L: 'ّ',
  m: 'م', M: 'َ',
  n: 'ن', N: 'ں',
  o: 'ہ', O: 'ۃ',
  p: 'پ', P: 'ُ',
  q: 'ق', Q: 'ْ',
  r: 'ر', R: 'ڑ',
  s: 'س', S: 'ص',
  t: 'ت', T: 'ٹ',
  u: 'ء', U: 'ئ',
  v: 'ط', V: 'ظ',
  w: 'و', W: 'ؤ',
  x: 'ش', X: 'ژ',
  y: 'ے', Y: 'ۓ',
  z: 'ز', Z: 'ذ',
  ',': '،',
  '.': '۔',
  '?': '؟',
  ';': '؛',
};

/** Common Roman Urdu word dictionary + phonetic fallback converter */
const ROMAN_URDU_DICT: Record<string, string> = {
  salam: 'سلام', assalam: 'السلام', alaikum: 'علیکم', khush: 'خوش', aamdeed: 'آمدید',
  urdu: 'اردو', pakistan: 'پاکستان', mohabbat: 'محبت', ishq: 'عشق', dil: 'دل',
  zindagi: 'زندگی', waqt: 'وقت', khuda: 'خدا', allah: 'اللہ', dua: 'دعا',
  khwab: 'خواب', yaad: 'یاد', shaam: 'شام', subah: 'صبح', raat: 'رات',
  chand: 'چاند', sitare: 'ستارے', aasman: 'آسمان', duniya: 'دنیا', safar: 'سفر',
  manzil: 'منزل', umeed: 'امید', sukoon: 'سکون', khushi: 'خوشی', gham: 'غم',
  pyar: 'پیار', dost: 'دوست', dosti: 'دوستی', wafa: 'وفا', bewafa: 'بے وفا',
  shukriya: 'شکریہ', meharbani: 'مہربانی', jazakallah: 'جزاک اللہ', mashallah: 'ماشاءاللہ',
  inshallah: 'انشاءاللہ', subhanallah: 'سبحان اللہ', alhamdulillah: 'الحمدللہ',
  mera: 'میرا', meri: 'میری', mere: 'میرے', tera: 'تیرا', teri: 'تیری',
  hum: 'ہم', tum: 'تم', aap: 'آپ', main: 'میں', mein: 'میں', hai: 'ہے',
  hain: 'ہیں', tha: 'تھا', thi: 'تھی', the: 'تھے', ho: 'ہو', hoga: 'ہوگا',
  nahi: 'نہیں', na: 'نہ', haan: 'ہاں', ji: 'جی', aur: 'اور', ya: 'یا',
  lekin: 'لیکن', magar: 'مگر', phir: 'پھر', bhi: 'بھی', se: 'سے', ko: 'کو',
  ka: 'کا', ki: 'کی', ke: 'کے', par: 'پر', pr: 'پر', pe: 'پہ',
  kya: 'کیا', kyun: 'کیوں', kaise: 'کیسے', kab: 'کب', kahan: 'کہاں', kaun: 'کون',
  sab: 'سب', kuch: 'کچھ', bohat: 'بہت', bohot: 'بہت', buhat: 'بہت', acha: 'اچھا',
  achi: 'اچھی', behtreen: 'بہترین', khoobsurat: 'خوبصورت', pyara: 'پیارا',
  khubsurat: 'خوبصورت', haseen: 'حسین', lazawab: 'لاجواب', shandar: 'شاندار',
  shayari: 'شاعری', ghazal: 'غزل', nazm: 'نظم', kitab: 'کتاب', qalam: 'قلم',
  adab: 'ادب', roshni: 'روشنی', andhera: 'اندھیرا', barish: 'بارش', hawa: 'ہوا',
  phool: 'پھول', bahar: 'بہار', khizan: 'خزاں', dard: 'درد', ansu: 'آنسو',
  muskurahat: 'مسکراہٹ', khamoshi: 'خاموشی', awaaz: 'آواز', baat: 'بات',
  insan: 'انسان', log: 'لوگ', ghar: 'گھر', shehar: 'شہر', gaon: 'گاؤں',
  video: 'ویڈیو', tasveer: 'تصویر', photo: 'فوٹو', kahani: 'کہانی',
  kamyabi: 'کامیابی', mehnat: 'محنت', himmat: 'ہمت', hosla: 'حوصلہ',
  bharosa: 'بھروسہ', yaqeen: 'یقین', sach: 'سچ', jhoot: 'جھوٹ',
  kar: 'کر', karo: 'کرو', karein: 'کریں', karna: 'کرنا', dekho: 'دیکھو',
  suno: 'سنو', chalo: 'چلو', aao: 'آؤ', jao: 'جاؤ', likho: 'لکھو',
  bol: 'بول', bolo: 'بولو', rehna: 'رہنا', milna: 'ملنا', dena: 'دینا', lena: 'لینا',
  ek: 'ایک', aik: 'ایک', do: 'دو', teen: 'تین', char: 'چار', panch: 'پانچ',
  har: 'ہر', hr: 'ہر', roz: 'روز', aaj: 'آج', kal: 'کل', ab: 'اب', abhi: 'ابھی',
  hamesha: 'ہمیشہ', kabhi: 'کبھی', sirf: 'صرف', bas: 'بس', zaroor: 'ضرور',
  mubarak: 'مبارک', eid: 'عید', ramzan: 'رمضان', jummah: 'جمعہ',
};

function romanWordToUrdu(word: string): string {
  const clean = word.toLowerCase().replace(/[^a-z']/g, '');
  if (!clean) return word;
  if (ROMAN_URDU_DICT[clean]) return ROMAN_URDU_DICT[clean];

  // Digraph & smart phonetic transliteration fallback
  let out = '';
  let i = 0;
  while (i < clean.length) {
    const two = clean.slice(i, i + 2);
    if (two === 'kh') { out += 'خ'; i += 2; continue; }
    if (two === 'gh') { out += 'غ'; i += 2; continue; }
    if (two === 'sh') { out += 'ش'; i += 2; continue; }
    if (two === 'ch') { out += 'چ'; i += 2; continue; }
    if (two === 'ph') { out += 'پھ'; i += 2; continue; }
    if (two === 'bh') { out += 'بھ'; i += 2; continue; }
    if (two === 'th') { out += 'تھ'; i += 2; continue; }
    if (two === 'dh') { out += 'دھ'; i += 2; continue; }
    if (two === 'jh') { out += 'جھ'; i += 2; continue; }
    if (two === 'aa') { out += i === 0 ? 'آ' : 'ا'; i += 2; continue; }
    if (two === 'oo' || two === 'uu') { out += 'و'; i += 2; continue; }
    if (two === 'ee' || two === 'ii') { out += 'ی'; i += 2; continue; }
    if (two === 'ai' || two === 'ay' || two === 'ey') { out += i + 2 === clean.length ? 'ے' : 'ی'; i += 2; continue; }
    if (two === 'ng') { out += 'نگ'; i += 2; continue; }

    const ch = clean[i];
    const isStart = i === 0;
    const isEnd = i === clean.length - 1;
    switch (ch) {
      case 'a': out += isStart || isEnd ? 'ا' : ''; break;
      case 'b': out += 'ب'; break;
      case 'c': out += 'ک'; break;
      case 'd': out += 'د'; break;
      case 'e': out += isEnd ? 'ے' : isStart ? 'ا' : 'ی'; break;
      case 'f': out += 'ف'; break;
      case 'g': out += 'گ'; break;
      case 'h': out += isEnd ? 'ہ' : 'ہ'; break;
      case 'i': out += isStart ? 'ا' : 'ی'; break;
      case 'j': out += 'ج'; break;
      case 'k': out += 'ک'; break;
      case 'l': out += 'ل'; break;
      case 'm': out += 'م'; break;
      case 'n': out += isEnd && clean.length > 2 && /[aeiou]/.test(clean[i - 1]) ? 'ں' : 'ن'; break;
      case 'o': out += 'و'; break;
      case 'p': out += 'پ'; break;
      case 'q': out += 'ق'; break;
      case 'r': out += 'ر'; break;
      case 's': out += 'س'; break;
      case 't': out += 'ت'; break;
      case 'u': out += isStart ? 'ا' : 'و'; break;
      case 'v': case 'w': out += 'و'; break;
      case 'x': out += 'کس'; break;
      case 'y': out += isEnd ? 'ی' : 'ی'; break;
      case 'z': out += 'ز'; break;
      default: break;
    }
    i++;
  }
  return out || word;
}

export function convertRomanToUrdu(input: string): string {
  return input
    .split('\n')
    .map((line) =>
      line
        .split(/(\s+)/)
        .map((tok) => (/^[a-zA-Z]+$/.test(tok) ? romanWordToUrdu(tok) : tok))
        .join('')
    )
    .join('\n');
}

/** Format seconds into SRT timestamp 00:00:01,250 */
export function formatSrtTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function formatClock(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const ds = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${ds}`;
}

function parseSrtTimestamp(ts: string): number {
  const m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
}

export interface ParsedSrtCue {
  startTime: number;
  endTime: number;
  text: string;
}

export function parseSRT(srtContent: string): ParsedSrtCue[] {
  const blocks = srtContent.replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
  const cues: ParsedSrtCue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes('-->'));
    if (arrowIdx === -1) continue;
    const [startRaw, endRaw] = lines[arrowIdx].split('-->');
    const text = lines.slice(arrowIdx + 1).join('\n').trim();
    if (!text) continue;
    const startTime = parseSrtTimestamp(startRaw);
    const endTime = Math.max(startTime + 0.5, parseSrtTimestamp(endRaw));
    cues.push({ startTime, endTime, text });
  }
  return cues;
}

export function exportSRT(captionLayers: TextLayer[]): string {
  const sorted = [...captionLayers].sort((a, b) => a.startTime - b.startTime);
  return sorted
    .map(
      (c, idx) =>
        `${idx + 1}\n${formatSrtTime(c.startTime)} --> ${formatSrtTime(c.endTime)}\n${c.text.trim()}\n`
    )
    .join('\n');
}

export function splitScriptIntoCues(
  script: string,
  totalDuration: number,
  startAt = 0.2
): ParsedSrtCue[] {
  const lines = script
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const available = Math.max(lines.length * 1.4, totalDuration - startAt - 0.2);
  const totalChars = lines.reduce((sum, l) => sum + Math.max(8, l.length), 0);
  let cursor = startAt;
  return lines.map((text, idx) => {
    const weight = Math.max(8, text.length) / totalChars;
    const dur = Math.max(1.2, available * weight);
    const startTime = Number(cursor.toFixed(2));
    const endTime = Number(
      (idx === lines.length - 1 ? Math.min(totalDuration, startTime + dur) : startTime + dur - 0.08).toFixed(2)
    );
    cursor += dur;
    return { startTime, endTime: Math.max(startTime + 0.8, endTime), text };
  });
}

/* ---------------- IndexedDB Custom Font Persistence ---------------- */

interface StoredCustomFont {
  id: string;
  name: string;
  family: string;
  data: ArrayBuffer;
}

const DB_NAME = 'qalam_studio_fonts_v1';
const STORE_NAME = 'custom_fonts';

function openFontDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveAndRegisterCustomFont(file: File): Promise<UrduFont> {
  const buffer = await file.arrayBuffer();
  const baseName = file.name.replace(/\.(ttf|otf|woff2?|TTF|OTF|WOFF2?)$/, '').replace(/[-_]+/g, ' ').trim() || 'Custom Urdu Font';
  const id = `custom-${Date.now()}`;
  const family = `Custom_${baseName.replace(/[^a-zA-Z0-9]/g, '')}_${Date.now().toString(36)}`;

  const fontFace = new FontFace(family, buffer);
  const loaded = await fontFace.load();
  document.fonts.add(loaded);

  try {
    const db = await openFontDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ id, name: baseName, family, data: buffer } satisfies StoredCustomFont);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal if IndexedDB unavailable
  }

  return {
    id,
    name: baseName,
    urduName: baseName,
    family,
    category: 'custom',
    isNastaliq: /nast|noori|alvi|mehr|nafees|qalam/i.test(baseName),
    defaultLineHeight: /nast|noori|alvi|mehr|nafees|qalam/i.test(baseName) ? 1.85 : 1.45,
    badge: 'Custom',
    source: 'custom',
  };
}

export async function loadSavedCustomFonts(): Promise<UrduFont[]> {
  try {
    const db = await openFontDb();
    const items = await new Promise<StoredCustomFont[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredCustomFont[]) || []);
      req.onerror = () => reject(req.error);
    });

    const registered: UrduFont[] = [];
    for (const item of items) {
      try {
        const face = new FontFace(item.family, item.data);
        const loaded = await face.load();
        document.fonts.add(loaded);
        const isNast = /nast|noori|alvi|mehr|nafees|qalam/i.test(item.name);
        registered.push({
          id: item.id,
          name: item.name,
          urduName: item.name,
          family: item.family,
          category: 'custom',
          isNastaliq: isNast,
          defaultLineHeight: isNast ? 1.85 : 1.45,
          badge: 'Custom',
          source: 'custom',
        });
      } catch {
        // skip corrupted entry
      }
    }
    return registered;
  } catch {
    return [];
  }
}

export async function deleteSavedCustomFont(id: string): Promise<void> {
  try {
    const db = await openFontDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}
