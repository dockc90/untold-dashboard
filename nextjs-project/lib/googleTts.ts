import { GoogleGenAI } from '@google/genai';

export const GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
] as const;

export type GeminiTtsModelId = (typeof GEMINI_TTS_MODELS)[number];

export const DEFAULT_GEMINI_TTS_MODEL: GeminiTtsModelId = 'gemini-3.8-flash-tts';

export const OFFICIAL_GEMINI_VOICES = [
  'Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir', 'Leda', 'Orus', 'Aoede',
  'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba',
  'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar',
  'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi',
  'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat',
] as const;

export type OfficialGeminiVoiceName = (typeof OFFICIAL_GEMINI_VOICES)[number];

const OFFICIAL_VOICE_LOWER_MAP = new Map<string, OfficialGeminiVoiceName>(
  OFFICIAL_GEMINI_VOICES.map((name) => [name.toLowerCase(), name])
);

/**
 * Legacy ElevenLabs voice IDs & voice-1..voice-15 aliases mapped to the closest
 * official Google Gemini 3.8 TTS voice for seamless backwards compatibility
 * with previously saved projects in localStorage / Supabase.
 */
export const LEGACY_VOICE_ID_MAP: Record<string, OfficialGeminiVoiceName> = {
  // Legacy ElevenLabs premade voice IDs (16 curated personas)
  JBFqnCBsd6RMkjVDRZzb: 'Orus',       // George -> warm documentary storyteller
  pNInz6obpgDQGcFmaJgB: 'Fenrir',     // Adam -> charismatic cinematic documentary
  nPczCjzI2devNBz1zQrb: 'Charon',     // Brian -> deep resonant documentary
  EXAVITQu4vr4xnSDxMaL: 'Gacrux',     // Sarah -> mature reassuring female documentary
  onwK4e9ZLuTAKqWW03F9: 'Rasalgethi', // Daniel -> steady investigative broadcaster
  Xb7hH8MSUJpSbSDYk0k2: 'Erinome',    // Alice -> crisp knowledge educator
  TX3LPaxmHKxFdv7VOQHJ: 'Puck',       // Liam -> fast-paced dopamine shorts
  pqHfZKP75CvOlQylNhV4: 'Alnilam',    // Bill -> authoritative history/philosophy
  cjVigY5qzO86Huf0OWal: 'Schedar',    // Eric -> smooth business storyteller
  cgSgspJ2msm6clMCkdW9: 'Sulafat',    // Jessica -> warm cozy healing
  IKne3meq5aSn9XLyUdCD: 'Iapetus',    // Charlie -> energetic confident sports
  pFZP5JQG7iQjIQuC4Bku: 'Leda',       // Lily -> lyrical cinematic drama
  CwhRBWXzGAHq8TQ4Fs17: 'Achird',     // Roger -> natural casual talk
  hpp4J3VqNfWAUOO0d1Us: 'Kore',       // Bella -> clear professional interviewer
  FGY2WhTYpPnrIDTdsKH5: 'Zephyr',     // Laura -> bright energetic entertainment
  N2lVS1w4EtoT3dr4eOWO: 'Algenib',    // Callum -> husky suspense/mystery

  // Legacy short aliases (voice-1..voice-15)
  'voice-1': 'Orus',
  'voice-2': 'Puck',
  'voice-3': 'Sulafat',
  'voice-4': 'Achird',
  'voice-5': 'Erinome',
  'voice-6': 'Fenrir',
  'voice-7': 'Kore',
  'voice-8': 'Schedar',
  'voice-9': 'Leda',
  'voice-10': 'Algenib',
  'voice-11': 'Zephyr',
  'voice-12': 'Iapetus',
  'voice-13': 'Charon',
  'voice-14': 'Gacrux',
  'voice-15': 'Rasalgethi',
};

export const DEFAULT_VOICE_STYLE_HINTS: Partial<Record<OfficialGeminiVoiceName, string>> = {
  Orus: '따뜻하고 묵직한 인간극장 다큐멘터리 내레이션, 자연스러운 호흡과 깊은 여운',
  Fenrir: '단호하고 카리스마 있는 역경 극복 시네마틱 다큐 내레이션',
  Charon: '깊은 저음과 품격 있는 안정감의 인물 탐구 다큐 내레이션',
  Gacrux: '성숙하고 단정하며 신뢰감을 주는 여성 다큐멘터리 내레이션',
  Rasalgethi: '명확하고 지적인 탐사보도 팩트 전달 톤',
  Erinome: '맑고 또렷하며 귀에 쏙 박히는 지식·인사이트 해설 톤',
  Puck: '첫 1초 만에 꽂히는 속도감 있고 텐션 높은 숏폼 도파민 내레이션',
  Alnilam: '연륜과 통찰이 담긴 묵직한 역사·철학 다큐 내레이션',
  Schedar: '부드럽고 설득력 있는 비즈니스·스타트업 프레젠테이션 톤',
  Sulafat: '포근하고 따뜻한 감성 힐링 일상 공감 내레이션',
  Iapetus: '박진감 넘치고 자신감 있는 스포츠 영웅 다큐 내레이션',
  Leda: '감미롭고 서정적인 시네마틱 감성 드라마 내레이션',
  Achird: '과장 없이 담백하고 친구와 대화하듯 편안한 비하인드 토크',
  Kore: '세련되고 또렷하며 설득력 있는 프로페셔널 내레이션',
  Zephyr: '유쾌하고 생동감 넘치는 엔터테인먼트 숏폼 내레이션',
  Algenib: '허스키하고 긴장감 넘치는 스릴러·미스터리 내레이션',
};

