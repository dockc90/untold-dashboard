import React, { useRef, useState } from 'react';
import { 
  Flame, 
  Search, 
  RotateCw, 
  PlusCircle, 
  Sparkles, 
  TrendingUp, 
  Tag, 
  CheckCircle2, 
  Compass, 
  ArrowRight,
  Globe,
  BarChart2,
  Info,
  Film,
  Layers,
  X,
  Mail,
  Copy,
  Check,
  ExternalLink,
  Users,
  ShieldAlert,
  Target
} from 'lucide-react';
import { TrendingFigure, CategoryType, TimeFilter, SourceChannel, YoutubeBreakoutMetric, ChannelBranding, PositivePivotRecommendation } from '../types';
import {
  formatKoreanViewCount,
  measureYoutubeBreakoutForFigures,
  findPositivePivotForIssue,
  SinsooApiError,
} from '../services/sinsooApi';
import { 
  InstagramIcon, 
  InstagramBadge, 
  YouTubeIcon, 
  YouTubeBadge, 
  NaverIcon, 
  NaverBadge 
} from './BrandIcons';

interface TrendRadarProps {
  figures: TrendingFigure[];
  selectedFigure: TrendingFigure | null;
  onSelectFigure: (figure: TrendingFigure) => void;
  onSelectFigureForCarousel?: (figure: TrendingFigure) => void;
  onRefreshTrends: (timeframe: TimeFilter, category: CategoryType, channel?: SourceChannel) => Promise<void>;
  onAnalyzeCustomFigure: (figureName: string, category: CategoryType) => Promise<void>;
  onApplyYoutubeBreakouts?: (metricsById: Map<string, YoutubeBreakoutMetric>) => void;
  onOpenApiSettings?: () => void;
  onOpenNewsletter?: () => void;
  channelBranding?: ChannelBranding;
  onUpdateChannelBranding?: (next: ChannelBranding) => void;
  isLoading: boolean;
  isLiveData?: boolean;
  lastLiveSyncedAt?: string | null;
}

const CATEGORIES: { id: CategoryType; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'upcoming', label: '내일 예고·선점' },
  { id: 'viral', label: 'SNS 바이럴·밈' },
  { id: 'entertainment', label: '연예·가수' },
  { id: 'actor', label: '배우·드라마' },
  { id: 'sports', label: '스포츠' },
  { id: 'economy', label: '경제·기업' },
  { id: 'global', label: '글로벌·셀럽' },
  { id: 'social', label: '사회·이슈' },
];

const CATEGORY_AVATAR_BG: Record<CategoryType, string> = {
  all: 'bg-[#23272A]',
  upcoming: 'bg-[#3730A3]',
  viral: 'bg-[#B45309]',
  sports: 'bg-[#1D4ED8]',
  entertainment: 'bg-[#BE123C]',
  actor: 'bg-[#334155]',
  economy: 'bg-[#1F2937]',
  global: 'bg-[#0F766E]',
  social: 'bg-[#15803D]',
};

const KNOWN_COMPANION_PEERS: { keyword: string; peers: string[] }[] = [
  { keyword: '젠슨 황', peers: ['이재용 삼성전자 회장', '깐부치킨 대표', '최태원 SK그룹 회장'] },
  { keyword: '이재용', peers: ['젠슨 황 (Jensen Huang)', '정의선 현대차 회장', '최태원 SK그룹 회장'] },
  { keyword: '이재현', peers: ['이부진 호텔신라 사장', '정의선 현대차 회장', '정용진 신세계 회장'] },
  { keyword: '정용진', peers: ['정태영 현대카드 부회장', '이재용 삼성전자 회장', '이강인'] },
  { keyword: '일론 머스크', peers: ['젠슨 황 (Jensen Huang)', '샘 올트먼', '정의선 현대차 회장'] },
  { keyword: '손흥민', peers: ['이강인', '양민혁', '박지성'] },
  { keyword: '이강인', peers: ['손흥민', '김민재', '황희찬'] },
  { keyword: '김민재', peers: ['손흥민', '이강인', '황인범'] },
  { keyword: '페이커', peers: ['구마유시', '손흥민', '오타니 쇼헤이'] },
  { keyword: '오타니', peers: ['이정후', '김혜성', '손흥민'] },
  { keyword: '변우석', peers: ['김혜윤', '박보검', '송건희'] },
  { keyword: '지드래곤', peers: ['로제 (BLACKPINK)', '태양', '유재석'] },
  { keyword: '로제', peers: ['브루노 마스', '지드래곤 (G-DRAGON)', '제니'] },
  { keyword: '안성재', peers: ['백종원', '에드워드 리', '최현석'] },
  { keyword: '백종원', peers: ['안성재 셰프', '이연복 셰프', '정용진 신세계 회장'] },
  { keyword: '충주맨', peers: ['안성재 셰프', '침착맨 (이말년)', '백종원'] },
  { keyword: '침착맨', peers: ['주호민', '기안84', '궤도'] },
  { keyword: '카리나', peers: ['윈터', '장원영', '안유진'] },
  { keyword: '아이유', peers: ['박보검', '변우석', '유재석'] },
  { keyword: '마동석', peers: ['손석구', '이준혁', '류승룡'] },
  { keyword: '유재석', peers: ['강호동', '조세호', '지드래곤 (G-DRAGON)'] },
  { keyword: '이정후', peers: ['오타니 쇼헤이', '김혜성', '류현진'] },
];

