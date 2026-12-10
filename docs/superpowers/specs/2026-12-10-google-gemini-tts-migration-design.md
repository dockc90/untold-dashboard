# Google Gemini 3.8 TTS 전면 전환 설계서 (ElevenLabs 완전 제거)

- **작성일**: 2026-12-10
- **대상 저장소**: `untold-original` (Vite/React 프론트엔드 + Express 로컬 서버 `server.ts` + Vercel Next.js API `nextjs-project/`)
- **참고 구현**: Project Postflow 커밋 `0dd2323` (`gemini-3.8-flash-tts` / `gemini-3.8-flash-lite-tts`, `@google/genai@^3.7.0`, Interactions API `v1beta`)

---

## 1. 목적 및 배경 (Intent & Why)

현재 `untold-original`은 대본·분석·이미지에는 Google Gemini를 사용하면서도, 내레이션·미리듣기 음성 합성(TTS)은 유료 **ElevenLabs(`eleven_v4`)**와 구형 **Gemini TTS(`generateContent` + 종료된 `2.5`/`3.1-preview` 모델)**로 이원화되어 있습니다.

Project Postflow에서 방금 완료한 전환과 마찬가지로, ElevenLabs 의존성(키 관리·별도 결제·UI 분기·서버 호출)을 **완전히 제거**하고 **`GEMINI_API_KEY` 하나로 동작하는 100% Google Gemini 3.8 TTS 생태계**로 통일합니다.

---

## 2. 목표, 비목표, 금지사항 (Goals, Non-Goals, Anti-Goals)

### Goals
1. **ElevenLabs 완전 제거**: 서버(`/api/tts` 2곳), 클라이언트(`sinsooApi.ts`, `voicePlayer.ts`), 성우 카탈로그(`voices.ts`), 프로젝트 생성부(`App.tsx`, `ScriptStudio.tsx`), UI(`ApiSettingsModal.tsx`, `Header.tsx`, `VideoRendererModal.tsx`, `VideoRepurposeStudio.tsx`, `AboutProgramView.tsx`, `subscription.ts`, `sampleProject.ts`), 타입(`types.ts`)에서 ElevenLabs 코드·키 입력·토글·슬라이더·문구를 모두 제거합니다.
2. **공식 Google Gemini 3.8 TTS (Interactions API) 적용**:
   - `@google/genai`를 루트 `package.json` 및 `nextjs-project/package.json` 모두 `^3.7.0`으로 업그레이드합니다.
   - **[설계 결정 — v3 SDK 호환 안전장치]** `@google/genai@^3.0.0`부터 기본 `apiVersion`이 `v1beta`에서 `v1`으로 바뀌므로, 기존 텍스트·트렌드·대본·뉴스레터 서버 클라이언트 8곳(`server.ts`, `nextjs-project/lib/newsletterService.ts`, `nextjs-project/app/api/{gemini/analyze-figure,gemini/generate-shorts,gemini/generate-viral-assets,gemini/refine-scene,gemini/trending,shorts}/route.ts`)의 `new GoogleGenAI(...)` 생성자에 `httpOptions: { apiVersion: 'v1beta' }`를 명시적으로 고정해 기존 v2 동작(`gemini-flash-latest`, `responseSchema`, `googleSearch` 등)의 회귀를 0%로 차단합니다.
   - `gemini-3.8-flash-tts` (기본·고품질) 및 `gemini-3.8-flash-lite-tts` (고속·경량) 모델만 사용합니다.
   - 스타일 지시는 대본 문자열에 섞지 않고 `annotations: [{ type: 'speech_metadata', style }]`로 분리합니다.
