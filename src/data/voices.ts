import { VoiceOption } from '../types';
import { GEMINI_VOICES, GEMINI_VOICE_META } from '../services/sinsooApi';

/**
 * Google Gemini 3.8 Flash TTS 공식 성우 라인업 (큐레이션 16인 + 전체 30종)
 * 기본 모델: gemini-3.8-flash-tts (Interactions API + speech_metadata 자연어 연기 디렉팅)
 */
export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'Orus',
    name: '오루스 (Orus)',
    role: '인간극장 다큐 스토리텔러',
    gender: 'male',
    tone: '따뜻하고 묵직한 인간극장 내레이션',
    categoryTag: '감동/다큐',
    description:
      'Google Gemini 3.8 Flash TTS 감동 다큐 1위 보이스. 가슴을 울리는 따뜻함과 묵직한 신뢰감으로 시청자의 시선을 끝까지 고정시킵니다.',
    pitch: 1.0,
    rate: 1.0,
    sampleNarration:
      '이라크 전쟁터에서 총을 들던 정비병이 어떻게 전 세계 0.001% 미슐랭 3스타 셰프가 되었을까요?',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Orus',
    styleHint: '따뜻하고 묵직한 인간극장 다큐멘터리 내레이션, 자연스러운 호흡과 깊은 여운',
    tagline: 'Gemini 3.8 TTS (다큐 추천)',
    isCurated: true,
  },
  {
    id: 'Fenrir',
    name: '펜리르 (Fenrir)',
    role: '카리스마 역경 극복 다큐',
    gender: 'male',
    tone: '단호하고 압도적인 카리스마 흡인력',
    categoryTag: '감동/다큐',
    description:
      '역경 극복 실화와 반전 드라마에 최적화된 힘차고 강렬한 시네마틱 남성 보이스.',
    pitch: 1.0,
    rate: 1.05,
    sampleNarration:
      '모두가 불가능하다고 손가락질했던 순간, 그는 단 한마디 말도 없이 실력으로 증명해냈습니다.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Fenrir',
    styleHint: '단호하고 카리스마 있는 역경 극복 시네마틱 다큐 내레이션',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Charon',
    name: '카론 (Charon)',
    role: '글로벌 인물 탐구 다큐',
    gender: 'male',
    tone: '깊은 공명감과 품격 있는 안정감',
    categoryTag: '감동/다큐',
    description:
      '내셔널 지오그래픽 풍의 차분하고 깊은 저음. 위인, 거장, 글로벌 리더의 일대기를 품격 있게 조명합니다.',
    pitch: 1.0,
    rate: 0.98,
    sampleNarration:
      '10년의 긴 침묵 끝에 마침내 정상에 선 그의 발자취는 오늘 우리에게 깊은 울림을 전합니다.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Charon',
    styleHint: '깊은 저음과 품격 있는 안정감의 인물 탐구 다큐 내레이션',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Gacrux',
    name: '가크룩스 (Gacrux)',
    role: '신뢰의 여성 전문 다큐멘터리',
    gender: 'female',
    tone: '성숙하고 단정하며 신뢰감을 주는 어조',
    categoryTag: '감동/다큐',
    description:
      '정갈하고 깊은 여운을 남기는 성숙한 여성 다큐 전문 성우. 역사적 사건과 감동적인 인물 탐구에 완벽합니다.',
    pitch: 1.0,
    rate: 1.0,
    sampleNarration:
      '가장 어두웠던 터널을 지나온 그녀의 용기는 수많은 이들에게 다시 일어설 희망이 되었습니다.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Gacrux',
    styleHint: '성숙하고 단정하며 신뢰감을 주는 여성 다큐멘터리 내레이션',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Rasalgethi',
    name: '라살게티 (Rasalgethi)',
    role: '정통 탐사보도 팩트 내레이터',
    gender: 'male',
    tone: '흔들림 없는 명확성과 지적인 분석력',
    categoryTag: '뉴스/지식',
    description:
      '방송국 심층 보도와 시사 다큐멘터리 스타일. 팩트 기반의 사건 추적과 비하인드 전달에 최고입니다.',
    pitch: 1.0,
    rate: 1.02,
    sampleNarration:
      '겉으로 드러난 화려함 뒤에 숨겨진 1%의 진짜 진실. 그 충격적인 기록을 지금 추적합니다.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Rasalgethi',
    styleHint: '명확하고 지적인 탐사보도 팩트 전달 톤',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Erinome',
    name: '에리노메 (Erinome)',
    role: '명쾌한 지식 & 인사이트 해설가',
    gender: 'female',
    tone: '맑고 또렷하며 지적인 몰입감',
    categoryTag: '뉴스/지식',
    description:
      '귀에 쏙쏙 박히는 또렷한 발음과 지적인 톤. 경제, 뇌과학, 성공 습관 등 지식 교양 쇼츠에 강력 추천합니다.',
    pitch: 1.0,
    rate: 1.05,
    sampleNarration:
      '성공한 사람들의 99%가 매일 아침 반드시 실천하는 단 하나의 습관을 알고 계신가요?',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Erinome',
    styleHint: '맑고 또렷하며 귀에 쏙 박히는 지식·인사이트 해설 톤',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Puck',
    name: '퍽 (Puck)',
    role: '쾌속 전개 도파민 숏폼남',
    gender: 'male',
    tone: '단 1초 만에 꽂히는 하이텐션 펀치력',
    categoryTag: '숏폼/도파민',
    description:
      '쇼츠 피드 스크롤을 즉각 정지시키는 폭발적인 딕션. 1초 후킹과 속도감 넘치는 반전 전개에 최적화.',
    pitch: 1.0,
    rate: 1.12,
    sampleNarration:
      '단 3초 만에 당신의 뇌를 깨울 충격적인 사실, 지금 두 눈 크게 뜨고 확인하세요!',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Puck',
    styleHint: '첫 1초 만에 꽂히는 속도감 있고 텐션 높은 숏폼 도파민 내레이션',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Alnilam',
    name: '알닐람 (Alnilam)',
    role: '통찰의 역사·철학 다큐 성우',
    gender: 'male',
    tone: '연륜과 지혜가 묻어나는 깊은 서사',
    categoryTag: '감동/다큐',
    description:
      '단단하고 무게감 있는 통찰력. 시대의 풍파를 견뎌낸 명언과 철학적 인생 역전에 묵직한 권위를 더합니다.',
    pitch: 1.0,
    rate: 0.96,
    sampleNarration:
      '세상이 당신을 속일지라도 결코 조급해하지 마십시오. 위대한 시간은 침묵 속에서 완성됩니다.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Alnilam',
    styleHint: '연륜과 통찰이 담긴 묵직한 역사·철학 다큐 내레이션',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Schedar',
    name: '셰다르 (Schedar)',
    role: '비즈니스 & 스타트업 성공 스토리',
    gender: 'male',
    tone: '부드럽고 설득력 있는 프레젠테이션 톤',
    categoryTag: '뉴스/지식',
    description:
      '빅테크와 유니콘 기업의 창업 비하인드를 고르고 안정된 톤으로 매끄럽고 흡입력 있게 전달합니다.',
    pitch: 1.0,
    rate: 1.04,
    sampleNarration:
      '통장 잔고 0원의 작은 차고에서 시작해 전 세계를 바꾼 기적의 비즈니스 공식이 있습니다.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Schedar',
    styleHint: '부드럽고 설득력 있는 비즈니스·스타트업 프레젠테이션 톤',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Sulafat',
    name: '술라파트 (Sulafat)',
    role: '따뜻한 감성 브이로그 & 힐링',
    gender: 'female',
    tone: '포근하고 산뜻한 일상 공감 톤',
    categoryTag: '공감/힐링',
    description:
      '릴스, 감성 카페, 따뜻한 위로의 이야기에 어울리는 포근하고 친근한 톤앤매너.',
    pitch: 1.0,
    rate: 1.0,
    sampleNarration:
      '지치고 힘든 하루 끝에 건네는 따뜻한 온기, 오늘 하루도 정말 수고 많으셨어요.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Sulafat',
    styleHint: '포근하고 따뜻한 감성 힐링 일상 공감 내레이션',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Iapetus',
    name: '이아페투스 (Iapetus)',
    role: '도전과 투지의 스포츠 영웅 다큐',
    gender: 'male',
    tone: '박진감 넘치고 자신감 넘치는 에너지',
    categoryTag: '숏폼/도파민',
    description:
      '운동선수의 피와 땀, 극적인 역전 승부 다큐멘터리에 특화된 명료하고 역동적인 보이스.',
    pitch: 1.0,
    rate: 1.08,
    sampleNarration:
      '마지막 1분을 남겨두고 모두가 패배를 예감했을 때, 그는 기적 같은 슛을 쏘아 올렸습니다.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Iapetus',
    styleHint: '박진감 넘치고 자신감 있는 스포츠 영웅 다큐 내레이션',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Leda',
    name: '레다 (Leda)',
    role: '시네마틱 감성 드라마 나레이션',
    gender: 'female',
    tone: '감미롭고 서정적인 드라마 보이스',
    categoryTag: '공감/힐링',
    description:
      '한 편의 명작 영화를 보는 듯한 서정적인 무드. 사랑, 이별, 가족의 숭고한 희생 이야기에 최적.',
    pitch: 1.0,
    rate: 0.97,
    sampleNarration:
      '세월이 흘러도 가슴속에 영원히 지워지지 않는 단 한 사람의 이름이 있습니다.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Leda',
    styleHint: '감미롭고 서정적인 시네마틱 감성 드라마 내레이션',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Achird',
    name: '아키르드 (Achird)',
    role: '담백한 비하인드 썰풀러',
    gender: 'male',
    tone: '자연스럽고 편안한 라디오 토크',
    categoryTag: '공감/힐링',
    description:
      '과장 없이 담백하고 친구와 대화하듯 친근한 어조. 유명인의 인간적인 비하인드 토크에 어울립니다.',
    pitch: 1.0,
    rate: 1.02,
    sampleNarration:
      '여러분 솔직히 이거 진짜 궁금하지 않았어요? 제가 딱 1분 만에 속 시원하게 풀어드립니다.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Achird',
    styleHint: '과장 없이 담백하고 친구와 대화하듯 편안한 비하인드 토크',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Kore',
    name: '코레 (Kore)',
    role: '프로페셔널 브랜드 인터뷰어',
    gender: 'female',
    tone: '단단하고 정확하며 설득력 있는 어조',
    categoryTag: '뉴스/지식',
    description:
      '기업 브랜딩, CEO 인터뷰, 트렌드 분석에 어울리는 단단하고 현대적인 대표 여성 보이스.',
    pitch: 1.0,
    rate: 1.02,
    sampleNarration:
      '단순한 상품이 아니라 문화를 만든 브랜드의 비결, 그 핵심 철학을 분석해 드립니다.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Kore',
    styleHint: '세련되고 또렷하며 설득력 있는 프로페셔널 내레이션',
    tagline: 'Gemini 3.8 TTS (표준 추천)',
    isCurated: true,
  },
  {
    id: 'Zephyr',
    name: '제피르 (Zephyr)',
    role: '유쾌 발랄 엔터테인먼트 쇼츠',
    gender: 'female',
    tone: '에너제틱하고 생동감 넘치는 텐션',
    categoryTag: '숏폼/도파민',
    description:
      '요즘 핫한 연예, K-POP, 셀럽 이슈를 가장 흥미진진하고 밝게 전하는 만능 쇼츠 성우.',
    pitch: 1.0,
    rate: 1.1,
    sampleNarration:
      '이거 모르면 진짜 손해! 요즘 유튜브와 인스타를 발칵 뒤집어놓은 화제의 인물은 누구일까요?',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Zephyr',
    styleHint: '유쾌하고 생동감 넘치는 엔터테인먼트 숏폼 내레이션',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
  {
    id: 'Algenib',
    name: '알게니브 (Algenib)',
    role: '긴장감 넘치는 스릴러 & 미스터리',
    gender: 'male',
    tone: '거칠고 낮은 서스펜스 미스터리',
    categoryTag: '스릴러/미스터리',
    description:
      '미제 사건, 음모론, 충격적인 반전 스토리에 숨 막히는 긴장감을 불어넣는 저음 허스키 보이스.',
    pitch: 1.0,
    rate: 1.0,
    sampleNarration:
      '아무도 예상하지 못했던 그날 밤의 사건, 그리고 마침내 밝혀진 소름 돋는 진실.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId: 'Algenib',
    styleHint: '허스키하고 긴장감 넘치는 스릴러·미스터리 내레이션',
    tagline: 'Gemini 3.8 TTS',
    isCurated: true,
  },
];

