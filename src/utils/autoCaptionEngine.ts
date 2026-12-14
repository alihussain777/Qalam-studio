import type { AIProvider, DetectedAIModel } from '../types/studio';
import { convertRomanToUrdu, type ParsedSrtCue } from './urduTools';

export interface SpeechSegment {
  start: number;
  end: number;
}

export interface ExtractedAudioData {
  wavBlob: Blob;
  duration: number;
  speechSegments: SpeechSegment[];
}

export type CaptionChunkMode = 'short' | 'medium' | 'line';

const CHUNK_WORD_LIMIT: Record<CaptionChunkMode, number> = {
  short: 3,
  medium: 6,
  line: 18,
};

export interface KeyAnalysisResult {
  provider: AIProvider;
  activeModel: string;
  activeLabel: string;
  availableModels: DetectedAIModel[];
  note: string;
}

/* ==================== DYNAMIC API KEY ANALYZER & MODEL AUTO-LOADER ==================== */

/** Score a Gemini model ID for free-tier multimodal audio -> Urdu transcription */
function scoreGeminiModel(id: string): number {
  const low = id.toLowerCase();
  // Exclude models that are NOT standard generateContent audio/text models
  const blocked = [
    'embedding',
    'imagen',
    'veo',
    'aqa',
    'tts',
    'live',
    'robotics',
    'computer-use',
    'gemma',
    'learnlm',
    'bisociative',
    'image-generation',
    'image-preview',
    'nanobanana',
  ];
  if (blocked.some((b) => low.includes(b))) return -1000;
  if (!low.includes('gemini')) return -500;

  let score = 50;

  // Dedicated batch transcription model gets highest preference if available on generateContent
  if (low.includes('transcribe')) score += 160;

  // Prefer fast, free-tier-friendly Flash / Hydrogen / Flash-Lite models over paid-only heavy Pro/Carbon/Argon
  if (low.includes('flash') && !low.includes('lite')) score += 120;
  else if (low.includes('hydrogen')) score += 115;
  else if (low.includes('flash-lite') || low.includes('lite')) score += 95;
  else if (low.includes('pro') || low.includes('argon') || low.includes('carbon')) score += 20;

  // Prefer higher generation numbers dynamically (works for Gemini 2.5, 3, 3.6, 3.8, 4, 5...)
  const verMatch = low.match(/gemini-(\d+(?:\.\d+)?)/);
  if (verMatch) {
    score += Math.min(80, Number.parseFloat(verMatch[1]) * 14);
  }

  // Slight preference for stable over exp/001 legacy
  if (low.includes('-exp')) score -= 12;
  if (low.includes('1.0') || low.includes('1.5')) score -= 35;

  return score;
}