3. **단일 서버 TTS 모듈 공유**: `nextjs-project/lib/googleTts.ts`를 신설하여 Vercel 프로덕션(`nextjs-project/app/api/tts/route.ts`)과 로컬 Express(`server.ts`)가 동일한 TTS 로직을 공유합니다.
4. **클라이언트 키 + 서버 키 하이브리드 인증**: 브라우저에 저장된 개인 `GEMINI_API_KEY`(`x-goog-api-key` 헤더)를 1순위로, 서버 환경변수 `process.env.GEMINI_API_KEY`를 2순위로 지원하여 개인 키 입력 없이도(서버 키 존재 시) 미리듣기·렌더링·테스트가 즉시 동작합니다.
5. **기존 저장 프로젝트 하위 호환성 및 30종 보이스 일관성**: `localStorage`·Supabase에 저장된 기존 프로젝트의 ElevenLabs 성우 ID(`JBFqnCBsd6RMkjVDRZzb` 등 16종)와 `voice-1`..`voice-15` 별칭, 구형 `eleven_v4` / `gemini-2.5-*` 모델 값을 어울리는 Google Gemini 3.8 성우/모델로 자동 변환하며, 공식 Gemini 30종 성우 전체가 클램핑 없이 설정→재가공→렌더러 전 구간에서 일관되게 전달되도록 합니다.

### Non-Goals
- Lyria 3.5 BGM 생성, Gemini Omni 1.2 영상 생성, Voice Design/Voice Cloning UI 추가 (향후 별도 작업).
- TTS 외 기존 텍스트/트렌드/대본 생성 라우트(`analyze-figure`, `generate-shorts` 등)의 `models.generateContent` → Interactions API 마이그레이션.
- `gemini-3.5-transcribe`를 이용한 추가 음소 단위 자막 타임스탬프 추출 (비용·지연 방지를 위해 기존 `VideoRendererModal.tsx`의 무음 감지 + 음절·구두점 비율 정렬 사용).

### Anti-Goals
- 종료된 구형 TTS 모델(`gemini-3.1-flash-tts-preview`, `gemini-2.5-flash-preview-tts`, `gemini-2.5-pro-preview-tts`)을 모델 목록이나 폴백 체인에 남기는 것.
- 비공식 `https://translate.google.com/translate_tts` 스크래핑 폴백을 유지하여 실패 시 기계음이 섞이는 것.
- 스타일 지시문을 대본 `text` 앞에 이어 붙여 Gemini 3.8 TTS가 지시문을 소리 내어 읽게 만드는 것.
- `.env*` 파일의 실제 시크릿 값을 출력·노출하거나 커밋하는 것.

---

## 3. 검토한 접근 방식 (Approaches)

| 방식 | 설명 | 트레이드오프 | 결정 |
| :--- | :--- | :--- | :--- |
| **A. 완전 제거 & 100% Google Gemini 3.8 TTS 통일** | ElevenLabs 키·UI·모델·호출을 전면 삭제하고, 서버·클라이언트 모두 Gemini 3.8 TTS(Interactions API) + 자연어 스타일 디렉팅으로 통합. 구 프로젝트 ID는 호환 매핑. | ElevenLabs 개인 키 사용 경로는 제거되나, UI·상태·결제·유지보수 복잡도가 완전히 사라짐. | **채택 (사용자 선택)** |
| **B. Google 기본 + ElevenLabs 레거시 폴백 유지 (Postflow 방식)** | 기본 엔진은 Google Gemini 3.8 TTS로 두되 ElevenLabs 호출·키 UI·분기 코드를 유지. | 추후 재전환 여지는 남으나, 사용하지 않는 키 설정 UI와 이중 분기 유지비용이 남음. | 기각 |

---

## 4. 상세 기술 설계 (Architecture & Decisions)

### 4.1 공통 서버 TTS 모듈: `nextjs-project/lib/googleTts.ts`
기존 `nextjs-project/lib/` 공유 패턴(`speechTone.ts`, `newsletterService.ts`, `serverSafety.ts`)을 따릅니다.

- **모델 상수**:
  - `GEMINI_TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const`
  - `DEFAULT_GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts'`
  - `resolveGeminiTtsModel(raw?: string | null)`: 유효한 3.8 TTS 모델이면 그대로 사용, 구형(`eleven_*`, `gemini-2.5-*`, `gemini-3.1-*`) 또는 미지정이면 `'gemini-3.8-flash-tts'` 반환.