export interface ResolvedGeminiVoice {
  voiceName: OfficialGeminiVoiceName;
  defaultStyle: string;
}

export function resolveGeminiTtsVoice(rawId?: string | null): ResolvedGeminiVoice {
  const trimmed = (rawId || '').trim();
  if (trimmed) {
    const stripped = trimmed.replace(/^gemini:/i, '');
    const exactLegacy = LEGACY_VOICE_ID_MAP[stripped] || LEGACY_VOICE_ID_MAP[trimmed];
    if (exactLegacy) {
      return {
        voiceName: exactLegacy,
        defaultStyle: DEFAULT_VOICE_STYLE_HINTS[exactLegacy] || '자연스럽고 또렷한 한국어 내레이션',
      };
    }
    const official = OFFICIAL_VOICE_LOWER_MAP.get(stripped.toLowerCase());
    if (official) {
      return {
        voiceName: official,
        defaultStyle: DEFAULT_VOICE_STYLE_HINTS[official] || '자연스럽고 또렷한 한국어 내레이션',
      };
    }
  }
  return {
    voiceName: 'Orus',
    defaultStyle: DEFAULT_VOICE_STYLE_HINTS.Orus!,
  };
}

export function resolveGeminiTtsModel(rawModel?: string | null): GeminiTtsModelId {
  const cleaned = (rawModel || '').trim().toLowerCase();
  if (cleaned === 'gemini-3.8-flash-lite-tts') {
    return 'gemini-3.8-flash-lite-tts';
  }
  return DEFAULT_GEMINI_TTS_MODEL;
}

/**
 * Clamp single-request server TTS text to stay safely beneath Vercel's 4.5 MB
 * Serverless Function response payload cap (24 kHz 16-bit mono WAV = 48 KB/sec).
 */
export function clampServerTtsText(rawText: string, withTimestampsJson: boolean): string {
  const maxChars = withTimestampsJson ? 450 : 650;
  return (rawText || '').trim().slice(0, maxChars);
}

export interface GeminiTtsInteractionPayload {
  model: GeminiTtsModelId;
  store: false;
  input: Array<{
    type: 'user_input';
    content: Array<{
      type: 'text';
      text: string;
      annotations?: Array<{
        type: 'speech_metadata';
        style: string;
      }>;
    }>;
  }>;
  response_format: { type: 'audio' };
  generation_config: {
    speech_config: Array<{ voice: OfficialGeminiVoiceName }>;
  };
}

export function buildGeminiTtsInteractionPayload(params: {
  text: string;
  voiceName: OfficialGeminiVoiceName;
  modelId: GeminiTtsModelId;
  style?: string | null;
}): GeminiTtsInteractionPayload {
  const cleanStyle = (params.style || '').trim();
  return {
    model: params.modelId,
    store: false,
    input: [
      {
        type: 'user_input',
        content: [
          {
            type: 'text',
            text: params.text,
            ...(cleanStyle
              ? {
                  annotations: [
                    {
                      type: 'speech_metadata' as const,
                      style: cleanStyle,
                    },
                  ],
                }
              : {}),
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: params.voiceName }],
    },
  };
}

export function extractInteractionAudio(
  interaction: unknown
): { data: string; mimeType: string } | null {
  if (!interaction || typeof interaction !== 'object') return null;
  const obj = interaction as {
    output_audio?: { data?: string; mime_type?: string };
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; mime_type?: string }>;
    }>;
  };

  if (obj.output_audio?.data) {
    return {
      data: obj.output_audio.data,
      mimeType: obj.output_audio.mime_type || 'audio/wav',
    };
  }

  if (Array.isArray(obj.steps)) {
    for (let i = obj.steps.length - 1; i >= 0; i--) {
      const step = obj.steps[i];
      if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
      for (let j = step.content.length - 1; j >= 0; j--) {
        const block = step.content[j];
        if (block?.type === 'audio' && block.data) {
          return {
            data: block.data,
            mimeType: block.mime_type || 'audio/wav',
          };
        }
      }
    }
  }

  return null;
}

export function wrapPcm16ToWav(
  pcmBuffer: Buffer,
  sampleRate = 24000,
  channels = 1
): Buffer {
  const bitsPerSample = 16;
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcmBuffer.byteLength, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcmBuffer.byteLength, 40);

  return Buffer.concat([header, pcmBuffer]);
}