/** Tiny lightweight verify call so we guarantee the auto-loaded model works on THIS exact key (e.g. free tier!) */
async function probeGeminiModelWorking(modelId: string, apiKey: string): Promise<boolean> {
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelId
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Reply OK' }] }],
        generationConfig: { maxOutputTokens: 4, temperature: 0 },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Dynamically inspects any Gemini or Groq API key, lists available models, and auto-loads the best working one */
export async function analyzeApiKeyAndDetectModels(
  provider: AIProvider,
  rawKey: string,
  onStatus?: (msg: string) => void
): Promise<KeyAnalysisResult> {
  const apiKey = rawKey.trim();
  if (!apiKey) {
    throw new Error('Please paste your API key first.');
  }

  if (provider === 'gemini') {
    onStatus?.('Connecting to Google AI Studio...');
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`
    );

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({})) as { error?: { message?: string } };
      throw new Error(
        errBody?.error?.message || `Invalid Gemini API key (HTTP ${res.status}). Check your key.`
      );
    }

    const payload = (await res.json()) as {
      models?: {
        name: string;
        displayName?: string;
        supportedGenerationMethods?: string[];
      }[];
    };

    const rawModels = payload.models || [];
    const compatible = rawModels
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => {
        const id = m.name.replace(/^models\//, '');
        return {
          id,
          label: m.displayName?.trim() || id,
          score: scoreGeminiModel(id),
        };
      })
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score);

    if (compatible.length === 0) {
      throw new Error('No audio-compatible Gemini models were found on this API key.');
    }

    // Probe top candidates so we auto-pick a model confirmed working on this key's free/active tier!
    let picked = compatible[0];
    let verified = false;
    const probeLimit = Math.min(4, compatible.length);
    for (let i = 0; i < probeLimit; i++) {
      const cand = compatible[i];
      onStatus?.(`Testing ${cand.label} (${cand.id})...`);
      const ok = await probeGeminiModelWorking(cand.id, apiKey);
      if (ok) {
        picked = cand;
        verified = true;
        break;
      }
    }

    const availableModels: DetectedAIModel[] = compatible.slice(0, 14).map((m) => ({
      id: m.id,
      label: m.label,
    }));

    return {
      provider: 'gemini',
      activeModel: picked.id,
      activeLabel: picked.label,
      availableModels,
      note: verified
        ? `Verified working on your key (${availableModels.length} compatible models detected)`
        : `Loaded top detected model (${availableModels.length} models found — rate limit may apply)`,
    };
  }

  // Groq Whisper Key Analyzer
  onStatus?.('Connecting to Groq AI...');
  const res = await fetch('https://api.groq.com/openai/v1/models', {
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  if (!res.ok) {
    throw new Error(`Invalid Groq API key (HTTP ${res.status}). Check your key from console.groq.com.`);
  }

  const data = (await res.json()) as { data?: { id: string }[] };
  const allIds = (data.data || []).map((m) => m.id);
  const whisperIds = allIds.filter((id) => id.toLowerCase().includes('whisper'));

  const ordered = (whisperIds.length > 0 ? whisperIds : ['whisper-large-v3', 'whisper-large-v3-turbo']).sort(
    (a, b) => {
      // whisper-large-v3 has best Urdu accuracy, whisper-large-v3-turbo is fastest
      const rank = (s: string) =>
        s === 'whisper-large-v3' ? 3 : s.includes('whisper-large-v3-turbo') ? 2 : 1;
      return rank(b) - rank(a);
    }
  );

  const availableModels: DetectedAIModel[] = ordered.map((id) => ({
    id,
    label:
      id === 'whisper-large-v3'
        ? 'Whisper Large v3 (Best Urdu)'
        : id.includes('turbo')
        ? 'Whisper Large v3 Turbo (Fast)'
        : id,
  }));

  return {
    provider: 'groq',
    activeModel: availableModels[0].id,
    activeLabel: availableModels[0].label,
    availableModels,
    note: `Connected to Groq (${availableModels.length} Urdu Whisper models available)`,
  };
}

/* ==================== AUDIO EXTRACTION & SPEECH DETECTION ==================== */

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function detectSpeechSegments(samples: Float32Array, sampleRate: number): SpeechSegment[] {
  const frameSize = Math.floor(sampleRate * 0.08);
  if (frameSize <= 0 || samples.length < frameSize) return [];

  const energies: number[] = [];
  for (let i = 0; i + frameSize <= samples.length; i += frameSize) {
    let sum = 0;
    for (let j = 0; j < frameSize; j++) {
      const v = samples[i + j];
      sum += v * v;
    }
    energies.push(Math.sqrt(sum / frameSize));
  }

  const sorted = [...energies].sort((a, b) => a - b);
  const noiseFloor = sorted[Math.floor(sorted.length * 0.2)] || 0.005;
  const peak = sorted[Math.floor(sorted.length * 0.92)] || 0.05;
  const threshold = Math.max(0.012, noiseFloor + (peak - noiseFloor) * 0.16);

  const raw: SpeechSegment[] = [];
  let inSpeech = false;
  let segStart = 0;
  const frameDur = frameSize / sampleRate;

  for (let i = 0; i < energies.length; i++) {
    const active = energies[i] >= threshold;
    const t = i * frameDur;
    if (active && !inSpeech) {
      inSpeech = true;
      segStart = t;
    } else if (!active && inSpeech) {
      inSpeech = false;
      raw.push({ start: segStart, end: t });
    }
  }
  if (inSpeech) {
    raw.push({ start: segStart, end: samples.length / sampleRate });
  }

  const merged: SpeechSegment[] = [];
  for (const seg of raw) {
    const prev = merged[merged.length - 1];
    if (prev && seg.start - prev.end < 0.45) {
      prev.end = seg.end;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged.filter((s) => s.end - s.start >= 0.25);
}

export async function extractVideoAudio(
  videoUrl: string,
  onProgress?: (pct: number, msg: string) => void
): Promise<ExtractedAudioData> {
  onProgress?.(12, 'Reading video audio track...');
  const resp = await fetch(videoUrl);
  const arrayBuf = await resp.arrayBuffer();

  onProgress?.(32, 'Decoding audio waveform...');
  const audioCtx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
  } finally {
    await audioCtx.close().catch(() => undefined);
  }

  onProgress?.(55, 'Analyzing speech & resampling to 16kHz...');
  const targetRate = 16000;
  const duration = decoded.duration;
  const offlineLen = Math.max(1, Math.ceil(duration * targetRate));
  const offline = new OfflineAudioContext(1, offlineLen, targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  const mono = rendered.getChannelData(0);

  const speechSegments = detectSpeechSegments(mono, targetRate);
  const wavBlob = encodeMonoWav(mono, targetRate);
  onProgress?.(70, `Detected ${speechSegments.length || 1} speech segment(s)`);

  return { wavBlob, duration, speechSegments };
}

function chunkUrduText(text: string, maxWords: number): string[] {
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const para of paragraphs) {
    const sentences = para
      .split(/(?<=[۔؟!])/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sentence of sentences) {
      const words = sentence.split(/\s+/).filter(Boolean);
      if (words.length <= maxWords) {
        chunks.push(sentence);
      } else {
        for (let i = 0; i < words.length; i += maxWords) {
          const piece = words.slice(i, i + maxWords).join(' ').trim();
          if (piece) chunks.push(piece);
        }
      }
    }
  }
  return chunks;
}

export function smartGenerateUrduCaptions(params: {
  script: string;
  totalDuration: number;
  chunkMode: CaptionChunkMode;
  autoRomanToUrdu?: boolean;
  speechSegments?: SpeechSegment[];
}): ParsedSrtCue[] {
  const {
    script,
    totalDuration,
    chunkMode,
    autoRomanToUrdu = true,
    speechSegments,
  } = params;

  const prepared = autoRomanToUrdu ? convertRomanToUrdu(script) : script;
  const maxWords = CHUNK_WORD_LIMIT[chunkMode];
  const chunks = chunkUrduText(prepared, maxWords);
  if (chunks.length === 0) return [];

  const safeDur = Math.max(2, totalDuration);
  const windows: SpeechSegment[] =
    speechSegments && speechSegments.length > 0
      ? speechSegments
      : [{ start: 0.15, end: Math.max(1.5, safeDur - 0.15) }];

  const totalSpeechTime = windows.reduce((sum, w) => sum + Math.max(0.2, w.end - w.start), 0);
  const totalWeight = chunks.reduce((sum, c) => sum + Math.max(5, c.length), 0);

  const mapSpeechOffsetToVideoTime = (offset: number): number => {
    let acc = 0;
    for (const w of windows) {
      const wLen = Math.max(0.2, w.end - w.start);
      if (offset <= acc + wLen) {
        return w.start + (offset - acc);
      }
      acc += wLen;
    }
    return windows[windows.length - 1].end;
  };

  let cursor = 0;
  return chunks.map((text) => {
    const share = (Math.max(5, text.length) / totalWeight) * totalSpeechTime;
    const startTime = Number(mapSpeechOffsetToVideoTime(cursor).toFixed(2));
    cursor += share;
    const rawEnd = mapSpeechOffsetToVideoTime(cursor);
    const endTime = Number(
      Math.min(safeDur, Math.max(startTime + 0.45, rawEnd - 0.04)).toFixed(2)
    );
    return { startTime, endTime, text };
  });
}

/* ==================== TRANSCRIPTION ENGINES (DYNAMIC MODEL + AUTO-FALLBACK) ==================== */

export async function transcribeUrduWithGroq(params: {
  videoUrl: string;
  apiKey: string;
  model?: string;
  chunkMode: CaptionChunkMode;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{ cues: ParsedSrtCue[]; usedModel: string }> {
  const { videoUrl, apiKey, chunkMode, onProgress } = params;
  const usedModel = params.model?.trim() || 'whisper-large-v3';
  const extracted = await extractVideoAudio(videoUrl, onProgress);

  onProgress?.(78, `Transcribing Urdu (${usedModel})...`);
  const form = new FormData();
  form.append('file', extracted.wavBlob, 'audio.wav');
  form.append('model', usedModel);
  form.append('language', 'ur');
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');
  form.append('timestamp_granularities[]', 'segment');

  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey.trim()}` },
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Groq Whisper error (${res.status}): ${errText.slice(0, 120) || 'Check API key in Settings'}`);
  }

  const data = (await res.json()) as {
    text?: string;
    words?: { word: string; start: number; end: number }[];
    segments?: { text: string; start: number; end: number }[];
  };

  onProgress?.(95, 'Syncing Urdu caption timings...');
  const maxWords = CHUNK_WORD_LIMIT[chunkMode];

  if (Array.isArray(data.words) && data.words.length > 0) {
    const cues: ParsedSrtCue[] = [];
    for (let i = 0; i < data.words.length; i += maxWords) {
      const slice = data.words.slice(i, i + maxWords);
      const text = slice.map((w) => w.word.trim()).join(' ').trim();
      if (!text) continue;
      const startTime = Number(Math.max(0, slice[0].start).toFixed(2));
      const endTime = Number(Math.max(startTime + 0.45, slice[slice.length - 1].end).toFixed(2));
      cues.push({ startTime, endTime, text });
    }
    if (cues.length > 0) return { cues, usedModel };
  }

  if (Array.isArray(data.segments) && data.segments.length > 0) {
    const cues: ParsedSrtCue[] = [];
    for (const seg of data.segments) {
      const chunks = chunkUrduText(seg.text || '', maxWords);
      if (chunks.length === 0) continue;
      const segDur = Math.max(0.5, seg.end - seg.start);
      const step = segDur / chunks.length;
      chunks.forEach((text, idx) => {
        const st = Number((seg.start + idx * step).toFixed(2));
        const en = Number(Math.max(st + 0.4, seg.start + (idx + 1) * step - 0.04).toFixed(2));
        cues.push({ startTime: st, endTime: en, text });
      });
    }
    if (cues.length > 0) return { cues, usedModel };
  }

  if (data.text) {
    return {
      cues: smartGenerateUrduCaptions({
        script: data.text,
        totalDuration: extracted.duration,
        chunkMode,
        autoRomanToUrdu: false,
        speechSegments: extracted.speechSegments,
      }),
      usedModel,
    };
  }

  throw new Error('No Urdu speech detected in the video audio.');
}

function blobToBase64Raw(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Audio encoding failed'));
    reader.onload = () => {
      const s = String(reader.result || '');
      const i = s.indexOf(',');
      resolve(i >= 0 ? s.slice(i + 1) : s);
    };
    reader.readAsDataURL(blob);
  });
}

/** Direct AI Urdu Video Audio Transcription via dynamically detected Gemini model (with automatic model fallback!) */
export async function transcribeUrduWithGemini(params: {
  videoUrl: string;
  apiKey: string;
  model?: string;
  fallbackModels?: string[];
  chunkMode: CaptionChunkMode;
  onProgress?: (pct: number, msg: string) => void;
  onDetectedModelChange?: (modelId: string, label: string, all: DetectedAIModel[]) => void;
}): Promise<{ cues: ParsedSrtCue[]; usedModel: string }> {
  const { videoUrl, apiKey, chunkMode, onProgress, onDetectedModelChange } = params;
  const extracted = await extractVideoAudio(videoUrl, onProgress);

  // Build candidate model list: configured model first, else live auto-detect from user's API key!
  let candidateIds: string[] = [];
  if (params.model?.trim()) {
    candidateIds.push(params.model.trim());
  }
  if (params.fallbackModels?.length) {
    for (const id of params.fallbackModels) {
      if (!candidateIds.includes(id)) candidateIds.push(id);
    }
  }
  if (candidateIds.length === 0) {
    onProgress?.(73, 'Auto-detecting best free Gemini model for your key...');
    const detected = await analyzeApiKeyAndDetectModels('gemini', apiKey);
    candidateIds = [detected.activeModel, ...detected.availableModels.map((m) => m.id)].filter(
      (v, i, a) => a.indexOf(v) === i
    );
    onDetectedModelChange?.(detected.activeModel, detected.activeLabel, detected.availableModels);
  }

  const base64Audio = await blobToBase64Raw(extracted.wavBlob);
  const maxWords = CHUNK_WORD_LIMIT[chunkMode];

  const prompt = `Listen carefully to this audio (duration ${extracted.duration.toFixed(
    1
  )}s) and transcribe all spoken words accurately into natural Urdu script (اردو رسم الخط — NEVER Roman Urdu).
Split captions into concise readable chunks of at most ${maxWords} words each with accurate start and end timestamps in seconds.
Return ONLY valid JSON array in this exact format:
[{"start": 0.2, "end": 2.1, "text": "اردو کیپشن یہاں"}]`;

  let lastError = 'Gemini transcription failed';
  const tryModels = candidateIds.slice(0, 4);

  for (let attempt = 0; attempt < tryModels.length; attempt++) {
    const modelId = tryModels[attempt];
    onProgress?.(78 + attempt * 4, `Transcribing Urdu with ${modelId}...`);

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelId
    )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { inline_data: { mime_type: 'audio/wav', data: base64Audio } },
              { text: prompt },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    });

    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      lastError = `${modelId}: ${errJson?.error?.message || `HTTP ${res.status}`}`;
      // Auto-retry next detected model on 404 (retired), 400 (unsupported input), or 429 (quota)
      if ([400, 403, 404, 429].includes(res.status)) continue;
      throw new Error(lastError);
    }

    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as { start: number; end: number; text: string }[];

    onProgress?.(96, 'Formatting Urdu captions...');
    const cues: ParsedSrtCue[] = parsed
      .filter((item) => item && typeof item.text === 'string' && item.text.trim())
      .map((item) => {
        const startTime = Number(Math.max(0, Number(item.start) || 0).toFixed(2));
        const endTime = Number(
          Math.min(extracted.duration, Math.max(startTime + 0.45, Number(item.end) || startTime + 1.8)).toFixed(2)
        );
        return { startTime, endTime, text: item.text.trim() };
      });

    if (cues.length > 0) {
      return { cues, usedModel: modelId };
    }
    lastError = 'No Urdu speech detected in the audio.';
  }

  throw new Error(lastError);
}

/* ==================== LIVE MICROPHONE URDU AUTO-CAPTIONER ==================== */

export function isLiveSpeechSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export interface LiveAutoCaptionSession {
  stop: () => void;
}

export function startLiveUrduAutoCaption(params: {
  getVideoTime: () => number;
  maxWordsPerCue: number;
  onInterim: (urduText: string) => void;
  onCommitCue: (cue: ParsedSrtCue) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): LiveAutoCaptionSession | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<
    string,
    new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: (ev: {
        resultIndex: number;
        results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>;
      }) => void;
      onerror: (ev: { error?: string }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    }
  >;
  const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!SpeechRec) {
    params.onError('Live mic speech recognition is not available on this browser.');
    return null;
  }

  let stopped = false;
  let phraseStart = params.getVideoTime();
  const rec = new SpeechRec();
  rec.lang = 'ur-PK';
  rec.continuous = true;
  rec.interimResults = true;

  rec.onresult = (ev) => {
    let interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const res = ev.results[i];
      const text = res[0]?.transcript?.trim() || '';
      if (!text) continue;

      if (res.isFinal) {
        const now = params.getVideoTime();
        const startT = Number(Math.max(0, Math.min(phraseStart, now - 0.5)).toFixed(2));
        const endT = Number(Math.max(startT + 0.8, now + 0.25).toFixed(2));
        const chunks = chunkUrduText(text, params.maxWordsPerCue);
        const step = (endT - startT) / Math.max(1, chunks.length);
        chunks.forEach((chunk, idx) => {
          const st = Number((startT + idx * step).toFixed(2));
          const en = Number(Math.max(st + 0.5, startT + (idx + 1) * step - 0.04).toFixed(2));
          params.onCommitCue({ startTime: st, endTime: en, text: chunk });
        });
        phraseStart = now;
        params.onInterim('');
      } else {
        if (!interim) phraseStart = params.getVideoTime();
        interim += (interim ? ' ' : '') + text;
      }
    }
    if (interim) params.onInterim(interim);
  };

  rec.onerror = (ev) => {
    if (ev.error === 'no-speech') return;
    stopped = true;
    params.onError(
      ev.error === 'not-allowed'
        ? 'Microphone permission denied — allow mic access to auto-caption.'
        : `Voice recognition stopped (${ev.error || 'error'})`
    );
    params.onEnd();
  };

  rec.onend = () => {
    if (!stopped) {
      try {
        rec.start();
        return;
      } catch {
        // fall through
      }
    }
    params.onEnd();
  };

  try {
    rec.start();
  } catch {
    params.onError('Could not start microphone listening.');
    return null;
  }

  return {
    stop: () => {
      stopped = true;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    },
  };
}