- **성우 매핑 (`LEGACY_VOICE_ID_MAP` & `resolveGeminiTtsVoice`)**:
  - 공식 Gemini 30종 프리빌트 보이스(`Kore`, `Zephyr`, `Puck`, `Charon`, `Fenrir`, `Leda`, `Orus`, `Aoede`, `Callirrhoe`, `Autonoe`, `Enceladus`, `Iapetus`, `Umbriel`, `Algieba`, `Despina`, `Erinome`, `Algenib`, `Rasalgethi`, `Laomedeia`, `Achernar`, `Alnilam`, `Schedar`, `Gacrux`, `Pulcherrima`, `Achird`, `Zubenelgenubi`, `Vindemiatrix`, `Sadachbia`, `Sadaltager`, `Sulafat`) 검증.
  - 기존 16종 ElevenLabs ID 및 `voice-1`..`voice-15` 별칭 → 대응 Gemini 보이스 매핑:
    - George (`JBFqnCBsd6RMkjVDRZzb`, `voice-1`) → `Orus` (따뜻하고 묵직한 인간극장 다큐)
    - Adam (`pNInz6obpgDQGcFmaJgB`, `voice-6`) → `Fenrir` (카리스마 역경 극복 다큐)
    - Brian (`nPczCjzI2devNBz1zQrb`, `voice-13`) → `Charon` (깊은 인물 탐구 다큐)
    - Sarah (`EXAVITQu4vr4xnSDxMaL`, `voice-14`) → `Gacrux` (성숙하고 신뢰감 있는 여성 다큐)
    - Daniel (`onwK4e9ZLuTAKqWW03F9`, `voice-15`) → `Rasalgethi` (정통 탐사보도 팩트)
    - Alice (`Xb7hH8MSUJpSbSDYk0k2`, `voice-5`) → `Erinome` (명쾌한 지식·인사이트)
    - Liam (`TX3LPaxmHKxFdv7VOQHJ`, `voice-2`) → `Puck` (쾌속 전개 도파민 숏폼남)
    - Bill (`pqHfZKP75CvOlQylNhV4`) → `Alnilam` (역사·철학 다큐)
    - Eric (`cjVigY5qzO86Huf0OWal`, `voice-8`) → `Schedar` (비즈니스·스타트업)
    - Jessica (`cgSgspJ2msm6clMCkdW9`, `voice-3`) → `Sulafat` (따뜻한 감성·힐링)
    - Charlie (`IKne3meq5aSn9XLyUdCD`, `voice-12`) → `Iapetus` (스포츠 영웅 다큐)
    - Lily (`pFZP5JQG7iQjIQuC4Bku`, `voice-9`) → `Leda` (시네마틱 감성 드라마)
    - Roger (`CwhRBWXzGAHq8TQ4Fs17`, `voice-4`) → `Achird` (담백한 비하인드 썰)
    - Bella (`hpp4J3VqNfWAUOO0d1Us`, `voice-7`) → `Kore` (프로페셔널 브랜드 인터뷰)
    - Laura (`FGY2WhTYpPnrIDTdsKH5`, `voice-11`) → `Zephyr` (유쾌 발랄 엔터테인먼트)
    - Callum (`N2lVS1w4EtoT3dr4eOWO`, `voice-10`) → `Algenib` (스릴러·미스터리)
  - `gemini:Orus` 접두사 형태도 허용하며, 알 수 없는 값이면 기본 `'Orus'` 반환.
- **Interactions API 요청 생성 (`buildGeminiTtsInteractionPayload`)**:
  ```ts
  {
    model,
    store: false,
    input: [{
      type: 'user_input',
      content: [{
        type: 'text',
        text: cleanText,
        ...(cleanStyle ? { annotations: [{ type: 'speech_metadata', style: cleanStyle }] } : {}),
      }],
    }],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: voiceName }],
    },
  }
  ```