const CATEGORY_COMPANION_DEFAULTS: Record<CategoryType, string[]> = {
  all: ['유재석', '손흥민', '젠슨 황 (Jensen Huang)'],
  upcoming: ['손흥민', '지드래곤 (G-DRAGON)', '젠슨 황 (Jensen Huang)'],
  viral: ['충주맨 (김선태)', '침착맨 (이말년)', '안성재 셰프'],
  entertainment: ['지드래곤 (G-DRAGON)', '안성재 셰프', '유재석'],
  actor: ['변우석', '마동석', '박보검'],
  sports: ['손흥민', '이강인', '페이커 (이상혁)'],
  economy: ['이재용 삼성전자 회장', '젠슨 황 (Jensen Huang)', '이재현 (CJ그룹 회장)'],
  global: ['일론 머스크', '로제 (BLACKPINK)', '오타니 쇼헤이'],
  social: ['백종원', '충주맨 (김선태)', '유재석'],
};

function getCardTrendBundle(fig: TrendingFigure, allFigures: TrendingFigure[]) {
  const rawReason = fig.trendingReason?.trim();
  const derivedReason =
    rawReason ||
    fig.buzzSummary?.trim() ||
    fig.title?.trim() ||
    `${fig.name} 관련 최신 검색·숏폼 화제성 급상승`;
  const trendingReason = derivedReason.length > 72 ? `${derivedReason.slice(0, 72)}...` : derivedReason;

  if (fig.relatedFigures && fig.relatedFigures.length > 0) {
    return { trendingReason, relatedFigures: fig.relatedFigures.slice(0, 3) };
  }

  const matched = KNOWN_COMPANION_PEERS.find((entry) => fig.name.includes(entry.keyword));
  if (matched) {
    const filtered = matched.peers.filter((p) => !p.includes(fig.name) && !fig.name.includes(p.split(' ')[0]));
    if (filtered.length > 0) {
      return { trendingReason, relatedFigures: filtered.slice(0, 3) };
    }
  }

  const sameCatNames = allFigures
    .filter((other) => other.id !== fig.id && other.category === fig.category)
    .map((other) => other.name)
    .slice(0, 3);
  if (sameCatNames.length >= 2) {
    return { trendingReason, relatedFigures: sameCatNames };
  }

  const fallbackPeers = (CATEGORY_COMPANION_DEFAULTS[fig.category] || CATEGORY_COMPANION_DEFAULTS.all)
    .filter((name) => !name.includes(fig.name) && !fig.name.includes(name.split(' ')[0]))
    .slice(0, 3);

  return { trendingReason, relatedFigures: fallbackPeers };
}

// 엑박(Broken Image) 완벽 방지 아바타 컴포넌트
export const FigureAvatar: React.FC<{ name: string; category: CategoryType; imageUrl?: string }> = ({
  name,
  category,
  imageUrl,
}) => {
  const [hasError, setHasError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const initial = name.replace(/[^가-힣a-zA-Z]/g, '').slice(0, 2) || name.slice(0, 2);
  const avatarBg = CATEGORY_AVATAR_BG[category] || 'bg-[#23272A]';

  if (!imageUrl || hasError) {
    return (
      <div className={`w-10 h-10 rounded-xl ${avatarBg} flex items-center justify-center text-white relative shrink-0 overflow-hidden`}>
        <span className="text-xs font-bold tracking-tight leading-none">{initial}</span>
      </div>
    );
  }

  return (
    <div className={`w-10 h-10 rounded-xl relative shrink-0 overflow-hidden ${avatarBg} border border-[#E9E9E7]`}>
      <img
        src={imageUrl}
        alt=""
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setHasError(true)}
        className={`w-full h-full object-cover transition-opacity duration-200 ${
          loaded ? 'block opacity-100' : 'hidden'
        }`}
      />
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center text-white">
          <span className="text-xs font-bold">{initial}</span>
        </div>
      )}
    </div>
  );
};

export const normalizeChannel = (ch?: string): 'youtube' | 'naver' | 'instagram' | 'multi' => {
  if (!ch) return 'multi';
  const lower = ch.toLowerCase().trim();
  if (lower.includes('you') || lower.includes('유튜브') || lower.includes('쇼츠') || lower.includes('shorts') || lower.includes('yt')) return 'youtube';
  if (lower.includes('nav') || lower.includes('네이버') || lower.includes('블로그') || lower.includes('카페') || lower.includes('검색')) return 'naver';
  if (lower.includes('insta') || lower.includes('인스타') || lower.includes('릴스') || lower.includes('reels') || lower.includes('ig')) return 'instagram';
  return 'multi';
};

