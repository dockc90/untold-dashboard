import { NextResponse } from 'next/server';
import {
  DEFAULT_GEMINI_TTS_MODEL,
  GEMINI_TTS_MODELS,
  GoogleTtsError,
  clampServerTtsText,
  synthesizeGoogleServerTts,
} from '@/lib/googleTts';

function readHeaderGeminiKey(request: Request): string {
  return (request.headers.get('x-goog-api-key') || '').trim();
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const headerKey = readHeaderGeminiKey(request);

    if (searchParams.get('check') === '1') {
      return NextResponse.json({
        configured: Boolean(headerKey || process.env.GEMINI_API_KEY?.trim()),
        provider: 'google',
        defaultModel: DEFAULT_GEMINI_TTS_MODEL,
        models: [...GEMINI_TTS_MODELS],
      });
    }

    const withTimestamps = searchParams.get('with_timestamps') === 'true';
    const rawText = searchParams.get('text') || '';
    const cleanText = clampServerTtsText(rawText, withTimestamps);
    const voiceId =
      searchParams.get('voice_id') ||
      searchParams.get('voice') ||
      searchParams.get('reference_id');
    const modelId = searchParams.get('model_id') || searchParams.get('model');
    const style = searchParams.get('style') ?? searchParams.get('tts_style');

    if (!cleanText) {
      return NextResponse.json({ error: '합성할 대본 텍스트가 필요합니다.' }, { status: 400 });
    }

    const result = await synthesizeGoogleServerTts({
      text: cleanText,
      voiceId,
      modelId,
      style,
      apiKey: headerKey || undefined,
    });

    if (withTimestamps) {
      return NextResponse.json(
        {
          audio_base64: result.audioBuffer.toString('base64'),
          mime_type: result.mimeType,
          alignment: null,
          duration_sec: result.durationSec,
          model_id: result.modelId,
          voice: result.voiceName,
        },
        {
          headers: {
            'Cache-Control': 'public, max-age=86400',
            'X-TTS-Engine': `Google-${result.modelId}`,
            'X-TTS-Voice': result.voiceName,
          },
        }
      );
    }

    return new Response(new Uint8Array(result.audioBuffer), {
      status: 200,
      headers: {
        'Content-Type': result.mimeType,
        'Content-Length': String(result.audioBuffer.byteLength),
        'Cache-Control': 'public, max-age=86400',
        'X-TTS-Engine': `Google-${result.modelId}`,
        'X-TTS-Voice': result.voiceName,
      },
    });
  } catch (err: unknown) {
    if (err instanceof GoogleTtsError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'TTS generation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const headerKey = readHeaderGeminiKey(request);
    const withTimestamps = body.with_timestamps === true || body.with_timestamps === 'true';
    const rawText = typeof body.text === 'string' ? body.text : '';
    const cleanText = clampServerTtsText(rawText, withTimestamps);
    const voiceId =
      (typeof body.voice_id === 'string' && body.voice_id) ||
      (typeof body.voice === 'string' && body.voice) ||
      (typeof body.reference_id === 'string' && body.reference_id) ||
      null;
    const modelId =
      (typeof body.model_id === 'string' && body.model_id) ||
      (typeof body.model === 'string' && body.model) ||
      null;
    const style =
      typeof body.style === 'string'
        ? body.style
        : typeof body.tts_style === 'string'
          ? body.tts_style
          : null;

    if (!cleanText) {
      return NextResponse.json({ error: '합성할 대본 텍스트가 필요합니다.' }, { status: 400 });
    }

    const result = await synthesizeGoogleServerTts({
      text: cleanText,
      voiceId,
      modelId,
      style,
      apiKey: headerKey || undefined,
    });

    if (withTimestamps) {
      return NextResponse.json(
        {
          audio_base64: result.audioBuffer.toString('base64'),
          mime_type: result.mimeType,
          alignment: null,
          duration_sec: result.durationSec,
          model_id: result.modelId,
          voice: result.voiceName,
        },
        {
          headers: {
            'Cache-Control': 'public, max-age=86400',
            'X-TTS-Engine': `Google-${result.modelId}`,
            'X-TTS-Voice': result.voiceName,
          },
        }
      );
    }

    return new Response(new Uint8Array(result.audioBuffer), {
      status: 200,
      headers: {
        'Content-Type': result.mimeType,
        'Content-Length': String(result.audioBuffer.byteLength),
        'Cache-Control': 'public, max-age=86400',
        'X-TTS-Engine': `Google-${result.modelId}`,
        'X-TTS-Voice': result.voiceName,
      },
    });
  } catch (err: unknown) {
    if (err instanceof GoogleTtsError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : 'TTS generation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