- **오디오 추출 및 WAV 보장 (`extractInteractionAudio`, `wrapPcm16ToWav`, `extractWavDurationSec`)**:
  - SDK 응답의 `interaction.output_audio` 또는 raw REST 응답의 `steps[].content[]` (`type === 'audio'`)에서 `{ data, mime_type }` 추출.
  - `audio/wav` 또는 RIFF 헤더가 이미 있으면 그대로 사용, `audio/l16`/`audio/pcm`이면 24kHz 16-bit mono WAV 헤더를 부착.
- **합성 함수 (`synthesizeGoogleServerTts`)**:
  - `new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } })` 사용.
  - 선택된 모델 실패 시 나머지 3.8 TTS 모델로 1회 자동 폴백.
  - 비공식 `translate.google.com/translate_tts` 폴백은 제거하고, 키 없음(401) 또는 합성 실패(502) 시 명확한 한국어 에러 JSON 반환.

### 4.2 서버 API 엔드포인트 (`/api/tts`)
`nextjs-project/app/api/tts/route.ts`와 `server.ts`의 `/api/tts` 모두 `nextjs-project/lib/googleTts.ts`를 호출하도록 통일합니다.

- **`GET /api/tts?check=1`**:
  - 응답: `{ configured: Boolean(headerKey || process.env.GEMINI_API_KEY), provider: 'google', defaultModel: 'gemini-3.8-flash-tts', models: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] }`
- **`GET /api/tts` 및 `POST /api/tts`**:
  - 파라미터: `text`, `voice_id` | `voice` | `reference_id`, `model_id` | `model`, `style` | `tts_style`, `with_timestamps` (`'true'` 또는 `true`).
  - **[설계 결정 — Vercel 4.5 MB 응답 한도 안전 캡]**: 비압축 24 kHz 16-bit mono WAV는 초당 약 48 KB이므로, Vercel Serverless 4.5 MB 응답 제한을 넘지 않도록 `/api/tts` 단건 입력 텍스트는 `with_timestamps=true`(Base64 JSON) 시 최대 **450자**(약 75초 ≈ 4.8 MB 전 여유 확보 → 약 3.6~4.0 MB 이하), 바이너리 `audio/wav` 응답 시 최대 **650자**(약 4.2 MB 이하)로 안전 절단합니다. (단일 쇼츠 씬 내레이션은 통상 20~120자이므로 영향 없음.)
  - API 키 해석: `x-goog-api-key` 헤더 → `process.env.GEMINI_API_KEY`.
  - `with_timestamps`가 참이면 JSON `{ audio_base64, mime_type: 'audio/wav', alignment: null, duration_sec, model_id, voice }` 반환 (기존 렌더러의 JSON 파싱 경로 호환).
  - 일반 요청은 바이너리 `audio/wav` 반환 (`Content-Type: audio/wav`, `X-TTS-Engine: Google-${modelId}`, `X-TTS-Voice: ${voiceName}`, `Cache-Control: public, max-age=86400`).