export const TrendRadar: React.FC<TrendRadarProps> = ({
  figures,
  selectedFigure,
  onSelectFigure,
  onSelectFigureForCarousel,
  onRefreshTrends,
  onAnalyzeCustomFigure,
  onApplyYoutubeBreakouts,
  onOpenApiSettings,
  onOpenNewsletter,
  channelBranding,
  onUpdateChannelBranding,
  isLoading,
  isLiveData = false,
  lastLiveSyncedAt = null,
}) => {
  const pinnedCat = channelBranding?.pinnedCategory || 'all';
  const [sourceChannel, setSourceChannel] = useState<SourceChannel>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('24h');
  const [categoryFilter, setCategoryFilter] = useState<CategoryType>(pinnedCat !== 'all' ? pinnedCat : 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<CategoryType>('entertainment');
  const [isSubmittingCustom, setIsSubmittingCustom] = useState(false);
  const [showDbInfo, setShowDbInfo] = useState(false);
  const [showChannelPinPanel, setShowChannelPinPanel] = useState(false);
  const [refreshToast, setRefreshToast] = useState<string | null>(null);
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'virality' | 'subRatio'>('virality');
  const [shortsOnlyYt, setShortsOnlyYt] = useState(true);
  const [isMeasuringYt, setIsMeasuringYt] = useState(false);
  const [copiedTagKey, setCopiedTagKey] = useState<string | null>(null);
  const [pivotMap, setPivotMap] = useState<Record<string, PositivePivotRecommendation>>({});
  const [loadingPivotId, setLoadingPivotId] = useState<string | null>(null);
  const fetchedSlicesRef = useRef<Map<string, number>>(new Map());

  const handleFetchPositivePivot = async (fig: TrendingFigure) => {
    if (loadingPivotId) return;
    setLoadingPivotId(fig.id);
    try {
      const rec = await findPositivePivotForIssue({
        figureName: fig.name,
        issueSummary: `${fig.title} ${fig.controversyOrIssue || fig.buzzSummary}`,
        category: fig.category,
      });
      setPivotMap((prev) => ({ ...prev, [fig.id]: rec }));
    } finally {
      setLoadingPivotId(null);
    }
  };

  const ensureSliceFresh = (nextTf: TimeFilter, nextCat: CategoryType, nextChan: SourceChannel) => {
    if (isLoading) return;
    const key = `${nextTf}:${nextCat}:${nextChan}`;
    const lastTry = fetchedSlicesRef.current.get(key) || 0;
    if (Date.now() - lastTry < 5 * 60 * 1000) return;

    const liveMatching = figures.filter((fig) => {
      if (!fig.isLive) return false;
      const catOk =
        nextCat === 'all'
          ? true
          : nextCat === 'upcoming'
          ? Boolean(fig.isUpcoming || fig.category === 'upcoming')
          : fig.category === nextCat;
      const tfOk = nextTf === '7d' || nextTf === '30d' ? true : nextTf === '48h' ? fig.timeframe === '24h' || fig.timeframe === '48h' : fig.timeframe === '24h';
      return catOk && tfOk;
    });

    const minNeeded = 10;
    if (liveMatching.length < minNeeded) {
      fetchedSlicesRef.current.set(key, Date.now());
      onRefreshTrends(nextTf, nextCat, nextChan).catch(() => {});
    }
  };

  const handleRefreshClick = async () => {
    if (isLoading) return;
    setRefreshToast('⏳ 구글 급상승·실시간 뉴스 & Google Search로 오늘의 화제 인물을 수집 중...');
    try {
      fetchedSlicesRef.current.set(`${timeFilter}:${categoryFilter}:${sourceChannel}`, Date.now());
      await onRefreshTrends(timeFilter, categoryFilter, sourceChannel);
      const now = new Date();
      const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      setLastUpdatedTime(timeStr);
      setRefreshToast('✨ 오늘 기준 최신 화제 인물로 업데이트되었습니다!');
      setTimeout(() => setRefreshToast(null), 4000);
    } catch (err: any) {
      setRefreshToast(`⚠️ ${err?.message || '실시간 검색 갱신에 실패했습니다. API 설정을 확인해 주세요.'}`);
      setTimeout(() => setRefreshToast(null), 4500);
    }
  };

  // Filter figures (and guarantee at least 10 figures per category when a specific category is selected)
  const baseFilteredFigures = figures.filter((fig) => {
    const norm = normalizeChannel(fig.primaryChannel);

    const matchesChannel = (() => {
      if (sourceChannel === 'all') return true;
      if (norm === 'multi') return true;
      if (norm === sourceChannel) return true;
      if (sourceChannel === 'youtube' && (fig.channelMetrics?.youtubeViews || norm === 'youtube')) return true;
      if (sourceChannel === 'naver' && (fig.channelMetrics?.naverRank || norm === 'naver')) return true;
      if (sourceChannel === 'instagram' && (fig.channelMetrics?.instaReels || norm === 'instagram')) return true;
      return false;
    })();

    const matchesTime = (() => {
      if (timeFilter === '7d' || timeFilter === '30d') return true;
      if (timeFilter === '48h') return fig.timeframe === '24h' || fig.timeframe === '48h' || !fig.timeframe;
      return fig.timeframe === '24h' || !fig.timeframe || fig.isHot;
    })();

    const matchesCategory =
      categoryFilter === 'all'
        ? true
        : categoryFilter === 'upcoming'
        ? Boolean(fig.isUpcoming || fig.category === 'upcoming')
        : fig.category === categoryFilter;
    const matchesQuery =
      searchQuery === '' ||
      fig.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      fig.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      fig.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchesChannel && matchesTime && matchesCategory && matchesQuery;
  });

  const filteredFigures = (() => {
    if (categoryFilter === 'all' || searchQuery !== '' || baseFilteredFigures.length >= 10) {
      return baseFilteredFigures;
    }
    const existingIds = new Set(baseFilteredFigures.map((f) => f.id));
    const categoryExtras = figures.filter((fig) => {
      if (existingIds.has(fig.id)) return false;
      return categoryFilter === 'upcoming'
        ? Boolean(fig.isUpcoming || fig.category === 'upcoming')
        : fig.category === categoryFilter;
    });
    return [...baseFilteredFigures, ...categoryExtras].slice(0, Math.max(10, baseFilteredFigures.length + categoryExtras.length));
  })();

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    setIsSubmittingCustom(true);
    try {
      await onAnalyzeCustomFigure(customName.trim(), customCategory);
      setCustomName('');
      setIsCustomModalOpen(false);
    } finally {
      setIsSubmittingCustom(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white border border-[#E9E9E7] rounded-2xl overflow-hidden">
      {/* Top Controls of Radar */}
      <div className="p-4 sm:p-5 bg-[#FBFBFA] border-b border-[#EDEDEB] space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F1F1EF] border border-[#E3E2DE] text-[#37352F] flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-bold text-[#191919] tracking-tight">
                  실시간 트렌드 레이더
                </h2>
                <button
                  type="button"
                  aria-label="데이터 수집 파이프라인 안내"
                  onClick={() => setShowDbInfo(!showDbInfo)}
                  className="p-1 text-[#9B9A97] hover:text-[#37352F] rounded-md transition cursor-pointer"
                  title="데이터 수집 출처 안내"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-[#787774] leading-none mt-0.5">
                유튜브·네이버·인스타그램 교차 급상승 랭킹
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
            {onUpdateChannelBranding && (
              <button
                type="button"
                onClick={() => setShowChannelPinPanel((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  pinnedCat !== 'all' || showChannelPinPanel
                    ? 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE] font-semibold'
                    : 'bg-white hover:bg-[#F1F1EF] text-[#5C5A54] border-[#E3E2DE]'
                }`}
                title="내 채널 단일 카테고리 고정 설정"
              >
                <Target className="w-3.5 h-3.5" />
                <span>
                  {pinnedCat !== 'all'
                    ? `고정: ${CATEGORIES.find((c) => c.id === pinnedCat)?.label || pinnedCat}`
                    : '채널 고정'}
                </span>
              </button>
            )}

            {onOpenNewsletter && (
              <button
                type="button"
                onClick={onOpenNewsletter}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-[#F1F1EF] text-[#37352F] border border-[#E3E2DE] rounded-lg text-xs font-medium transition-colors cursor-pointer"
                title="매일 오전 7시 모닝 인물 뉴스레터 구독 및 미리보기"
              >
                <Mail className="w-3.5 h-3.5 text-[#4338CA]" />
                <span className="hidden sm:inline">07:00 뉴스레터</span>
                <span className="sm:hidden">07시</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsCustomModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-[#F1F1EF] text-[#37352F] border border-[#E3E2DE] rounded-lg text-xs font-medium transition-colors cursor-pointer"
              title="원하는 인물 직접 분석하기"
            >
              <PlusCircle className="w-3.5 h-3.5 text-[#5C5A54]" />
              <span className="hidden sm:inline">직접 추가</span>
            </button>

            <button
              type="button"
              onClick={handleRefreshClick}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#23272A] hover:bg-[#111213] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              title="최신 화제 인물 데이터로 새로고침"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{isLoading ? '갱신 중...' : '새로고침'}</span>
            </button>
          </div>
        </div>

        {/* Real-time Refresh Toast Notification */}
        {refreshToast && (
          <div role="status" className="px-3 py-2 rounded-lg bg-[#23272A] text-white font-medium text-xs flex items-center justify-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[#A5B4FC] shrink-0" />
            <span>{refreshToast}</span>
          </div>
        )}

        {/* DB Source Explanation Box */}
        {showDbInfo && (
          <div className="p-3.5 rounded-xl bg-white border border-[#E3E2DE] text-xs text-[#37352F] space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-[#191919]">
              <BarChart2 className="w-4 h-4 text-[#4338CA]" />
              <span>실시간 데이터 수집 및 교차 검증 파이프라인</span>
            </div>
            <p className="text-[#5C5A54] leading-relaxed">
              1. <strong>Google Trends KR &amp; 뉴스 RSS</strong>: 오늘 기준 국내 급상승 검색어와 분야별 최신 헤드라인을 수집합니다.<br />
              2. <strong>Google Search AI 교차 분석</strong>: 수집 신호를 바탕으로 실제 화제 인물·사건·숫자 팩트를 검증합니다.<br />
              3. <strong>자동 최신성 유지</strong>: 카테고리·기간 이동 및 10분 경과 복귀 시 최신 데이터로 갱신됩니다.
            </p>
          </div>
        )}

        {/* Progressive-Disclosure Channel Category Pin Panel */}
        {onUpdateChannelBranding && (showChannelPinPanel || (pinnedCat !== 'all' && categoryFilter !== pinnedCat)) && (
          <div className="p-3 rounded-xl bg-white border border-[#E3E2DE] space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#191919]">
                <Target className="w-3.5 h-3.5 text-[#4338CA] shrink-0" />
                <span>내 채널 단일 카테고리 고정</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  aria-label="고정할 채널 카테고리 선택"
                  value={pinnedCat}
                  onChange={(e) => {
                    const nextCat = e.target.value as CategoryType;
                    onUpdateChannelBranding({
                      ...(channelBranding || { pinnedCategory: 'all' }),
                      pinnedCategory: nextCat,
                    });
                    setCategoryFilter(nextCat);
                    ensureSliceFresh(timeFilter, nextCat, sourceChannel);
                  }}
                  className="bg-[#FAF9F7] border border-[#E3E2DE] rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#191919] focus:border-[#4338CA] cursor-pointer"
                >
                  <option value="all">자유 탐색 (고정 해제)</option>
                  <option value="economy">경제·기업인 고정</option>
                  <option value="sports">스포츠 스타 고정</option>
                  <option value="entertainment">연예·가수 고정</option>
                  <option value="actor">배우·드라마 고정</option>
                  <option value="global">글로벌 셀럽 고정</option>
                  <option value="viral">바이럴·밈 고정</option>
                  <option value="social">사회·공공 이슈 고정</option>
                </select>
                <input
                  type="text"
                  aria-label="채널 한 줄 컨셉"
                  value={channelBranding?.channelConcept || ''}
                  onChange={(e) =>
                    onUpdateChannelBranding({
                      ...(channelBranding || { pinnedCategory: pinnedCat }),
                      channelConcept: e.target.value,
                    })
                  }
                  placeholder="채널 컨셉 (예: 기업인 미담 전문)"
                  className="bg-[#FAF9F7] border border-[#E3E2DE] rounded-lg px-2.5 py-1.5 text-xs text-[#37352F] placeholder-[#9B9A97] w-48 sm:w-56 focus:border-[#4338CA]"
                />
              </div>
            </div>
            {pinnedCat !== 'all' && categoryFilter !== pinnedCat && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <span>
                  현재 <strong>{CATEGORIES.find((c) => c.id === pinnedCat)?.label}</strong> 고정 모드입니다. 다른 카테고리를 섞으면 채널 색깔이 흐려질 수 있습니다.
                </span>
                <button
                  type="button"
                  onClick={() => setCategoryFilter(pinnedCat)}
                  className="px-2.5 py-1 rounded-md bg-amber-700 text-white font-semibold text-[11px] shrink-0 cursor-pointer hover:bg-amber-800"
                >
                  고정 카테고리로 복귀
                </button>
              </div>
            )}
          </div>
        )}

        {/* Unified Filter Bar: Channel + Timeframe + Search */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
          {/* Source Channel Segmented Control */}
          <div className="lg:col-span-4 grid grid-cols-4 gap-0.5 p-1 bg-[#F1F1EF] rounded-xl border border-[#E3E2DE] text-xs font-medium">
            <button
              type="button"
              onClick={() => setSourceChannel('all')}
              className={`py-1.5 px-1.5 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                sourceChannel === 'all'
                  ? 'bg-white text-[#191919] shadow-2xs font-semibold'
                  : 'text-[#5C5A54] hover:text-[#191919]'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-[#4338CA] shrink-0" />
              <span className="truncate">전체</span>
            </button>

            <button
              type="button"
              onClick={() => setSourceChannel('youtube')}
              className={`py-1.5 px-1.5 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                sourceChannel === 'youtube'
                  ? 'bg-white text-red-600 shadow-2xs font-semibold'
                  : 'text-[#5C5A54] hover:text-red-600'
              }`}
            >
              <YouTubeIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">유튜브</span>
            </button>

            <button
              type="button"
              onClick={() => setSourceChannel('naver')}
              className={`py-1.5 px-1.5 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                sourceChannel === 'naver'
                  ? 'bg-white text-emerald-700 shadow-2xs font-semibold'
                  : 'text-[#5C5A54] hover:text-emerald-700'
              }`}
            >
              <NaverIcon className="w-3 h-3 text-[#03C75A] shrink-0" />
              <span className="truncate">네이버</span>
            </button>

            <button
              type="button"
              onClick={() => setSourceChannel('instagram')}
              className={`py-1.5 px-1.5 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                sourceChannel === 'instagram'
                  ? 'bg-white text-[#bc1888] shadow-2xs font-semibold'
                  : 'text-[#5C5A54] hover:text-[#bc1888]'
              }`}
            >
              <InstagramIcon className="w-3.5 h-3.5 text-[#e1306c] shrink-0" />
              <span className="truncate">인스타</span>
            </button>
          </div>

          {/* Timeframe Segmented Control */}
          <div className="lg:col-span-4 grid grid-cols-4 gap-0.5 bg-[#F1F1EF] p-1 rounded-xl border border-[#E3E2DE] text-xs">
            {(['24h', '48h', '7d', '30d'] as TimeFilter[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => {
                  setTimeFilter(tf);
                  ensureSliceFresh(tf, categoryFilter, sourceChannel);
                }}
                className={`py-1.5 text-center rounded-lg transition-colors whitespace-nowrap px-1 cursor-pointer tabular-nums ${
                  timeFilter === tf
                    ? 'bg-white text-[#191919] font-semibold shadow-2xs'
                    : 'text-[#5C5A54] hover:text-[#191919] font-medium'
                }`}
              >
                {tf === '24h' && '24시간'}
                {tf === '48h' && '48시간'}
                {tf === '7d' && '7일'}
                {tf === '30d' && '30일'}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-[#9B9A97] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="인물, 채널, 키워드 검색"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="인물·키워드 검색"
              className="w-full h-full min-h-[38px] bg-white border border-[#E3E2DE] rounded-xl pl-9 pr-3 py-1.5 text-xs text-[#191919] placeholder-[#9B9A97] focus:border-[#4338CA] transition"
            />
          </div>
        </div>

        {/* Categories Bar */}
        <div className="w-full min-w-0 max-w-full overflow-x-auto pb-0.5 scrollbar-none text-xs touch-pan-x overscroll-x-contain">
          <div className="flex items-center gap-1.5 w-max min-w-full">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat.id);
                  ensureSliceFresh(timeFilter, cat.id, sourceChannel);
                }}
                className={`whitespace-nowrap px-3 py-1.5 rounded-lg transition-colors font-medium border shrink-0 cursor-pointer ${
                  categoryFilter === cat.id
                    ? 'bg-[#23272A] text-white border-[#23272A] font-semibold'
                    : cat.id === 'upcoming'
                    ? 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE] hover:bg-[#E0E7FF]'
                    : 'bg-white text-[#5C5A54] border-[#E3E2DE] hover:text-[#191919] hover:bg-[#F1F1EF]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Figures Scroll List / Grid */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-[#FAF9F7] space-y-4">
        {/* Status & YouTube Breakout Scouter Bar */}
        <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-[#787774]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[#191919] font-semibold tabular-nums">
              화제 인물 {filteredFigures.length}명
            </span>
            {isLoading ? (
              <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#3730A3] border border-[#C7D2FE] text-[11px] font-medium">
                실시간 검색 중...
              </span>
            ) : isLiveData ? (
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-medium tabular-nums">
                실시간 동기화{lastLiveSyncedAt || lastUpdatedTime ? ` · ${lastLiveSyncedAt || lastUpdatedTime}` : ''}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-md bg-[#F1F1EF] text-[#5C5A54] border border-[#E3E2DE] text-[11px] font-medium">
                기본 큐레이션
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center bg-[#F1F1EF] p-0.5 rounded-lg border border-[#E3E2DE] text-[11px]">
              <button
                type="button"
                onClick={() => setSortBy('virality')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  sortBy === 'virality' ? 'bg-white text-[#191919] font-semibold shadow-2xs' : 'text-[#5C5A54]'
                }`}
              >
                화제성 순
              </button>
              <button
                type="button"
                onClick={() => setSortBy('subRatio')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  sortBy === 'subRatio' ? 'bg-white text-[#191919] font-semibold shadow-2xs' : 'text-[#5C5A54]'
                }`}
                title="구독자 대비 조회수 폭발률 우선 정렬"
              >
                구독자 대비 순
              </button>
            </div>

            <label
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#E3E2DE] text-[11px] font-medium text-[#37352F] cursor-pointer select-none"
              title="유튜브 실측 시 4분 미만 쇼츠 영상만 집계"
            >
              <input
                type="checkbox"
                checked={shortsOnlyYt}
                onChange={(e) => setShortsOnlyYt(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#23272A] cursor-pointer"
              />
              <span>쇼츠(4분↓)</span>
            </label>

            <button
              type="button"
              onClick={async () => {
                if (isMeasuringYt || filteredFigures.length === 0) return;
                setIsMeasuringYt(true);
                setRefreshToast('YouTube Data API v3로 상위 8명의 구독자 대비 조회수 폭발률을 실측 중...');
                try {
                  const map = await measureYoutubeBreakoutForFigures(filteredFigures, {
                    timeframe: timeFilter,
                    shortsOnly: shortsOnlyYt,
                    maxFigures: 8,
                  });
                  if (map.size > 0) {
                    onApplyYoutubeBreakouts?.(map);
                    setSortBy('subRatio');
                    setRefreshToast(`${map.size}명 유튜브 구독자 대비 폭발률 실측 완료 (6시간 캐시)`);
                  } else {
                    setRefreshToast('최근 조건에 맞는 유튜브 영상 데이터를 찾지 못했습니다.');
                  }
                  setTimeout(() => setRefreshToast(null), 4500);
                } catch (err: any) {
                  if (err instanceof SinsooApiError && err.status === 401) {
                    setRefreshToast('YouTube Data API 키가 필요합니다. API 설정에서 키를 입력해 주세요.');
                    onOpenApiSettings?.();
                  } else {
                    setRefreshToast(err?.message || 'YouTube 실측 조회 실패');
                  }
                  setTimeout(() => setRefreshToast(null), 4500);
                } finally {
                  setIsMeasuringYt(false);
                }
              }}
              disabled={isMeasuringYt || filteredFigures.length === 0}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-[#F1F1EF] text-[#37352F] border border-[#E3E2DE] text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-50"
              title="YouTube Data API v3로 구독자 대비 조회수 실측 랭킹 계산"
            >
              <YouTubeIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{isMeasuringYt ? '실측 중...' : 'YouTube 실측'}</span>
            </button>
          </div>
        </div>

        {filteredFigures.length === 0 ? (
          <div className="text-center py-16 px-4 bg-white rounded-xl border border-[#E9E9E7] space-y-3">
            <Compass className="w-8 h-8 text-[#C4C2BC] mx-auto" />
            <p className="text-sm font-semibold text-[#37352F]">조건에 맞는 화제 인물이 없습니다.</p>
            <p className="text-xs text-[#787774]">검색어를 바꾸거나 원하는 인물을 직접 입력해 분석할 수 있습니다.</p>
            <button
              type="button"
              onClick={() => setIsCustomModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#23272A] hover:bg-[#111213] text-white text-xs font-semibold cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>원하는 인물 직접 분석하기</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...filteredFigures]
              .sort((a, b) => {
                if (sortBy === 'subRatio') {
                  const ra = a.youtubeBreakout?.bestSubRatio || 0;
                  const rb = b.youtubeBreakout?.bestSubRatio || 0;
                  if (rb !== ra) return rb - ra;
                }
                if (Boolean(b.isLive) !== Boolean(a.isLive)) {
                  return b.isLive ? 1 : -1;
                }
                if (b.viralityScore !== a.viralityScore) {
                  return b.viralityScore - a.viralityScore;
                }
                return (b.sourceArticlesCount || 0) - (a.sourceArticlesCount || 0);
              })
              .map((fig, idx) => {
                const isSelected = selectedFigure?.id === fig.id;
                const rank = idx + 1;
                const { relatedFigures } = getCardTrendBundle(fig, figures);
                return (
                  <article
                    key={fig.id}
                    onClick={() => onSelectFigure(fig)}
                    className={`group relative p-4 sm:p-5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between bg-white ${
                      isSelected
                        ? 'border-[#23272A] ring-1 ring-[#23272A]'
                        : 'border-[#E9E9E7] hover:border-[#C4C2BC]'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Header row */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FigureAvatar name={fig.name} category={fig.category} imageUrl={fig.imageUrl} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-[11px] font-bold tabular-nums ${
                                  rank <= 3 ? 'text-[#4338CA]' : 'text-[#9B9A97]'
                                }`}
                              >
                                #{rank}
                              </span>
                              <h3 className="font-bold text-[15px] text-[#191919] tracking-tight truncate">
                                {fig.name}
                              </h3>
                              {fig.isLive && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                                  title="실시간 수집 데이터"
                                />
                              )}
                              {(fig.isUpcoming || fig.category === 'upcoming') && (
                                <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#EEF2FF] text-[#3730A3] rounded">
                                  {fig.scheduledDate || '내일 선점'}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#5C5A54] font-medium line-clamp-1 mt-0.5">
                              {fig.title}
                            </p>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F7F7F5] border border-[#E9E9E7] text-[#191919] font-bold text-xs shrink-0 tabular-nums"
                          title="화제성 지수"
                        >
                          <Flame className="w-3 h-3 text-rose-500" />
                          <span>{fig.viralityScore}</span>
                        </div>
                      </div>

                      {/* Multi-Channel Metrics (concise inline strip) */}
                      {fig.channelMetrics && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5C5A54]">
                          {fig.channelMetrics.youtubeViews && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF9F7] border border-[#EDEDEB] tabular-nums">
                              <YouTubeIcon className="w-3 h-3 shrink-0" />
                              <span>{fig.channelMetrics.youtubeViews}</span>
                            </span>
                          )}
                          {fig.channelMetrics.naverRank && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF9F7] border border-[#EDEDEB]">
                              <NaverIcon className="w-2.5 h-2.5 text-[#03C75A] shrink-0" />
                              <span>{fig.channelMetrics.naverRank}</span>
                            </span>
                          )}
                          {fig.channelMetrics.instaReels && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF9F7] border border-[#EDEDEB]">
                              <InstagramIcon className="w-2.5 h-2.5 text-[#e1306c] shrink-0" />
                              <span>{fig.channelMetrics.instaReels}</span>
                            </span>
                          )}
                        </div>
                      )}

                      {/* Real YouTube View-to-Subscriber Breakout (only when measured) */}
                      {fig.youtubeBreakout && (
                        <div className="px-3 py-2 rounded-lg bg-rose-50/70 border border-rose-200/70 text-[11px] text-rose-900 space-y-1">
                          <div className="flex items-center justify-between gap-1.5 flex-wrap font-semibold tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <YouTubeIcon className="w-3 h-3 shrink-0" />
                              구독자 대비 {fig.youtubeBreakout.bestSubRatio}배
                            </span>
                            <span className="text-rose-700">
                              최고 {formatKoreanViewCount(fig.youtubeBreakout.maxViews)}뷰
                            </span>
                          </div>
                          {fig.youtubeBreakout.bestVideoTitle && (
                            <div className="flex items-center justify-between gap-1 text-[10px] text-rose-800/80">
                              <span className="truncate">
                                참여율 {fig.youtubeBreakout.engagementRate}% · {fig.youtubeBreakout.bestChannelTitle || ''}
                              </span>
                              {fig.youtubeBreakout.bestVideoId && (
                                <a
                                  href={`https://www.youtube.com/watch?v=${fig.youtubeBreakout.bestVideoId}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-0.5 font-semibold text-rose-700 hover:underline shrink-0"
                                >
                                  <span>영상</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Single Concise Summary (no duplicated nested box) */}
                      <p className="text-xs text-[#5C5A54] line-clamp-2 leading-relaxed">
                        {fig.buzzSummary}
                      </p>

                      {/* Clean Recessed First 3-Sec Hook */}
                      <div className="px-3 py-2.5 rounded-lg bg-[#F7F7F5] space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-[#787774]">
                          {fig.hookLine ? '첫 3초 훅' : '추천 앵글'}
                        </div>
                        <p className="text-xs text-[#191919] leading-snug line-clamp-2 font-medium">
                          {fig.hookLine ? `“${fig.hookLine}”` : fig.suggestedAngle}
                        </p>
                      </div>

                      {/* Lightweight Companion Figures & Tags */}
                      <div className="space-y-2">
                        {relatedFigures.length > 0 && (
                          <div className="flex items-center flex-wrap gap-1">
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#787774] mr-0.5 shrink-0">
                              <Users className="w-3 h-3" />
                              연관
                            </span>
                            {relatedFigures.map((rel) => (
                              <button
                                key={`${fig.id}-rel-${rel}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCustomName(rel);
                                  setCustomCategory(
                                    fig.category === 'all' || fig.category === 'upcoming'
                                      ? 'economy'
                                      : fig.category
                                  );
                                  setIsCustomModalOpen(true);
                                }}
                                className="text-[10px] px-1.5 py-0.5 rounded bg-[#EEF2FF] hover:bg-[#4338CA] text-[#3730A3] hover:text-white font-medium transition-colors cursor-pointer"
                                title={`'${rel}' 바로 분석하기`}
                              >
                                + {rel}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center flex-wrap gap-1">
                          {fig.tags.slice(0, 4).map((t) => {
                            const key = `${fig.id}-${t}`;
                            const isCopied = copiedTagKey === key;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigator.clipboard?.writeText(`#${t}`).catch(() => {});
                                  setCopiedTagKey(key);
                                  setTimeout(() => setCopiedTagKey((prev) => (prev === key ? null : prev)), 1300);
                                }}
                                className={`text-[10px] px-1.5 py-0.5 rounded transition-colors cursor-pointer inline-flex items-center gap-0.5 ${
                                  isCopied
                                    ? 'bg-emerald-50 text-emerald-700 font-semibold'
                                    : 'bg-[#F1F1EF] hover:bg-[#23272A] text-[#5C5A54] hover:text-white'
                                }`}
                                title="클릭해서 해시태그 복사"
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="w-2.5 h-2.5" />
                                    <span>복사됨</span>
                                  </>
                                ) : (
                                  <span>#{t}</span>
                                )}
                              </button>
                            );
                          })}
                          {fig.tags.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const all = fig.tags.map((t) => `#${t}`).join(' ');
                                navigator.clipboard?.writeText(all).catch(() => {});
                                const allKey = `${fig.id}-all`;
                                setCopiedTagKey(allKey);
                                setTimeout(() => setCopiedTagKey((prev) => (prev === allKey ? null : prev)), 1300);
                              }}
                              className="ml-auto text-[10px] px-1.5 py-0.5 rounded text-[#787774] hover:text-[#191919] hover:bg-[#F1F1EF] inline-flex items-center gap-0.5 cursor-pointer transition-colors"
                              title="태그 전체 복사"
                            >
                              {copiedTagKey === `${fig.id}-all` ? (
                                <Check className="w-2.5 h-2.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-2.5 h-2.5" />
                              )}
                              <span>{copiedTagKey === `${fig.id}-all` ? '완료' : '복사'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Positive Pivot Panel (when requested) */}
                      {pivotMap[fig.id] && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="p-3 rounded-lg bg-emerald-50/80 border border-emerald-200 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold text-emerald-900">
                              긍정 대안: {pivotMap[fig.id].safeAlternativeName}
                            </span>
                            <button
                              type="button"
                              aria-label="긍정 대안 닫기"
                              onClick={() =>
                                setPivotMap((prev) => {
                                  const next = { ...prev };
                                  delete next[fig.id];
                                  return next;
                                })
                              }
                              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-emerald-900 leading-snug">{pivotMap[fig.id].safeAlternativeAngle}</p>
                          <p className="text-[11px] text-emerald-700">{pivotMap[fig.id].whySafe}</p>
                          <button
                            type="button"
                            onClick={() => {
                              const rec = pivotMap[fig.id];
                              onSelectFigure({
                                ...fig,
                                id: `${fig.id}-pivot`,
                                name: rec.safeAlternativeName,
                                title: rec.safeAlternativeAngle,
                                buzzSummary: `${rec.issueContext} 이슈 트래픽을 흡수하는 긍정 대안 서사: ${rec.safeAlternativeAngle}`,
                                controversyOrIssue: rec.safeAlternativeAngle,
                                suggestedAngle: rec.safeAlternativeAngle,
                                hookLine: `${rec.safeAlternativeName}, 지금 이 순간 우리가 꼭 기억해야 할 반전 미담`,
                                positivePivot: rec,
                              });
                            }}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-[11px] transition cursor-pointer"
                          >
                            이 긍정 인물로 쇼츠 제작하기
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Footer Action Row */}
                    <div className="pt-3 mt-3 border-t border-[#EDEDEB] space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        {pinnedCat !== 'all' && fig.category === pinnedCat ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#3730A3] bg-[#EEF2FF] px-2 py-0.5 rounded">
                            <Target className="w-2.5 h-2.5" />
                            내 채널 맞춤
                          </span>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFetchPositivePivot(fig);
                          }}
                          disabled={loadingPivotId === fig.id}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5C5A54] hover:text-emerald-800 transition-colors cursor-pointer disabled:opacity-60"
                          title="논란·부정 이슈 없이 트래픽만 흡수할 긍정 대안 인물 추천받기"
                        >
                          <ShieldAlert className="w-3 h-3 text-emerald-600" />
                          <span>{loadingPivotId === fig.id ? '우회 인물 분석 중...' : '논란 우회 대안'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectFigure(fig);
                          }}
                          className="min-h-[38px] py-2 px-2.5 rounded-lg bg-[#23272A] hover:bg-[#111213] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer touch-manipulation"
                        >
                          <Film className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">쇼츠 제작</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onSelectFigureForCarousel) {
                              onSelectFigureForCarousel(fig);
                            } else {
                              onSelectFigure(fig);
                            }
                          }}
                          className="min-h-[38px] py-2 px-2.5 rounded-lg bg-white hover:bg-[#F1F1EF] text-[#37352F] border border-[#E3E2DE] font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer touch-manipulation"
                        >
                          <Layers className="w-3.5 h-3.5 text-[#5C5A54] shrink-0" />
                          <span className="truncate">캐러셀</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
          </div>
        )}
      </div>

      {/* Modal for adding custom figure */}
      {isCustomModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E9E9E7] rounded-2xl max-w-md w-full p-6 sm:p-7 shadow-xl space-y-4 text-[#37352F]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-[#F1F1EF] text-[#37352F] border border-[#E3E2DE] shrink-0">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#191919] truncate">원하는 인물 직접 AI 분석</h3>
                  <p className="text-xs text-[#787774] truncate">네이버·유튜브·인스타 트렌드를 종합 분석합니다.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCustomModalOpen(false)}
                className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-[#F1F1EF] hover:bg-rose-50 text-[#787774] hover:text-rose-600 font-medium text-xs transition cursor-pointer shrink-0 active:scale-95"
                title="닫기"
              >
                <X className="w-3.5 h-3.5" />
                <span>닫기</span>
              </button>
            </div>

            <form onSubmit={handleCustomSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#37352F] mb-1.5">
                  인물 이름 또는 별칭
                </label>
                <input
                  type="text"
                  required
                  placeholder="예: 안성재, 손흥민, 변우석, 로제, 페이커..."
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full bg-[#FAF9F7] border border-[#E3E2DE] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#37352F] placeholder-[#9B9A97] focus:outline-none focus:border-[#23272A] focus:ring-1 focus:ring-[#23272A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#37352F] mb-1.5">
                  카테고리
                </label>
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as CategoryType)}
                  className="w-full bg-[#FAF9F7] border border-[#E3E2DE] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#37352F] focus:outline-none focus:border-[#23272A] font-medium"
                >
                  <option value="entertainment">연예·가수</option>
                  <option value="actor">배우·드라마</option>
                  <option value="sports">스포츠</option>
                  <option value="economy">경제·기업인</option>
                  <option value="social">사회·이슈</option>
                  <option value="global">글로벌 셀럽</option>
                </select>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCustomModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-[#787774] hover:text-[#37352F] bg-[#F1F1EF]"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCustom || !customName.trim()}
                  className="flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#23272A] hover:bg-[#111213] text-white transition shadow-xs disabled:opacity-50"
                >
                  {isSubmittingCustom ? (
                    <>
                      <RotateCw className="w-3.5 h-3.5 animate-spin" />
                      <span>포털 빅데이터 교차 분석 중...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>분석 및 대본 기획 시작</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
