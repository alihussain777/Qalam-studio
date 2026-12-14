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

/** Encode mono Float32 PCM samples into a compact 16-bit PCM WAV Blob */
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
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

/** Detect active speech bursts vs silent gaps from mono audio samples via adaptive RMS energy */
export function detectSpeechSegments(samples: Float32Array, sampleRate: number): SpeechSegment[] {
  const frameSize = Math.floor(sampleRate * 0.08); // 80ms frames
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

  // Merge segments separated by tiny pauses (< 0.45s) and drop micro-clicks (< 0.25s)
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

/** Extract real audio track from an uploaded video URL -> compact 16kHz mono WAV + speech windows */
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
  onProgress?.(72, `Detected ${speechSegments.length || 1} speech segment(s)`);

  return { wavBlob, duration, speechSegments };
}

/** Split an Urdu/multilingual text into crisp CapCut-style chunks */
function chunkUrduText(text: string, maxWords: number): string[] {
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const para of paragraphs) {
    // Also respect Urdu sentence stops (۔ ؟ !)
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

/**
 * Offline Smart Urdu Auto-Captioner:
 * - Auto-converts Roman Urdu -> Urdu script when enabled
 * - Chunks into punchy Reels (3w) / Balanced (6w) / Full-line captions
 * - Aligns captions directly to detected spoken audio bursts when video speech segments exist!
 */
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

  // Use real detected audio speech bursts when available!
  const windows: SpeechSegment[] =
    speechSegments && speechSegments.length > 0
      ? speechSegments
      : [{ start: 0.15, end: Math.max(1.5, safeDur - 0.15) }];

  const totalSpeechTime = windows.reduce((sum, w) => sum + Math.max(0.2, w.end - w.start), 0);
  const totalWeight = chunks.reduce((sum, c) => sum + Math.max(5, c.length), 0);

  // Helper: map a speech-elapsed offset (0..totalSpeechTime) into real video timestamp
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

/** Direct AI Urdu Video Audio Transcription via Groq Whisper Large v3 (free tier available at console.groq.com) */
export async function transcribeUrduWithGroq(params: {
  videoUrl: string;
  apiKey: string;
  chunkMode: CaptionChunkMode;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<ParsedSrtCue[]> {
  const { videoUrl, apiKey, chunkMode, onProgress } = params;
  const extracted = await extractVideoAudio(videoUrl, onProgress);

  onProgress?.(78, 'Transcribing Urdu audio with Whisper AI...');
  const form = new FormData();
  form.append('file', extracted.wavBlob, 'audio.wav');
  form.append('model', 'whisper-large-v3');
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
    throw new Error(`Groq Whisper error (${res.status}): ${errText.slice(0, 120) || 'Check API key'}`);
  }

  const data = (await res.json()) as {
    text?: string;
    words?: { word: string; start: number; end: number }[];
    segments?: { text: string; start: number; end: number }[];
  };

  onProgress?.(95, 'Syncing Urdu caption timings...');
  const maxWords = CHUNK_WORD_LIMIT[chunkMode];

  // Prefer word-level timestamps for razor-sharp Reels/TikTok syncing!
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
    if (cues.length > 0) return cues;
  }

  // Fallback to segment-level timestamps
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
    if (cues.length > 0) return cues;
  }

  if (data.text) {
    return smartGenerateUrduCaptions({
      script: data.text,
      totalDuration: extracted.duration,
      chunkMode,
      autoRomanToUrdu: false,
      speechSegments: extracted.speechSegments,
    });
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

/** Direct AI Urdu Video Audio Transcription via Google Gemini 2.5 Flash */
export async function transcribeUrduWithGemini(params: {
  videoUrl: string;
  apiKey: string;
  chunkMode: CaptionChunkMode;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<ParsedSrtCue[]> {
  const { videoUrl, apiKey, chunkMode, onProgress } = params;
  const extracted = await extractVideoAudio(videoUrl, onProgress);

  onProgress?.(78, 'Generating synced Urdu captions with Gemini AI...');
  const base64Audio = await blobToBase64Raw(extracted.wavBlob);
  const maxWords = CHUNK_WORD_LIMIT[chunkMode];

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey.trim()
  )}`;

  const prompt = `Listen carefully to this audio (duration ${extracted.duration.toFixed(
    1
  )}s) and transcribe all spoken words accurately into natural Urdu script (اردو رسم الخط — NEVER Roman Urdu).
Split captions into concise readable chunks of at most ${maxWords} words each with accurate start and end timestamps in seconds.
Return ONLY valid JSON array in this exact format:
[{"start": 0.2, "end": 2.1, "text": "اردو کیپشن یہاں"}]`;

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
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 120) || 'Check API key'}`);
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

  if (cues.length === 0) {
    throw new Error('No Urdu speech detected in the audio.');
  }
  return cues;
}

/** Check if Web Speech API is supported for real-time Urdu voice auto-captioning */
export function isLiveSpeechSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export interface LiveAutoCaptionSession {
  stop: () => void;
}

/** Starts continuous Urdu (`ur-PK`) live voice auto-captioning synced directly to the video clock */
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
      // Auto-restart while user hasn't pressed Stop so long videos keep captioning smoothly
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
