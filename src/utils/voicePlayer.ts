import { VoiceOption } from '../types';
import { getActiveGeminiKey } from '../services/sinsooApi';

/**
 * High-fidelity voice preview player powered by Google Gemini 3.8 TTS.
 * Synthesizes 24 kHz WAV via `/api/tts` (using user's Gemini key header or hosted server GEMINI_API_KEY)
 * with in-memory AudioBuffer caching for zero-latency instant switching between voices.
 */

let activeAudioContext: AudioContext | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let activeStopCallback: (() => void) | null = null;

// In-memory cache for decoded audio buffers
const audioBufferCache = new Map<string, AudioBuffer>();

export const stopAllVoicePreviews = () => {
  if (activeStopCallback) {
    activeStopCallback();
    activeStopCallback = null;
  }
  if (activeSourceNode) {
    try {
      activeSourceNode.stop();
      activeSourceNode.disconnect();
    } catch {}
    activeSourceNode = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
};

export interface VoicePreviewOptions {
  speedMultiplier?: number;
  modelId?: string;
  style?: string;
}

export const playDistinctVoicePreview = async (
  voice: VoiceOption,
  optionsOrSpeed: number | VoicePreviewOptions = 1.0,
  onEnd?: () => void
): Promise<() => void> => {
  stopAllVoicePreviews();

  let isCancelled = false;

  const cleanup = () => {
    isCancelled = true;
    if (activeSourceNode) {
      try {
        activeSourceNode.stop();
        activeSourceNode.disconnect();
      } catch {}
      activeSourceNode = null;
    }
    if (activeStopCallback === stopFn) {
      activeStopCallback = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    onEnd?.();
  };

  const stopFn = cleanup;
  activeStopCallback = stopFn;

  const options: VoicePreviewOptions =
    typeof optionsOrSpeed === 'number'
      ? { speedMultiplier: optionsOrSpeed }
      : optionsOrSpeed || {};

  const speedMultiplier = options.speedMultiplier || 1.0;
  const modelId = options.modelId || voice.model || 'gemini-3.8-flash-tts';
  const style = (options.style ?? voice.styleHint ?? '').trim();

  // Priority 1: High-Fidelity Web Audio API with Google Gemini 3.8 TTS
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      if (!activeAudioContext || activeAudioContext.state === 'closed') {
        activeAudioContext = new AudioContextClass();
      }
      if (activeAudioContext.state === 'suspended') {
        await activeAudioContext.resume();
      }

      const text = voice.sampleNarration.trim();
      const voiceId = voice.voiceId || voice.id;
      const cacheKey = `${voiceId}_${modelId}_${style}_${text}`;
      let audioBuffer = audioBufferCache.get(cacheKey);

      if (!audioBuffer) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const userKey = getActiveGeminiKey();
        if (userKey) headers['x-goog-api-key'] = userKey;

        const res = await fetch('/api/tts', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            text,
            voice_id: voiceId,
            model_id: modelId,
            style,
          }),
        });
        if (!res.ok || isCancelled) {
          throw new Error(`Google TTS preview failed (${res.status})`);
        }
        const arrayBuf = await res.arrayBuffer();
        if (isCancelled) return stopFn;

        audioBuffer = await activeAudioContext.decodeAudioData(arrayBuf);
        audioBufferCache.set(cacheKey, audioBuffer);
      }

      if (isCancelled || !activeAudioContext) {
        return stopFn;
      }

      const source = activeAudioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.playbackRate.value = Math.max(0.7, Math.min(1.5, speedMultiplier));

      // Presence filter
      const filter = activeAudioContext.createBiquadFilter();
      if (voice.gender === 'male') {
        filter.type = 'lowshelf';
        filter.frequency.value = 240;
        filter.gain.value = 3.5;
      } else {
        filter.type = 'highshelf';
        filter.frequency.value = 3200;
        filter.gain.value = 3.0;
      }

      const gainNode = activeAudioContext.createGain();
      gainNode.gain.setValueAtTime(0.95, activeAudioContext.currentTime);

      source.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(activeAudioContext.destination);

      activeSourceNode = source;

      source.onended = () => {
        if (activeSourceNode === source) {
          activeSourceNode = null;
        }
        if (activeStopCallback === stopFn) {
          activeStopCallback = null;
        }
        onEnd?.();
      };

      source.start();
      return stopFn;
    }
  } catch (err) {
    console.warn('Web Audio Google Gemini TTS preview failed, using speech synthesis fallback:', err);
  }

  // Fallback: Browser Web Speech API
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(voice.sampleNarration);
      utterance.rate = Math.max(0.7, Math.min(1.5, speedMultiplier));
      utterance.pitch = 1.0;
      utterance.lang = 'ko-KR';

      utterance.onend = () => {
        if (activeStopCallback === stopFn) {
          activeStopCallback = null;
        }
        onEnd?.();
      };

      utterance.onerror = () => {
        if (activeStopCallback === stopFn) {
          activeStopCallback = null;
        }
        onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
      return stopFn;
    } catch {
      onEnd?.();
      return () => {};
    }
  }

  onEnd?.();
  return () => {};
};