### 4.3 클라이언트 TTS 서비스 (`src/services/sinsooApi.ts`)
- **제거 항목**: `elevenLabsKey`, `ttsProvider`, `elevenLabsModel`, `elevenLabsVoiceId`, `ELEVENLABS_MODELS`, `getActiveElevenLabsKey`, `synthesizeElevenLabsTts`, `testElevenLabsTts`, `checkElevenLabsServerStatus`, `SinsooApiError`의 `'elevenlabs'` 분기.
- **추가/갱신 항목**:
  - `GEMINI_TTS_MODELS` 상수 (`gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts`) export.
  - `GEMINI_FALLBACK_CATALOG.tts = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']`.
  - `listGeminiModels()`의 `tts` 필터에서 종료된 `2.5-*`, `3.1-*` 모델 제외 (3.8+ TTS 모델 우선).
  - `loadSinsooSettings()`: 저장된 `ttsModel`이 유효한 3.8 모델이 아니면 `'gemini-3.8-flash-tts'`로 정규화, `ttsModels`도 3.8 카탈로그로 정리.
  - `synthesizeGeminiTts(opt)`:
    - 브라우저에 `geminiKey`가 있으면 `POST /v1beta/interactions`로 직접 호출 (`speech_metadata` 적용, `store: false`, `output_audio` + `steps` 양쪽 파싱, 모델 폴백 및 일일 한도 추적 유지).
    - 브라우저에 `geminiKey`가 없으면 자동으로 `POST /api/tts` 서버 프록시로 폴백 호출(서버 `GEMINI_API_KEY` 활용).
    - **안전망**: 브라우저 직접 호출이 CORS/네트워크 오류로 실패할 경우에도 `POST /api/tts`(`x-goog-api-key` 첨부)로 폴백.
  - `checkGeminiTtsServerStatus()`: `GET /api/tts?check=1`을 호출하여 `{ serverConfigured, hasUserKey, connected }` 반환.
  - **[설계 결정 — 배치 TTS 프록시 분할 및 폴백]** `synthesizeGeminiTtsBatch(opt)`:
    - 브라우저 `geminiKey` 직접 호출 모드에서는 기존처럼 최대 `480초 / 60씬` 묶음으로 1-Call 배치를 수행합니다.
    - 브라우저 키 없이 서버 `/api/tts` 프록시 경로로 실행될 때는 Vercel 4.5 MB 한도를 넘지 않도록 그룹 상한을 **최대 45초 / 240자 / 8씬** 단위로 자동 축소하여 안전하게 분할 호출합니다. (이에 따라 `VideoRendererModal.tsx`의 배치 TTS 버튼도 서버 키가 연결된 경우 브라우저 키 없이도 실행 가능.)
    - 무음 경계 분할(`splitByPauses`) 실패 시에는 추가 API 호출을 늘리지 않고 기존 `splitEven` 비례 분할 폴백을 그대로 유지합니다. 구분자는 Gemini 3.8 공식 인라인 태그 `<short pause>`를 사용합니다.

### 4.4 성우 카탈로그 & 미리듣기 (`src/data/voices.ts`, `src/types.ts`, `src/utils/voicePlayer.ts`)
- `src/types.ts`:
  - `ElevenLabsVoiceSettings` 제거.
  - `VoiceOption`: `provider?: 'google'`, `model?: string` (`'gemini-3.8-flash-tts'`), `voiceId: string` (예: `'Orus'`), `styleHint: string` (성우별 기본 연기 지시).
  - `ShortsProject`: `elevenLabsModel` / `elevenLabsSettings` 제거하고 `ttsModel?: string`, `ttsStyle?: string` 추가.
- `src/data/voices.ts`:
  - 16인 Google Gemini 3.8 성우 라인업(기존 5개 카테고리 `감동/다큐`, `뉴스/지식`, `숏폼/도파민`, `공감/힐링`, `스릴러/미스터리` 유지, 각 성우별 `styleHint`와 한국어 샘플 대사 포함).
  - **[설계 결정 — 30종 전체 호환]** `resolveVoiceOption(rawId?: string | null): VoiceOption` 헬퍼 export:
    1. 먼저 16인 큐레이션 성우 ID 및 기존 16종 ElevenLabs ID·`voice-1`..`voice-15` 별칭과 `gemini:` 접두사를 매칭합니다.
    2. 매칭되지 않더라도 `GEMINI_VOICES` 30종에 속하는 나머지 14종 공식 보이스(`Aoede`, `Umbriel`, `Callirrhoe` 등)라면 `'Orus'`로 강제 덮어쓰지 않고 `GEMINI_VOICE_META`를 바탕으로 유효한 `VoiceOption` 객체를 동적으로 반환합니다.
    3. 완전히 알 수 없는 값일 때만 기본 `'Orus'`로 폴백합니다.
  - `ALL_GOOGLE_VOICE_OPTIONS` (큐레이션 16인 + 나머지 14종 = 전체 30종)도 함께 export하여 `VideoRendererModal`에서 16인 큐레이션과 전체 30종을 모두 끊김 없이 선택·미리듣기할 수 있게 합니다.