export function extractWavDurationSec(wavBuffer: Buffer): number | null {
  if (wavBuffer.byteLength < 44) return null;
  if (
    wavBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
    wavBuffer.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return null;
  }
  const byteRate = wavBuffer.readUInt32LE(28);
  if (!byteRate || byteRate <= 0) return null;

  let offset = 12;
  while (offset + 8 <= wavBuffer.byteLength) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    if (chunkId === 'data') {
      const actualBytes = Math.min(chunkSize, wavBuffer.byteLength - (offset + 8));
      return actualBytes > 0 ? Number((actualBytes / byteRate).toFixed(2)) : null;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  return Number(((wavBuffer.byteLength - 44) / byteRate).toFixed(2));
}

export class GoogleTtsError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'GoogleTtsError';
    this.status = status;
  }
}

function classifyHttpStatus(err: unknown): number {
  const anyErr = err as { status?: number; code?: number; message?: string };
  const explicit = Number(anyErr?.status || anyErr?.code || 0);
  if (explicit === 401 || explicit === 403 || explicit === 429 || explicit === 400) {
    return explicit;
  }
  const msg = String(anyErr?.message || err || '').toLowerCase();
  if (msg.includes('api key') || msg.includes('api_key_invalid') || msg.includes('unauthenticated')) {
    return 401;
  }
  if (msg.includes('permission_denied') || msg.includes('forbidden')) {
    return 403;
  }
  if (msg.includes('quota') || msg.includes('rate_limit') || msg.includes('resource_exhausted')) {
    return 429;
  }
  return 502;
}

export interface SynthesizeGoogleServerTtsResult {
  audioBuffer: Buffer;
  mimeType: string;
  modelId: GeminiTtsModelId;
  voiceName: OfficialGeminiVoiceName;
  durationSec: number | null;
}

export async function synthesizeGoogleServerTts(params: {
  text: string;
  voiceId?: string | null;
  modelId?: string | null;
  style?: string | null;
  apiKey?: string | null;
}): Promise<SynthesizeGoogleServerTtsResult> {
  const cleanText = (params.text || '').trim();
  if (!cleanText) {
    throw new GoogleTtsError(400, '합성할 대본 텍스트가 비어 있습니다.');
  }

  const resolvedApiKey = (params.apiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!resolvedApiKey) {
    throw new GoogleTtsError(
      401,
      'GEMINI_API_KEY가 설정되지 않았습니다. 상단 [API 설정]에서 Gemini 키를 입력하거나 서버 환경변수를 확인해 주세요.'
    );
  }

  const { voiceName, defaultStyle } = resolveGeminiTtsVoice(params.voiceId);
  const requestedModel = resolveGeminiTtsModel(params.modelId);
  const effectiveStyle =
    params.style !== undefined && params.style !== null
      ? String(params.style).trim()
      : defaultStyle;

  const modelChain: GeminiTtsModelId[] = Array.from(
    new Set([requestedModel, ...GEMINI_TTS_MODELS])
  );

  const client = new GoogleGenAI({
    apiKey: resolvedApiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  let lastStatus = 502;
  let lastMessage = 'Google Gemini 3.8 TTS 음성을 생성하지 못했습니다.';

  for (const modelId of modelChain) {
    try {
      const payload = buildGeminiTtsInteractionPayload({
        text: cleanText,
        voiceName,
        modelId,
        style: effectiveStyle,
      });

      const interaction = await client.interactions.create(
        payload as unknown as Parameters<typeof client.interactions.create>[0]
      );

      const extracted = extractInteractionAudio(interaction);
      if (!extracted?.data) {
        lastStatus = 502;
        lastMessage = `Google TTS(${modelId}) 오디오 응답이 비어 있습니다.`;
        continue;
      }

      const rawBytes = Buffer.from(extracted.data, 'base64');
      const lowerMime = extracted.mimeType.toLowerCase();
      const hasRiffHeader =
        rawBytes.byteLength >= 12 &&
        rawBytes.toString('ascii', 0, 4) === 'RIFF' &&
        rawBytes.toString('ascii', 8, 12) === 'WAVE';

      let audioBuffer: Buffer;
      let mimeType: string;
      if (hasRiffHeader || lowerMime.includes('wav')) {
        audioBuffer = rawBytes;
        mimeType = 'audio/wav';
      } else if (lowerMime.includes('l16') || lowerMime.includes('pcm')) {
        const rateMatch = lowerMime.match(/rate=(\d+)/);
        const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
        audioBuffer = wrapPcm16ToWav(rawBytes, sampleRate, 1);
        mimeType = 'audio/wav';
      } else {
        audioBuffer = rawBytes;
        mimeType = extracted.mimeType || 'audio/wav';
      }

      const durationSec = extractWavDurationSec(audioBuffer);
      return {
        audioBuffer,
        mimeType,
        modelId,
        voiceName,
        durationSec,
      };
    } catch (err) {
      const status = classifyHttpStatus(err);
      const message = err instanceof Error ? err.message : String(err);
      lastStatus = status;
      lastMessage = message;
      // Do not retry alternate models on authentication/key errors
      if (status === 401 || status === 403) {
        throw new GoogleTtsError(
          status,
          'Gemini API 키가 유효하지 않거나 권한이 없습니다. 상단 [API 설정]에서 키를 확인해 주세요.'
        );
      }
    }
  }

  throw new GoogleTtsError(lastStatus, lastMessage);
}
