import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Film,
  FolderHeart,
  Flame,
  Layers,
  KeyRound,
  Video,
  Briefcase,
  Zap,
  BookOpen,
  Compass,
  Mail,
} from 'lucide-react';
import { UserAccountState } from '../utils/subscription';
import {
  getActiveGeminiKey,
  getActiveYoutubeKey,
  getActiveElevenLabsKey,
} from '../services/sinsooApi';

export type AppTab = 'studio' | 'carousel' | 'viral' | 'saved' | 'about';

interface HeaderProps {
  currentTab: AppTab;
  setCurrentTab: (tab: AppTab) => void;
  savedCount: number;
  onResetToHome?: () => void;
  onOpenApiSettings?: () => void;
  onOpenMediaCollector?: () => void;
  onOpenSponsorKit?: () => void;
  onOpenManual?: () => void;
  onOpenPricing?: () => void;
  onOpenNewsletter?: () => void;
  account?: UserAccountState;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
  savedCount,
  onResetToHome,
  onOpenApiSettings,
  onOpenMediaCollector,
  onOpenSponsorKit,
  onOpenManual,
  onOpenPricing,
  onOpenNewsletter,
  account,
}) => {
  const [hasGemini, setHasGemini] = useState(() => Boolean(getActiveGeminiKey()));
  const [hasYt, setHasYt] = useState(() => Boolean(getActiveYoutubeKey()));
  const [hasEleven, setHasEleven] = useState(() => Boolean(getActiveElevenLabsKey()));

  useEffect(() => {
    const syncKeys = () => {
      setHasGemini(Boolean(getActiveGeminiKey()));
      setHasYt(Boolean(getActiveYoutubeKey()));
      setHasEleven(Boolean(getActiveElevenLabsKey()));
    };
    window.addEventListener('autoshorts:sinsoo-settings-changed', syncKeys);
    return () => window.removeEventListener('autoshorts:sinsoo-settings-changed', syncKeys);
  }, []);

  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'studio', label: '쇼츠 제작', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'carousel', label: '캐러셀', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'viral', label: '썸네일', icon: <Flame className="w-3.5 h-3.5" /> },
    { id: 'saved', label: '보관함', icon: <FolderHeart className="w-3.5 h-3.5" />, badge: savedCount > 0 ? savedCount : undefined },
    { id: 'about', label: '소개', icon: <Compass className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="sticky top-0 z-50 bg-[#FBFBFA]/95 backdrop-blur-sm border-b border-[#EDEDEB] text-[#37352F] w-full">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="h-14 sm:h-15 flex items-center justify-between gap-2">
          {/* Brand */}
          <button
            type="button"
            onClick={() => {
              if (onResetToHome) {
                onResetToHome();
              } else {
                setCurrentTab('studio');
              }
            }}
            className="flex items-center gap-2.5 text-left group transition cursor-pointer rounded-lg shrink-0"
            title="홈 화면(트렌드 인물 선택)으로 이동"
          >
            <div className="w-8 h-8 rounded-lg bg-[#23272A] text-white flex items-center justify-center group-hover:bg-[#111213] transition-colors shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-[15px] sm:text-base tracking-tight text-[#191919]">
                  Untold
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-[#F1F1EF] text-[#5C5A54] border border-[#E3E2DE] leading-none">
                  AutoShorts
                </span>
              </div>
              <p className="hidden lg:block text-[11px] text-[#787774] font-normal mt-0.5">
                화제의 인물 쇼츠 스튜디오
              </p>
            </div>
          </button>

          {/* Mobile Utility Actions */}
          <div className="flex items-center md:hidden gap-1">
            {onOpenNewsletter && (
              <button
                type="button"
                onClick={onOpenNewsletter}
                aria-label="매일 오전 7시 뉴스레터"
                className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-[#F1F1EF] hover:bg-[#E9E9E7] text-[#191919] border border-[#E3E2DE] text-[11px] font-semibold cursor-pointer transition"
              >
                <Mail className="w-3.5 h-3.5 text-[#4338CA]" />
                <span>07시</span>
              </button>
            )}
            {onOpenManual && (
              <button
                type="button"
                onClick={onOpenManual}
                aria-label="쇼츠 제작 매뉴얼"
                title="쇼츠 제작 매뉴얼"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#5C5A54] hover:text-[#191919] hover:bg-[#F1F1EF] cursor-pointer transition"
              >
                <BookOpen className="w-4 h-4" />
              </button>
            )}
            {onOpenSponsorKit && (
              <button
                type="button"
                onClick={onOpenSponsorKit}
                aria-label="내 협찬 단가표"
                title="내 협찬 단가표"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#5C5A54] hover:text-[#191919] hover:bg-[#F1F1EF] cursor-pointer transition"
              >
                <Briefcase className="w-4 h-4" />
              </button>
            )}
            {onOpenMediaCollector && (
              <button
                type="button"
                onClick={onOpenMediaCollector}
                aria-label="소재 수집 및 녹화"
                title="소재 수집 및 녹화"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#5C5A54] hover:text-[#191919] hover:bg-[#F1F1EF] cursor-pointer transition"
              >
                <Video className="w-4 h-4" />
              </button>
            )}
            {onOpenPricing ? (
              <button
                type="button"
                onClick={onOpenPricing}
                aria-label="요금제 및 잔여 크레딧"
                className="inline-flex items-center gap-1 px-2 h-8 rounded-lg bg-[#F1F1EF] text-[#191919] border border-[#E3E2DE] text-[11px] font-semibold cursor-pointer tabular-nums"
              >
                <Zap className="w-3 h-3 text-[#4338CA]" />
                <span>{account?.plan === 'agency' ? '무제한' : `${account?.creditsRemaining ?? 5}회`}</span>
              </button>
            ) : onOpenApiSettings ? (
              <button
                type="button"
                onClick={onOpenApiSettings}
                aria-label="API 키 설정"
                className="inline-flex items-center gap-1 px-2 h-8 rounded-lg bg-[#F1F1EF] text-[#37352F] border border-[#E3E2DE] text-[11px] font-semibold cursor-pointer"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${hasGemini ? 'bg-emerald-500' : 'bg-[#9B9A97]'}`} />
                <KeyRound className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          {/* Desktop Navigation + Restrained Utility Toolbar */}
          <div className="hidden md:flex items-center gap-2 lg:gap-3">
            <nav aria-label="주요 작업 영역" className="flex items-center gap-0.5 bg-[#F1F1EF] p-1 rounded-xl border border-[#E3E2DE] text-xs">
              {navItems.map((item) => {
                const isActive = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setCurrentTab(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-white text-[#191919] font-semibold shadow-2xs'
                        : 'text-[#5C5A54] hover:text-[#191919] hover:bg-white/60 font-medium'
                    }`}
                  >
                    <span className={isActive ? 'text-[#4338CA]' : 'text-[#787774]'}>{item.icon}</span>
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="ml-0.5 px-1.5 py-0.5 text-[10px] leading-none bg-[#23272A] text-white font-semibold rounded-full tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="h-5 w-px bg-[#E3E2DE]" aria-hidden="true" />

            <div className="flex items-center gap-1">
              {onOpenNewsletter && (
                <button
                  type="button"
                  onClick={onOpenNewsletter}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#EEF2FF] hover:bg-[#E0E7FF] border border-[#C7D2FE] text-xs font-semibold text-[#3730A3] transition-colors cursor-pointer"
                  title="매일 오전 7시 모닝 브리핑 구독 및 미리보기"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>07:00 브리핑</span>
                </button>
              )}

              {onOpenManual && (
                <button
                  type="button"
                  onClick={onOpenManual}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[#5C5A54] hover:text-[#191919] hover:bg-[#F1F1EF] text-xs font-medium transition-colors cursor-pointer"
                  title="제작 실전 매뉴얼 보기 및 다운로드"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">매뉴얼</span>
                </button>
              )}

              {onOpenSponsorKit && (
                <button
                  type="button"
                  onClick={onOpenSponsorKit}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[#5C5A54] hover:text-[#191919] hover:bg-[#F1F1EF] text-xs font-medium transition-colors cursor-pointer"
                  title="내 채널 협찬 단가표 및 제안서"
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">협찬 단가표</span>
                </button>
              )}

              {onOpenMediaCollector && (
                <button
                  type="button"
                  onClick={onOpenMediaCollector}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[#5C5A54] hover:text-[#191919] hover:bg-[#F1F1EF] text-xs font-medium transition-colors cursor-pointer"
                  title="화면 녹화 · 소재 찾기 · 로컬 자료함"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>소재·녹화</span>
                </button>
              )}

              {onOpenPricing ? (
                <button
                  type="button"
                  onClick={onOpenPricing}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F1F1EF] border border-[#E3E2DE] text-xs font-semibold text-[#191919] transition-colors cursor-pointer tabular-nums"
                  title="요금제 · 잔여 크레딧 · 계정 관리"
                >
                  <Zap className="w-3.5 h-3.5 text-[#4338CA]" />
                  <span>{account?.plan === 'agency' ? '무제한' : `잔여 ${account?.creditsRemaining ?? 5}회`}</span>
                </button>
              ) : onOpenApiSettings ? (
                <button
                  type="button"
                  onClick={onOpenApiSettings}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F1F1EF] border border-[#E3E2DE] text-xs font-medium text-[#37352F] transition-colors cursor-pointer"
                  title="Gemini · YouTube · ElevenLabs API 설정"
                >
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className={`w-1.5 h-1.5 rounded-full ${hasGemini ? 'bg-emerald-500' : 'bg-[#C4C2BC]'}`} />
                    <span className={`w-1.5 h-1.5 rounded-full ${hasYt ? 'bg-emerald-500' : 'bg-[#C4C2BC]'}`} />
                    <span className={`w-1.5 h-1.5 rounded-full ${hasEleven ? 'bg-emerald-500' : 'bg-[#C4C2BC]'}`} />
                  </span>
                  <KeyRound className="w-3.5 h-3.5 text-[#5C5A54]" />
                  <span>API 설정</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