- `src/utils/voicePlayer.ts`:
  - `VoicePreviewOptions`를 `{ speedMultiplier?: number; modelId?: string; style?: string }`으로 정리.
  - `POST /api/tts` 호출 시 브라우저 `getActiveGeminiKey()`가 있으면 `x-goog-api-key` 헤더 전달, `AudioBuffer` 메모리 캐시 키를 `${voice.voiceId}_${modelId}_${style}_${text}`로 관리, 실패 시 Web Speech API 폴백 유지.

### 4.5 UI 컴포넌트 및 프로젝트 생성부 전환
1. **`src/App.tsx` 및 `src/components/ScriptStudio.tsx`** *(설계 결정 — 글로벌 기본값 전파)*:
   - 신규 프로젝트 생성 시 하드코딩되어 있던 `selectedVoiceId: 'voice-1'` / `'JBFqnCBsd6RMkjVDRZzb'`를 제거하고 `loadSinsooSettings()`의 기본 성우(`resolveVoiceOption(settings.voice).id`), `ttsModel: settings.ttsModel`, `ttsStyle: settings.ttsStyle`를 상속합니다.
2. **`src/components/VideoRendererModal.tsx`**:
   - 상태 정리: `selectedVoiceId` 초기화 시 `resolveVoiceOption(project.selectedVoiceId || loadSinsooSettings().voice).id` 사용. `elevenLabsModel`/`Stability`/`Similarity`/`Style`/`SpeakerBoost` 상태 제거 → `ttsModel` (`'gemini-3.8-flash-tts'` | `'gemini-3.8-flash-lite-tts'`) + `ttsStyle` (문자열, 성우 변경 시 해당 성우의 `styleHint`로 자동 반영하되 사용자가 직접 수정 가능).
   - `PRESET_STYLES`의 `recommendedVoiceId` 4종을 Google 성우 ID(`Fenrir`, `Orus`, `Puck`, `Erinome`)로 갱신.
   - `handleToggleSceneLiveSyncPlay` 및 `fetchSceneTTSWithRetry`에서 `POST /api/tts` (`x-goog-api-key` 선택 첨부, `voice_id`, `model_id: ttsModel`, `style: ttsStyle`, `with_timestamps: true`) 호출 → `audio/wav` 디코딩 + 기존 `detectAudioLeadingSilence` & `computeAlignedSubtitleChunks`(음절·구두점 비율 정렬)로 자막 싱크.
   - **[설계 결정 — 렌더링 중 `/api/tts` 오류 처리 정책]**:
     - **HTTP 401 / 403 (API 키 미설정 또는 인증 오류)**: 재시도 없이 즉시 렌더링을 중단하고 한국어 오류 안내(`Gemini API 키가 설정되지 않아 음성을 생성할 수 없습니다. 상단 [API 설정]에서 키를 입력해 주세요.`)를 표시합니다. (불필요한 40회 재시도 및 무음 영상 조용한 생성 방지.)
     - **HTTP 5xx / 일시 네트워크 오류**: 씬당 최대 2회(지수 백오프) 재시도 후에도 실패하면 해당 씬만 무음 버퍼로 처리하고 렌더링 상태에 경고 메시지(`일부 씬 음성 합성 실패로 무음 처리됨`)를 명확히 표기합니다.
   - 음성 설정 섹션 UI:
     - 상태 배지: **Google Gemini 3.8 TTS 엔진 연동** (클라이언트/서버 키 연결 상태 표시)
     - AI 모델 선택 카드 2종: `gemini-3.8-flash-tts` (기본·고품질 다큐) / `gemini-3.8-flash-lite-tts` (초고속·경량)
     - Google 성우 선택 (기존 5개 카테고리 탭·찜하기 ❤️·**전체 30종 탭**·샘플 듣기 유지)
     - **자연어 연기 디렉팅 스튜디오**: 4종 원클릭 프리셋(`🎙️ 감동 휴먼 다큐`, `🎬 시네마틱 웅장`, `⚡ 숏폼 도파민`, `📰 탐사보도 팩트`) + 연기 톤 프롬프트 입력창(`ttsStyle`) + 말하기 속도 슬라이더(`0.8x ~ 1.5x`)
     - WAV 일괄 다운로드: `전체 씬 WAV 일괄 생성 ZIP` (씬별 개별 고음질 Gemini 3.8 TTS) + 기존 `Gemini 30종 배치 TTS (1-Call Batch)` 유지.
