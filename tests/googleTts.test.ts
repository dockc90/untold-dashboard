import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GEMINI_TTS_MODEL,
  GEMINI_TTS_MODELS,
  OFFICIAL_GEMINI_VOICES,
  buildGeminiTtsInteractionPayload,
  clampServerTtsText,
  extractInteractionAudio,
  extractWavDurationSec,
  resolveGeminiTtsModel,
  resolveGeminiTtsVoice,
  wrapPcm16ToWav,
} from '../nextjs-project/lib/googleTts.ts';
import {
  ALL_GOOGLE_VOICE_OPTIONS,
  VOICE_OPTIONS,
  resolveVoiceOption,
} from '../src/data/voices.ts';

describe('googleTts shared module', () => {
  it('resolves canonical Gemini 30 voices, gemini: prefix, legacy ElevenLabs IDs, and voice-N aliases', () => {
    assert.equal(OFFICIAL_GEMINI_VOICES.length, 30);

    // Canonical names (case-insensitive)
    assert.equal(resolveGeminiTtsVoice('Kore').voiceName, 'Kore');
    assert.equal(resolveGeminiTtsVoice('aoede').voiceName, 'Aoede');
    assert.equal(resolveGeminiTtsVoice('gemini:Orus').voiceName, 'Orus');
    assert.equal(resolveGeminiTtsVoice('Umbriel').voiceName, 'Umbriel');

    // Legacy ElevenLabs IDs
    assert.equal(resolveGeminiTtsVoice('JBFqnCBsd6RMkjVDRZzb').voiceName, 'Orus');
    assert.equal(resolveGeminiTtsVoice('pNInz6obpgDQGcFmaJgB').voiceName, 'Fenrir');
    assert.equal(resolveGeminiTtsVoice('nPczCjzI2devNBz1zQrb').voiceName, 'Charon');
    assert.equal(resolveGeminiTtsVoice('EXAVITQu4vr4xnSDxMaL').voiceName, 'Gacrux');
    assert.equal(resolveGeminiTtsVoice('onwK4e9ZLuTAKqWW03F9').voiceName, 'Rasalgethi');
    assert.equal(resolveGeminiTtsVoice('Xb7hH8MSUJpSbSDYk0k2').voiceName, 'Erinome');
    assert.equal(resolveGeminiTtsVoice('TX3LPaxmHKxFdv7VOQHJ').voiceName, 'Puck');
    assert.equal(resolveGeminiTtsVoice('pqHfZKP75CvOlQylNhV4').voiceName, 'Alnilam');
    assert.equal(resolveGeminiTtsVoice('cjVigY5qzO86Huf0OWal').voiceName, 'Schedar');
    assert.equal(resolveGeminiTtsVoice('cgSgspJ2msm6clMCkdW9').voiceName, 'Sulafat');
    assert.equal(resolveGeminiTtsVoice('IKne3meq5aSn9XLyUdCD').voiceName, 'Iapetus');
    assert.equal(resolveGeminiTtsVoice('pFZP5JQG7iQjIQuC4Bku').voiceName, 'Leda');
    assert.equal(resolveGeminiTtsVoice('CwhRBWXzGAHq8TQ4Fs17').voiceName, 'Achird');
    assert.equal(resolveGeminiTtsVoice('hpp4J3VqNfWAUOO0d1Us').voiceName, 'Kore');
    assert.equal(resolveGeminiTtsVoice('FGY2WhTYpPnrIDTdsKH5').voiceName, 'Zephyr');
    assert.equal(resolveGeminiTtsVoice('N2lVS1w4EtoT3dr4eOWO').voiceName, 'Algenib');

    // Legacy voice-1..voice-15 aliases
    assert.equal(resolveGeminiTtsVoice('voice-1').voiceName, 'Orus');
    assert.equal(resolveGeminiTtsVoice('voice-2').voiceName, 'Puck');
    assert.equal(resolveGeminiTtsVoice('voice-6').voiceName, 'Fenrir');
    assert.equal(resolveGeminiTtsVoice('voice-15').voiceName, 'Rasalgethi');

    // Fallback for unknown or empty
    assert.equal(resolveGeminiTtsVoice('').voiceName, 'Orus');
    assert.equal(resolveGeminiTtsVoice('non-existent-id').voiceName, 'Orus');
  });

  it('normalizes TTS models strictly to supported Gemini 3.8 TTS models', () => {
    assert.deepEqual([...GEMINI_TTS_MODELS], ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);
    assert.equal(DEFAULT_GEMINI_TTS_MODEL, 'gemini-3.8-flash-tts');
    assert.equal(resolveGeminiTtsModel('gemini-3.8-flash-tts'), 'gemini-3.8-flash-tts');
    assert.equal(resolveGeminiTtsModel('gemini-3.8-flash-lite-tts'), 'gemini-3.8-flash-lite-tts');
    // Deprecated / legacy models upgrade to default 3.8 Flash TTS
    assert.equal(resolveGeminiTtsModel('eleven_v4'), 'gemini-3.8-flash-tts');
    assert.equal(resolveGeminiTtsModel('eleven_multilingual_v2'), 'gemini-3.8-flash-tts');
    assert.equal(resolveGeminiTtsModel('gemini-2.5-flash-preview-tts'), 'gemini-3.8-flash-tts');
    assert.equal(resolveGeminiTtsModel('gemini-3.1-flash-tts-preview'), 'gemini-3.8-flash-tts');
    assert.equal(resolveGeminiTtsModel(null), 'gemini-3.8-flash-tts');
  });

  it('builds Interactions API payload with verbatim text and optional speech_metadata annotation', () => {
    const withStyle = buildGeminiTtsInteractionPayload({
      text: '안녕하세요, 다큐멘터리 테스트입니다.',
      voiceName: 'Orus',
      modelId: 'gemini-3.8-flash-tts',
      style: '따뜻하고 묵직한 다큐 내레이션',
    });

    assert.equal(withStyle.model, 'gemini-3.8-flash-tts');
    assert.equal(withStyle.store, false);
    assert.deepEqual(withStyle.response_format, { type: 'audio' });
    assert.deepEqual(withStyle.generation_config, { speech_config: [{ voice: 'Orus' }] });
    assert.equal(withStyle.input[0].type, 'user_input');
    assert.equal(withStyle.input[0].content[0].text, '안녕하세요, 다큐멘터리 테스트입니다.');
    assert.deepEqual(withStyle.input[0].content[0].annotations, [
      { type: 'speech_metadata', style: '따뜻하고 묵직한 다큐 내레이션' },
    ]);

    // Without style: no annotations field attached
    const noStyle = buildGeminiTtsInteractionPayload({
      text: '순수 대본',
      voiceName: 'Kore',
      modelId: 'gemini-3.8-flash-lite-tts',
      style: '   ',
    });
    assert.equal(noStyle.input[0].content[0].text, '순수 대본');
    assert.equal(noStyle.input[0].content[0].annotations, undefined);
  });

  it('extracts audio payload from both SDK output_audio and raw REST steps shapes', () => {
    const fromSdk = extractInteractionAudio({
      output_audio: { data: 'QUJDRA==', mime_type: 'audio/wav' },
    });
    assert.deepEqual(fromSdk, { data: 'QUJDRA==', mimeType: 'audio/wav' });

    const fromRestSteps = extractInteractionAudio({
      steps: [
        {
          type: 'model_output',
          content: [{ type: 'audio', data: 'WVlZWQ==', mime_type: 'audio/l16;rate=24000' }],
        },
      ],
    });
    assert.deepEqual(fromRestSteps, { data: 'WVlZWQ==', mimeType: 'audio/l16;rate=24000' });

    assert.equal(extractInteractionAudio({}), null);
  });

  it('wraps raw 16-bit PCM into valid RIFF/WAVE and accurately extracts WAV duration', () => {
    // 2 seconds of 24kHz 16-bit mono PCM = 24000 * 2 * 2 = 96,000 bytes
    const pcm = Buffer.alloc(96_000, 0);
    const wav = wrapPcm16ToWav(pcm, 24000, 1);

    assert.equal(wav.byteLength, 44 + pcm.byteLength);
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
    assert.equal(wav.readUInt16LE(20), 1); // PCM
    assert.equal(wav.readUInt16LE(22), 1); // Mono
    assert.equal(wav.readUInt32LE(24), 24000); // Sample rate
    assert.equal(wav.readUInt32LE(28), 48000); // Byte rate
    assert.equal(extractWavDurationSec(wav), 2);
    assert.equal(extractWavDurationSec(Buffer.from('invalid')), null);
  });

  it('enforces Vercel 4.5MB-safe text caps for JSON base64 vs binary WAV responses', () => {
    const longText = '가'.repeat(1000);
    assert.equal(clampServerTtsText(longText, true).length, 450);
    assert.equal(clampServerTtsText(longText, false).length, 650);
    assert.equal(clampServerTtsText('  짧은 문장  ', true), '짧은 문장');
  });

  it('resolves all 30 official Gemini voices and legacy ElevenLabs IDs in client voice catalog without clamping', () => {
    assert.equal(VOICE_OPTIONS.length, 16);
    assert.equal(ALL_GOOGLE_VOICE_OPTIONS.length, 30);

    // Curated voice
    const orus = resolveVoiceOption('Orus');
    assert.equal(orus.id, 'Orus');
    assert.equal(orus.provider, 'google');
    assert.equal(orus.isCurated, true);

    // Non-curated official Gemini voice MUST NOT clamp back to Orus
    const aoede = resolveVoiceOption('Aoede');
    assert.equal(aoede.id, 'Aoede');
    assert.equal(aoede.voiceId, 'Aoede');
    assert.equal(aoede.isCurated, false);

    const umbriel = resolveVoiceOption('gemini:Umbriel');
    assert.equal(umbriel.id, 'Umbriel');

    // Legacy ElevenLabs IDs & voice-N aliases map cleanly
    assert.equal(resolveVoiceOption('JBFqnCBsd6RMkjVDRZzb').id, 'Orus');
    assert.equal(resolveVoiceOption('TX3LPaxmHKxFdv7VOQHJ').id, 'Puck');
    assert.equal(resolveVoiceOption('voice-1').id, 'Orus');
    assert.equal(resolveVoiceOption('voice-7').id, 'Kore');

    // Unknown falls back to VOICE_OPTIONS[0] (Orus)
    assert.equal(resolveVoiceOption('unknown-legacy-id').id, 'Orus');
  });
});