/**
 * Legacy saved project voice IDs (old 16 premade IDs & voice-1..voice-15) -> Google Gemini 3.8 voice IDs.
 */
export const LEGACY_VOICE_ID_MAP: Record<string, string> = {
  JBFqnCBsd6RMkjVDRZzb: 'Orus',
  pNInz6obpgDQGcFmaJgB: 'Fenrir',
  nPczCjzI2devNBz1zQrb: 'Charon',
  EXAVITQu4vr4xnSDxMaL: 'Gacrux',
  onwK4e9ZLuTAKqWW03F9: 'Rasalgethi',
  Xb7hH8MSUJpSbSDYk0k2: 'Erinome',
  TX3LPaxmHKxFdv7VOQHJ: 'Puck',
  pqHfZKP75CvOlQylNhV4: 'Alnilam',
  cjVigY5qzO86Huf0OWal: 'Schedar',
  cgSgspJ2msm6clMCkdW9: 'Sulafat',
  IKne3meq5aSn9XLyUdCD: 'Iapetus',
  pFZP5JQG7iQjIQuC4Bku: 'Leda',
  CwhRBWXzGAHq8TQ4Fs17: 'Achird',
  hpp4J3VqNfWAUOO0d1Us: 'Kore',
  FGY2WhTYpPnrIDTdsKH5: 'Zephyr',
  N2lVS1w4EtoT3dr4eOWO: 'Algenib',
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

const CURATED_BY_LOWER = new Map<string, VoiceOption>(
  VOICE_OPTIONS.map((v) => [v.id.toLowerCase(), v])
);

function buildExtendedGoogleVoiceOption(voiceId: string): VoiceOption {
  const [genderKo, desc] = GEMINI_VOICE_META[voiceId] || ['여', '자연스러운'];
  const gender: 'male' | 'female' = genderKo === '남' ? 'male' : 'female';
  return {
    id: voiceId,
    name: `${voiceId} (${genderKo}성)`,
    role: `${desc} Gemini 성우`,
    gender,
    tone: `${desc} 한국어 내레이션`,
    categoryTag: gender === 'male' ? '감동/다큐' : '공감/힐링',
    description: `Google Gemini 3.8 공식 보이스(${voiceId}) · ${desc} 음색의 한국어 내레이션 성우입니다.`,
    pitch: 1.0,
    rate: 1.0,
    sampleNarration:
      '구글 제미나이 3.8 공식 성우로 자연스럽고 또렷한 쇼츠 내레이션을 지금 바로 만들어 보세요.',
    provider: 'google',
    model: 'gemini-3.8-flash-tts',
    voiceId,
    styleHint: `${desc} 톤의 자연스럽고 또렷한 한국어 쇼츠 내레이션`,
    tagline: 'Gemini 3.8 TTS (30종 공식)',
    isCurated: false,
  };
}

/**
 * Curated 16 personas + remaining 14 official Gemini voices = all 30 official voices.
 */
export const ALL_GOOGLE_VOICE_OPTIONS: VoiceOption[] = [
  ...VOICE_OPTIONS,
  ...GEMINI_VOICES.filter((id) => !CURATED_BY_LOWER.has(id.toLowerCase())).map((id) =>
    buildExtendedGoogleVoiceOption(id)
  ),
];

const ALL_BY_LOWER = new Map<string, VoiceOption>(
  ALL_GOOGLE_VOICE_OPTIONS.map((v) => [v.id.toLowerCase(), v])
);

/**
 * Resolves any saved voice ID (curated ID, any of the 30 official Gemini voices,
 * `gemini:<Voice>`, legacy ElevenLabs ID, or `voice-1`..`voice-15`) to a valid VoiceOption
 * without clamping the 14 non-curated official Gemini voices back to Orus.
 */
export function resolveVoiceOption(rawId?: string | null): VoiceOption {
  const trimmed = (rawId || '').trim();
  if (trimmed) {
    const stripped = trimmed.replace(/^gemini:/i, '');
    const mappedLegacy = LEGACY_VOICE_ID_MAP[stripped] || LEGACY_VOICE_ID_MAP[trimmed];
    if (mappedLegacy) {
      const found = ALL_BY_LOWER.get(mappedLegacy.toLowerCase());
      if (found) return found;
    }
    const direct = ALL_BY_LOWER.get(stripped.toLowerCase());
    if (direct) return direct;
  }
  return VOICE_OPTIONS[0];
}