3. **`src/components/VideoRepurposeStudio.tsx`**:
   - `intro.ttsEngine`, `intro.elevenVoiceId` 제거.
   - 도입 내레이션 TTS 패널에서 `elevenlabs | gemini` 토글 삭제 → **Google Gemini 3.8 TTS (30종)** 성우 선택 + 연기 톤 입력창만 깔끔하게 표시.
   - `handleGenerateSingleIntroTts` / `handleGenerateAllIntroTts`는 모두 `synthesizeGeminiTts` 단일 경로 사용 (개인 키 없으면 서버 `/api/tts` 폴백).
   - `onSendToRenderer` 핸드오프 시 `selectedVoiceId: activeCand.intro.voice`, `ttsStyle: activeCand.intro.style`, `ttsModel: settings.ttsModel`을 함께 전달합니다.
4. **`src/components/ApiSettingsModal.tsx`**:
   - `keys` 탭에서 **ElevenLabs API 키** 카드 전체 삭제.
   - `voice` 탭에서 ElevenLabs/Gemini 토글 및 잠금 배너 삭제 → **Google Gemini 3.8 TTS 기본 설정** 카드(모델 선택 `gemini-3.8-flash-tts` / `gemini-3.8-flash-lite-tts`, 30종 성우 선택, 기본 말투/연기 지시, 테스트 재생 버튼)로 단순화.
   - `guide` 탭 2번 항목을 Google Gemini 3.8 TTS 안내로 갱신.
5. **`src/components/Header.tsx`**:
   - `hasEleven` 상태와 세 번째 점 제거, 툴팁을 `"Gemini · YouTube API 설정"`으로 변경.
6. **문구 및 샘플 데이터 정리**:
   - `src/components/AboutProgramView.tsx`: `AI 성우(ElevenLabs/Gemini)` → `AI 성우(Google Gemini 3.8 TTS)`
   - `src/utils/subscription.ts`: `ElevenLabs v4 성우` → `Google Gemini 3.8 TTS 성우`
   - `src/data/sampleProject.ts`: `selectedVoiceId: 'Orus'`, `ttsModel: 'gemini-3.8-flash-tts'`
   - `.env.example`: 사용하지 않는 `FISH_AUDIO_API_KEY` 대신 `GEMINI_API_KEY` 주석에 Gemini 3.8 TTS 포함 안내 유지 (`.env.local`은 건드리지 않음).

---

## 5. 구현자에게 위임하는 세부사항 (Left to Builder)

- UI 컴포넌트의 세부 Tailwind 클래스 및 아이콘 선택 (기존 노션 라이트/다크 톤앤매너와 일관 유지).
- `VideoRendererModal.tsx` 내부의 `ElevenLabsAlignment` 타입명 정리 (`TtsAlignment` 등).
- 단위 테스트 파일 구조 (`tests/googleTts.test.ts`) 및 `tsx --test` 실행 스크립트 구성.

---

## 6. 검증 기준 (Verification)

1. `tests/googleTts.test.ts` 단위 테스트 전체 통과 (`resolveGeminiTtsVoice`, `resolveGeminiTtsModel`, `buildGeminiTtsInteractionPayload`, `extractInteractionAudio`, `wrapPcm16ToWav`, `extractWavDurationSec`, `resolveVoiceOption`).
2. 기존 테스트(`tests/newsletterService.test.ts`, `tests/serverAndSupabase.test.ts`) 회귀 없음.
3. 코드베이스 전체에서 런타임/UI의 `elevenlabs` / `eleven_v4` / `xi-api-key` / `translate_tts` 잔존 참조 0건 (`docs/` 과거 기록 제외).
4. `npm.cmd run lint` (`tsc --noEmit`), `npm.cmd run build` (`vite build`), `nextjs-project` 내 `npx.cmd tsc --noEmit` 및 `npm.cmd run build` 통과.
