# Google Gemini 3.8 TTS Migration Implementation Plan

> **For agentic workers:** Execute task-by-task using TDD, full verification, and clean commits.

**Goal:** Remove ElevenLabs completely from `untold-original` and unify all server/client TTS on Google Gemini 3.8 TTS (`gemini-3.8-flash-tts` / `gemini-3.8-flash-lite-tts`) via the official Interactions API (`v1beta`).

**Architecture:** Share one pure TypeScript server TTS module (`nextjs-project/lib/googleTts.ts`) across both Vercel Next.js (`/api/tts`) and local Express (`server.ts`), upgrade `@google/genai` to `^3.7.0` (pinning `v1beta` on existing non-TTS clients to guarantee zero regression), migrate client `src/services/sinsooApi.ts` to Interactions API with `speech_metadata` + proxy fallback + Vercel 4.5 MB-safe batch chunking, and unify all voice catalogs/UI onto 30 official Gemini voices with full legacy ElevenLabs ID backward compatibility.

**Tech Stack:** TypeScript, React 19, Vite 6, Next.js 15, Express 4, `@google/genai@^3.7.0`, Node `node:test` + `tsx --test`.

**Spec:** [2026-12-10-google-gemini-tts-migration-design.md](../specs/2026-12-10-google-gemini-tts-migration-design.md)

## Global Constraints
- Never expose or commit `.env*` secrets (`AGENTS.md`).
- Use `npm.cmd` / `npx.cmd` on Windows PowerShell.
- No deprecated/shut-down TTS models (`gemini-2.5-*-tts`, `gemini-3.1-flash-tts-preview`).
- No `translate.google.com/translate_tts` fallback.
- Separate `style` into `annotations: [{ type: 'speech_metadata', style }]` (never concatenate style into transcript text).

## Review Focus
1. Existing 8 server `GoogleGenAI` routes pinned to `httpOptions: { apiVersion: 'v1beta' }` after SDK v3 upgrade.
2. Vercel 4.5 MB payload cap protected on `/api/tts` (450 chars JSON base64 / 650 chars binary WAV) and server-proxied batch TTS (45s / 240 chars / 8 scenes).
3. Render fails fast on 401/403 (no retry storm) and warns cleanly on 5xx scene fallback.
4. All 30 Gemini voices preserved end-to-end (`ApiSettingsModal` → `App.tsx` / `ScriptStudio.tsx` / `VideoRepurposeStudio.tsx` → `VideoRendererModal.tsx`) without clamping the 14 non-curated voices to `Orus`.
5. Zero remaining ElevenLabs runtime/UI references (`elevenlabs`, `eleven_v4`, `xi-api-key`, `translate_tts`).

---

### Task 1: Upgrade `@google/genai` to `^3.7.0`
- Modify `package.json` and `nextjs-project/package.json` to `@google/genai: ^3.7.0`.
- Run `npm.cmd install` in root and `nextjs-project/`.

### Task 2: Shared Server TTS Core (`nextjs-project/lib/googleTts.ts`) + Unit Tests (`tests/googleTts.test.ts`)
- Write failing unit tests in `tests/googleTts.test.ts` covering voice/legacy alias resolution, model normalization, Interactions payload builder (`speech_metadata`), audio extraction (SDK `output_audio` + raw REST `steps`), WAV wrapping & duration parsing, and safe text truncation.
- Implement `nextjs-project/lib/googleTts.ts` and verify tests pass with `npx.cmd tsx --test tests/googleTts.test.ts`.

### Task 3: Migrate `/api/tts` Routes & Pin `v1beta` on Existing 8 Server Clients
- Refactor `nextjs-project/app/api/tts/route.ts` and `server.ts` `/api/tts` handler to delegate to `nextjs-project/lib/googleTts.ts`.
- Pin `httpOptions: { apiVersion: 'v1beta' }` on existing `new GoogleGenAI(...)` constructors in `server.ts`, `nextjs-project/lib/newsletterService.ts`, and the 6 existing Next.js Gemini API routes.

### Task 4: Migrate Client TTS (`src/services/sinsooApi.ts`), Voice Catalog (`src/data/voices.ts`, `src/types.ts`), and Preview Player (`src/utils/voicePlayer.ts`)
- Remove ElevenLabs settings/functions/error paths from `src/services/sinsooApi.ts`; upgrade `synthesizeGeminiTts` to Interactions API + `/api/tts` proxy fallback; add proxy-safe batch chunking in `synthesizeGeminiTtsBatch`; add `checkGeminiTtsServerStatus`.
- Replace `src/data/voices.ts` with 16 curated Google Gemini 3.8 personas + `ALL_GOOGLE_VOICE_OPTIONS` (30 voices) + `resolveVoiceOption` (all 16 legacy ElevenLabs IDs + `voice-1`..`voice-15` + all 30 official Gemini voices).
- Update `src/types.ts` and `src/utils/voicePlayer.ts` (sending `x-goog-api-key` when available).
- Add unit tests for `resolveVoiceOption` in `tests/googleTts.test.ts`.

### Task 5: Update UI Components, Project Creation, and Copy
- `src/App.tsx` & `src/components/ScriptStudio.tsx`: inherit defaults from `loadSinsooSettings()`.
- `src/components/VideoRendererModal.tsx`: Google Gemini 3.8 TTS Studio UI (2 models, 16 curated + 30-voice tab, 4 style presets + custom `ttsStyle`, speed slider, fail-fast 401 / retry-2 + warn 5xx, WAV ZIP export + Batch TTS working with server or browser key).
- `src/components/VideoRepurposeStudio.tsx`: remove ElevenLabs toggle/fields; forward `voice`, `style`, `ttsModel` to renderer.
- `src/components/ApiSettingsModal.tsx`: remove ElevenLabs card/toggle; simplify Voice tab to Google Gemini 3.8 TTS (model + 30 voices + style + test working with client or server key); update Guide tab.
- `src/components/Header.tsx`, `src/components/AboutProgramView.tsx`, `src/utils/subscription.ts`, `src/data/sampleProject.ts`, `.env.example`.

### Task 6: Full Verification & Upload (`AGENTS.md`)
- Run all unit tests (`npx.cmd tsx --test tests/*.test.ts`).
- Verify zero ElevenLabs/translate_tts runtime residue.
- Run `npm.cmd run lint`, `npm.cmd run build`, and in `nextjs-project/`: `npx.cmd tsc --noEmit` & `npm.cmd run build`.
- Run `npm.cmd run env:push`, stage all non-`.env*` files, commit, and `git push`.
