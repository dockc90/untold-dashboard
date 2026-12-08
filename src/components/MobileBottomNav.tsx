import React from 'react';
import { Sparkles, Layers, Flame, FolderHeart, Compass } from 'lucide-react';
import { AppTab } from './Header';

interface MobileBottomNavProps {
  currentTab: AppTab;
  setCurrentTab: (tab: AppTab) => void;
  savedCount: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  setCurrentTab,
  savedCount,
}) => {
  const tabs: Array<{ id: AppTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'studio', label: '쇼츠 제작', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'carousel', label: '캐러셀', icon: <Layers className="w-4 h-4" /> },
    { id: 'viral', label: '썸네일', icon: <Flame className="w-4 h-4" /> },
    { id: 'saved', label: '보관함', icon: <FolderHeart className="w-4 h-4" />, badge: savedCount > 0 ? savedCount : undefined },
    { id: 'about', label: '소개', icon: <Compass className="w-4 h-4" /> },
  ];

  return (
    <nav
      aria-label="모바일 하단 내비게이션"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FBFBFA]/95 backdrop-blur-sm border-t border-[#EDEDEB] pb-safe"
    >
      <div className="grid grid-cols-5 h-14 max-w-md mx-auto px-1">
        {tabs.map((tab) => {
          const isActive = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                setCurrentTab(tab.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer touch-manipulation ${
                isActive ? 'text-[#191919] font-semibold' : 'text-[#787774] font-medium hover:text-[#37352F]'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg transition-colors ${
                  isActive ? 'bg-[#EEF2FF] text-[#4338CA]' : 'text-current'
                }`}
              >
                {tab.icon}
              </div>
              <span className="text-[10px] tracking-tight leading-none">{tab.label}</span>
              {tab.badge !== undefined && (
                <span className="absolute top-1 right-2.5 px-1.5 py-0.5 min-w-[16px] text-center text-[9px] leading-none font-bold bg-[#23272A] text-white rounded-full tabular-nums">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
