/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { Header, AppTab } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { TrendRadar, normalizeChannel } from './components/TrendRadar';
import { ScriptStudio } from './components/ScriptStudio';
import { ErrorBoundary } from './components/ErrorBoundary';

// Code-split heavy studio modules for ultra-lightweight initial mobile loading
const VideoRendererModal = lazy(() => import('./components/VideoRendererModal').then(m => ({ default: m.VideoRendererModal })));
const CarouselStudio = lazy(() => import('./components/CarouselStudio').then(m => ({ default: m.CarouselStudio })));
const ViralStudio = lazy(() => import('./components/ViralStudio').then(m => ({ default: m.ViralStudio })));
const SavedProjectsView = lazy(() => import('./components/SavedProjectsView').then(m => ({ default: m.SavedProjectsView })));
const VideoRepurposeStudio = lazy(() => import('./components/VideoRepurposeStudio').then(m => ({ default: m.VideoRepurposeStudio })));
const MediaCollectorModal = lazy(() => import('./components/MediaCollectorModal').then(m => ({ default: m.MediaCollectorModal })));
const ApiSettingsModal = lazy(() => import('./components/ApiSettingsModal').then(m => ({ default: m.ApiSettingsModal })));
const NewsletterModal = lazy(() => import('./components/NewsletterModal').then(m => ({ default: m.NewsletterModal })));
const SponsorKitModal = lazy(() => import('./components/SponsorKitModal').then(m => ({ default: m.SponsorKitModal })));
const PricingModal = lazy(() => import('./components/PricingModal').then(m => ({ default: m.PricingModal })));
const ManualModal = lazy(() => import('./components/ManualModal').then(m => ({ default: m.ManualModal })));
const AboutProgramView = lazy(() => import('./components/AboutProgramView').then(m => ({ default: m.AboutProgramView })));

const StudioLoadingFallback: React.FC<{ label?: string }> = ({ label = '스튜디오 로딩 중...' }) => (
  <div className="flex-1 flex flex-col items-center justify-center p-8 min-h-[360px] text-slate-500 space-y-3 animate-fade-in">
    <div className="w-9 h-9 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
    <span className="text-xs font-black text-slate-700">{label}</span>
  </div>
);
import { INITIAL_TRENDING_FIGURES } from './data/initialTrends';
import { SAMPLE_PROJECT } from './data/sampleProject';
import { TrendingFigure, ShortsProject, CategoryType, TimeFilter, TargetPersona, VideoMoodTone, ScriptFormatType, ScriptSpeechTone, SourceChannel, SceneItem, YoutubeBreakoutMetric, ChannelBranding } from './types';
import { AlertCircle, X, ArrowLeft, Flame, Sparkles } from 'lucide-react';
import { 
  fetchProjectsFromSupabase, 
  saveProjectToSupabase, 
  deleteProjectFromSupabase, 
  isSupabaseConfigured,
  fetchProjectsBySyncCode,
  fetchDraftFromServer
} from './lib/supabase';
import { 
  saveProjectToIDB, 
  saveProjectsToIDB, 
  getAllProjectsFromIDB, 
  deleteProjectFromIDB 
} from './utils/indexedDb';
import { generateClientFallbackScript } from './utils/fallbackGenerator';
import { getSceneFallbackImage } from './utils/sceneImages';
import { analyzeLiveFigure, fetchLiveTrendingFigures, formatKoreanViewCount, generateShortsScriptDirect, getActiveGeminiKey, loadSinsooSettings } from './services/sinsooApi';
import { resolveVoiceOption } from './data/voices';
import { loadAccountState, consumeAccountCredit, UserAccountState } from './utils/subscription';

const LIVE_TRENDS_CACHE_KEY = 'autoshorts_live_trends_v2';
const LIVE_TRENDS_TTL_MS = 10 * 60 * 1000;

function getKstTodayKey(): string {
  try {
    return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function normalizeFigureKey(name: string): string {
  return String(name || '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[^가-힣a-zA-Z0-9]/g, '')
    .toLowerCase();
}

const STORAGE_KEY = 'autoshorts_saved_projects_v2';

function isValidShortsProject(p: any): p is ShortsProject {
  return Boolean(p && !p.__system && typeof p.id === 'string' && typeof p.figureName === 'string' && Array.isArray(p.scenes));
}

function sanitizeProjectsList(list: any): ShortsProject[] {
  if (!Array.isArray(list)) return [];
  return list.filter(isValidShortsProject);
}

// Helper: Perfectly merges project lists while strictly preserving all user-configured photos & scene assets
export function mergeProjectsPreservingPhotos(existingList: ShortsProject[], incomingList: ShortsProject[]): ShortsProject[] {
  const safeExisting = sanitizeProjectsList(existingList);
  const safeIncoming = sanitizeProjectsList(incomingList);
  const map = new Map<string, ShortsProject>();
  const existingMap = new Map<string, ShortsProject>();
  safeExisting.forEach((p) => existingMap.set(p.id, p));

  safeIncoming.forEach((incoming) => {
    const existing = existingMap.get(incoming.id);
    if (!existing) {
      map.set(incoming.id, incoming);
    } else {
      const incScenes = Array.isArray(incoming.scenes) ? incoming.scenes : [];
      // Merge scenes: prioritize scene with uploadedImageUrl so photos are NEVER lost!
      const mergedScenes: SceneItem[] = incScenes.map((incScene, idx) => {
        const existScene = existing.scenes?.[idx];
        return {
          ...incScene,
          uploadedImageUrl: incScene.uploadedImageUrl || existScene?.uploadedImageUrl,
          motionEffect: incScene.motionEffect || existScene?.motionEffect || 'zoom_in',
        };
      });

      if (existing.scenes && existing.scenes.length > incScenes.length) {
        for (let i = incScenes.length; i < existing.scenes.length; i++) {
          mergedScenes.push(existing.scenes[i]);
        }
      }

      map.set(incoming.id, {
        ...incoming,
        scenes: mergedScenes,
        customTextOverlays: incoming.customTextOverlays || existing.customTextOverlays,
        channelLogoOverlay: incoming.channelLogoOverlay || existing.channelLogoOverlay,
        backdropStyle: incoming.backdropStyle || existing.backdropStyle,
        photoAspectRatio: incoming.photoAspectRatio || existing.photoAspectRatio,
        selectedVoiceId: incoming.selectedVoiceId || existing.selectedVoiceId,
        voiceSpeedMultiplier: incoming.voiceSpeedMultiplier || existing.voiceSpeedMultiplier,
      });
    }
  });

  safeExisting.forEach((local) => {
    if (!map.has(local.id)) {
      map.set(local.id, local);
    }
  });

  return Array.from(map.values());
}

export default function App() {
  const [currentTab, setCurrentTab] = useState<AppTab>('studio');
  const [studioStep, setStudioStep] = useState<'trends' | 'editor' | 'renderer'>('trends');
  const [figures, setFigures] = useState<TrendingFigure[]>(INITIAL_TRENDING_FIGURES);
  const [selectedFigure, setSelectedFigure] = useState<TrendingFigure | null>(INITIAL_TRENDING_FIGURES[0]);
  const [currentProject, setCurrentProject] = useState<ShortsProject | null>(SAMPLE_PROJECT);
  const [savedProjects, setSavedProjects] = useState<ShortsProject[]>([]);
  const [draftProject, setDraftProject] = useState<ShortsProject | null>(null);
  const [isLoadingTrends, setIsLoadingTrends] = useState<boolean>(false);
  const [isLiveTrendsLoaded, setIsLiveTrendsLoaded] = useState<boolean>(false);
  const [lastLiveSyncedAt, setLastLiveSyncedAt] = useState<string | null>(null);
  const [isGeneratingScript, setIsGeneratingScript] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Video renderer modal state
  const [isVideoRendererOpen, setIsVideoRendererOpen] = useState(false);
  const [renderingProject, setRenderingProject] = useState<ShortsProject | null>(SAMPLE_PROJECT);
  const [viralTopic, setViralTopic] = useState<string>('손흥민');

  // Sinsoo Studio features: Repurpose Track A, API Settings, Media Collector
  const [studioMode, setStudioMode] = useState<'trends_new' | 'repurpose'>('trends_new');
  const [isApiSettingsOpen, setIsApiSettingsOpen] = useState(false);
  const [isNewsletterOpen, setIsNewsletterOpen] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('open') === 'newsletter';
    } catch {
      return false;
    }
  });
  const [isSponsorKitOpen, setIsSponsorKitOpen] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [isPricingOpen, setIsPricingOpen] = useState(false);
  const [account, setAccount] = useState<UserAccountState>(() => loadAccountState());
  const [showQuickstartBanner, setShowQuickstartBanner] = useState<boolean>(() => {
    try {
      return localStorage.getItem('untold_quickstart_dismissed_v1') !== '1';
    } catch {
      return true;
    }
  });
  const [channelBranding, setChannelBranding] = useState<ChannelBranding>(() => {
    try {
      const raw = localStorage.getItem('untold_channel_branding_v1');
      if (raw) return JSON.parse(raw);
    } catch {}
    return { pinnedCategory: 'all', channelConcept: '' };
  });
  const handleUpdateChannelBranding = (next: ChannelBranding) => {
    setChannelBranding(next);
    try {
      localStorage.setItem('untold_channel_branding_v1', JSON.stringify(next));
    } catch {}
  };
  const [isMediaCollectorOpen, setIsMediaCollectorOpen] = useState(false);
  const [mediaCollectorQuery, setMediaCollectorQuery] = useState('');
  const [incomingRepurposeFile, setIncomingRepurposeFile] = useState<File | null>(null);

  // Mobile / PC native back button & history management
  const isPopStateRef = useRef(false);
  const prevHistoryStateRef = useRef<{ tab: AppTab; step: 'trends' | 'editor' | 'renderer'; isModal: boolean }>({
    tab: currentTab,
    step: studioStep,
    isModal: isVideoRendererOpen,
  });
  const [exitToastMessage, setExitToastMessage] = useState<string | null>(null);
  const lastBackPressTimeRef = useRef<number>(0);

  // 1. Initial State & PopState Listener (핸드폰/PC 브라우저 자체 뒤로가기)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Root guard state for mobile double-back exit
    const rootState = {
      tab: 'studio',
      step: 'trends',
      isModalOpen: false,
      isRoot: true,
      depth: 0,
    };

    if (!window.history.state || window.history.state.depth === undefined) {
      window.history.replaceState(rootState, '');
      window.history.pushState({ tab: 'studio', step: 'trends', depth: 0, isRoot: false }, '');
    }

    const handlePopState = (event: PopStateEvent) => {
      isPopStateRef.current = true;
      const state = event.state;

      // Check if user popped into the root guard state
      if (state && state.isRoot) {
        const now = Date.now();
        if (now - lastBackPressTimeRef.current < 2200) {
          // Double back pressed within 2.2 seconds -> allow exit
          window.history.back();
          return;
        }

        // First back press at root -> Show gentle toast & restore history position so window doesn't close
        lastBackPressTimeRef.current = now;
        setExitToastMessage('💡 뒤로가기 버튼을 한 번 더 누르면 창이 닫힙니다.');
        setTimeout(() => setExitToastMessage(null), 2500);

        // Repush to keep the guard alive
        window.history.pushState({ tab: 'studio', step: 'trends', depth: 0, isRoot: false }, '');
        setCurrentTab('studio');
        setStudioStep('trends');
        setIsVideoRendererOpen(false);
        setTimeout(() => {
          isPopStateRef.current = false;
        }, 60);
        return;
      }

      // Normal navigation popstate (ignore null/unknown states so file pickers or external events never reset the current studio step)
      if (state && typeof state === 'object' && (state.tab || state.step)) {
        if (state.tab) setCurrentTab(state.tab);
        if (state.step) setStudioStep(state.step);
        setIsVideoRendererOpen(Boolean(state.isModalOpen));

        prevHistoryStateRef.current = {
          tab: state.tab || 'studio',
          step: state.step || 'trends',
          isModal: Boolean(state.isModalOpen),
        };
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });

      setTimeout(() => {
        isPopStateRef.current = false;
      }, 80);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // 2. Synchronize history on forward user actions (Step changes, tab switches, modal opens)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isPopStateRef.current) return;

    const prev = prevHistoryStateRef.current;
    const isChanged = prev.tab !== currentTab || prev.step !== studioStep || prev.isModal !== isVideoRendererOpen;

    if (isChanged) {
      let depth = 0;
      if (currentTab !== 'studio') {
        depth = 1;
      } else if (studioStep === 'editor') {
        depth = 1;
      } else if (studioStep === 'renderer') {
        depth = 2;
      }
      if (isVideoRendererOpen) depth += 1;

      const nextState = {
        tab: currentTab,
        step: studioStep,
        isModalOpen: isVideoRendererOpen,
        depth,
        isRoot: false,
      };

      window.history.pushState(nextState, '');

      prevHistoryStateRef.current = {
        tab: currentTab,
        step: studioStep,
        isModal: isVideoRendererOpen,
      };
    }
  }, [currentTab, studioStep, isVideoRendererOpen]);

  // 3. Prevent accidental tab close or page leave when user has an active script draft
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (studioStep === 'editor' || studioStep === 'renderer') {
        e.preventDefault();
        e.returnValue = '작성 중인 쇼츠 대본이나 영상 설정이 있습니다. 정말 나가시겠습니까?';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [studioStep]);

  // Load saved projects on mount: LocalStorage cache + IndexedDB + Supabase Cloud Database sync
  useEffect(() => {
    // 1. Immediate local cache retrieval (LocalStorage)
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const clean = sanitizeProjectsList(parsed);
        if (clean.length > 0) {
          setSavedProjects(clean);
          if (Array.isArray(parsed) && clean.length !== parsed.length) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
          }
        } else {
          setSavedProjects([SAMPLE_PROJECT]);
          localStorage.setItem(STORAGE_KEY, JSON.stringify([SAMPLE_PROJECT]));
        }
      } else {
        setSavedProjects([SAMPLE_PROJECT]);
      }
    } catch (e) {
      console.warn('Local storage load warning:', e);
      setSavedProjects([SAMPLE_PROJECT]);
    }

    // 1-B. IndexedDB retrieval (Restores high-res photo assets without localStorage quota limits)
    getAllProjectsFromIDB().then((idbProjects) => {
      const cleanIdb = sanitizeProjectsList(idbProjects);
      if (cleanIdb.length > 0) {
        setSavedProjects((prev) => mergeProjectsPreservingPhotos(prev, cleanIdb));
      }
      if (Array.isArray(idbProjects) && cleanIdb.length !== idbProjects.length) {
        saveProjectsToIDB(cleanIdb).catch(console.warn);
      }
    }).catch(console.warn);

    // 2. Draft retrieval (Auto-save)
    try {
      const localDraft = localStorage.getItem('untold_autosave_draft');
      if (localDraft) {
        const parsedDraft = JSON.parse(localDraft);
        if (parsedDraft && parsedDraft.fullScript) {
          setDraftProject(parsedDraft);
        }
      }
    } catch (e) {}

    fetchDraftFromServer().then((srvDraft) => {
      if (srvDraft && srvDraft.fullScript) {
        setDraftProject((prev) => {
          if (!prev) return srvDraft;
          const timeA = new Date(prev.autoSavedAt || 0).getTime();
          const timeB = new Date(srvDraft.autoSavedAt || 0).getTime();
          return timeB > timeA ? srvDraft : prev;
        });
      }
    }).catch(() => {});

    // 3. Background async sync with Supabase / Cloud Store (with photo-preservation)
    fetchProjectsFromSupabase().then((cloudProjects) => {
      if (cloudProjects && cloudProjects.length > 0) {
        setSavedProjects((prev) => {
          const merged = mergeProjectsPreservingPhotos(prev, cloudProjects);
          saveProjectsToIDB(merged).catch(console.warn);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          } catch (qErr) {
            console.warn('LocalStorage quota warning in initial cloud sync:', qErr);
          }
          return merged;
        });
      }
    }).catch((err) => {
      console.warn('Supabase initial fetch failed, using local cache:', err);
    });

    // 4. Check for URL sync code parameter (?sync_code=123456) or persistently paired sync code
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlCode = params.get('sync_code');
      const savedCode = localStorage.getItem('untold_paired_sync_code');
      const activeCode = urlCode || savedCode;

      if (activeCode) {
        const cleanCode = activeCode.replace(/[^0-9]/g, '');
        if (cleanCode.length === 6) {
          if (urlCode) {
            localStorage.setItem('untold_paired_sync_code', cleanCode);
          }
          fetchProjectsBySyncCode(cleanCode).then((imported) => {
            if (imported && imported.length > 0) {
              handleImportProjects(imported);
            }
          }).catch(() => {});
        }
      }

      // 4-B. Newsletter & external deep-link support (?open=newsletter or ?figure=<name>&action=shorts|carousel)
      const openParam = params.get('open');
      const figureParam = params.get('figure')?.trim();
      const actionParam = params.get('action');

      if (openParam === 'newsletter') {
        setIsNewsletterOpen(true);
        try {
          const cleanUrl = new URL(window.location.href);
          ['open', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].forEach((k) =>
            cleanUrl.searchParams.delete(k)
          );
          window.history.replaceState(window.history.state, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
        } catch {}
      } else if (figureParam) {
        const targetKey = normalizeFigureKey(figureParam);
        const existingFig = INITIAL_TRENDING_FIGURES.find(
          (f) => normalizeFigureKey(f.name) === targetKey || f.name.includes(figureParam)
        );
        const resolvedFig: TrendingFigure = existingFig || {
          id: `fig-deeplink-${Date.now()}`,
          name: figureParam,
          title: `${figureParam} 오늘 오전 7시 브리핑 추천 소재`,
          category: 'viral',
          viralityScore: 97,
          timeframe: '24h',
          buzzSummary: `${figureParam} 관련 최신 화제 포인트를 바로 쇼츠·캐러셀로 제작할 수 있습니다.`,
          controversyOrIssue: `${figureParam} 최근 이슈 및 핵심 반응`,
          suggestedAngle: `${figureParam}의 결정적 장면을 첫 3초 훅으로 압축한 숏폼 구성`,
          hookLine: `지금 가장 주목받는 ${figureParam}, 핵심 장면부터 짚어봅니다`,
          tags: [figureParam, '오전7시브리핑', '쇼츠'],
          primaryChannel: 'multi',
          isHot: true,
          isLive: true,
        };
        setFigures((prev) => [
          resolvedFig,
          ...prev.filter((p) => normalizeFigureKey(p.name) !== normalizeFigureKey(resolvedFig.name)),
        ]);
        setSelectedFigure(resolvedFig);
        setViralTopic(resolvedFig.name);

        if (actionParam === 'carousel') {
          setCurrentTab('carousel');
        } else {
          const draftProj: ShortsProject = {
            id: `proj-${Date.now()}`,
            figureName: resolvedFig.name,
            category: resolvedFig.category,
            targetPersona: '4060_emotional',
            targetDuration: 60,
            videoTone: 'Cinematic',
            hooks: [
              {
                type: 'question',
                label: '첫 3초 훅 추천',
                text: resolvedFig.hookLine || `지금 ${resolvedFig.name}이 주목받는 결정적 이유`,
              },
            ],
            selectedHookIndex: 0,
            titles: [`${resolvedFig.name} 오늘 화제 핵심 정리 #shorts`],
            hashtags: resolvedFig.tags.map((t) => `#${t}`),
            description: resolvedFig.buzzSummary,
            pinnedComment: `${resolvedFig.name} 이야기에 대해 어떻게 생각하시나요?`,
            fullScript: `${resolvedFig.hookLine || resolvedFig.title}\n\n${resolvedFig.buzzSummary}\n\n${resolvedFig.controversyOrIssue}`,
            scenes: [
              {
                sceneNumber: 1,
                timeRange: '00:00 - 00:05',
                narration: resolvedFig.hookLine || resolvedFig.title,
                visualGuide: `${resolvedFig.name} 대표 사진 클로즈업`,
                imageSearchKeyword: `${resolvedFig.name} 고화질`,
                visualEffect: '슬로우 줌인',
                uploadedImageUrl: resolvedFig.imageUrl || getSceneFallbackImage(resolvedFig.name, resolvedFig.category, 0),
                motionEffect: 'zoom_in',
              },
            ],
            copyrightDefenseNote: '2차 저작물 공정 이용 가이드 준수',
            charCount: 300,
            estimatedSeconds: 45,
            createdAt: new Date().toISOString(),
            isSaved: false,
            selectedVoiceId: resolveVoiceOption(loadSinsooSettings().voice).id,
            voiceSpeedMultiplier: 1.1,
            ttsModel: loadSinsooSettings().ttsModel,
            ttsStyle: loadSinsooSettings().ttsStyle,
            photoAspectRatio: '1:1',
            backdropStyle: 'blur',
          };
          setCurrentProject(draftProj);
          setRenderingProject(draftProj);
          setCurrentTab('studio');
          setStudioStep('editor');
        }

        // Clean deep-link params from address bar without breaking back-button history state
        try {
          const cleanUrl = new URL(window.location.href);
          ['figure', 'action', 'open', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].forEach((k) =>
            cleanUrl.searchParams.delete(k)
          );
          window.history.replaceState(window.history.state, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
        } catch {}
      }

      // Auto-sync on window focus (when switching between PC and Phone tabs)
      const onFocusSync = () => {
        const paired = localStorage.getItem('untold_paired_sync_code');
        if (paired) {
          fetchProjectsBySyncCode(paired).then((imported) => {
            if (imported && imported.length > 0) {
              handleImportProjects(imported);
            }
          }).catch(() => {});
        } else {
          handleSyncRefresh();
        }
      };
      window.addEventListener('focus', onFocusSync);
      return () => {
        window.removeEventListener('focus', onFocusSync);
      };
    }
  }, []);

  const handleSyncRefresh = async () => {
    try {
      // 1. If paired sync code exists, fetch from paired channel first
      if (typeof window !== 'undefined') {
        const paired = localStorage.getItem('untold_paired_sync_code');
        if (paired) {
          const clean = paired.replace(/[^0-9]/g, '');
          const imported = await fetchProjectsBySyncCode(clean);
          if (imported && imported.length > 0) {
            handleImportProjects(imported);
            return;
          }
        }
      }

      // 2. Fallback to Supabase cloud fetch
      const cloudProjects = await fetchProjectsFromSupabase();
      if (cloudProjects && cloudProjects.length > 0) {
        setSavedProjects((prev) => {
          const merged = mergeProjectsPreservingPhotos(prev, cloudProjects);
          saveProjectsToIDB(merged).catch(console.warn);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          } catch (qErr) {
            console.warn('LocalStorage quota warning in sync refresh:', qErr);
          }
          return merged;
        });
      }
    } catch (e) {
      console.warn('Sync refresh error:', e);
    }
  };

  const handleImportProjects = (imported: ShortsProject[]) => {
    setSavedProjects((prev) => {
      const merged = mergeProjectsPreservingPhotos(prev, imported.map((p) => ({ ...p, isSaved: true })));
      saveProjectsToIDB(merged).catch(console.warn);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch (qErr) {
        console.warn('LocalStorage quota warning in import:', qErr);
      }
      imported.forEach((p) => saveProjectToSupabase(p).catch(() => {}));
      return merged;
    });
    setSuccessToast(`🎉 ${imported.length}개 프로젝트가 사진과 함께 보관함에 연동되었습니다!`);
    setTimeout(() => setSuccessToast(null), 3500);
  };

  // Save project helper (Syncs to IndexedDB, LocalStorage and Cloud Database with photo protection)
  const handleSaveProject = async (project: ShortsProject) => {
    try {
      const nowIso = new Date().toISOString();
      const projectWithTime: ShortsProject = {
        ...project,
        createdAt: project.createdAt || nowIso,
        updatedAt: nowIso,
        isSaved: true,
      };

      const existingIdx = savedProjects.findIndex((p) => p.id === project.id);
      let updated: ShortsProject[];
      if (existingIdx >= 0) {
        updated = [...savedProjects];
        updated[existingIdx] = projectWithTime;
      } else {
        updated = [projectWithTime, ...savedProjects];
      }
      setSavedProjects(updated);

      // 1. Save to IndexedDB (Guarantees zero photo loss, handles large base64 images seamlessly)
      await saveProjectToIDB(projectWithTime).catch(console.warn);
      await saveProjectsToIDB(updated).catch(console.warn);

      // 2. Save to LocalStorage with quota protection
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch (quotaErr) {
        console.warn('LocalStorage quota exceeded, photos safely preserved in IndexedDB:', quotaErr);
      }

      // 3. Asynchronously sync to Cloud Database / Server Store
      const savedToDb = await saveProjectToSupabase(projectWithTime);
      if (savedToDb) {
        setSuccessToast(`☁️ 보관함 및 클라우드에 사진과 함께 안전하게 저장되었습니다!`);
        setTimeout(() => setSuccessToast(null), 3500);
      }
    } catch (e) {
      console.error('Save failed:', e);
    }
  };

  const handleDeleteProject = (id: string) => {
    const updated = savedProjects.filter((p) => p.id !== id);
    setSavedProjects(updated);
    deleteProjectFromIDB(id).catch(console.warn);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {}
    deleteProjectFromSupabase(id).catch(console.warn);
  };

  const handleOpenProject = (project: ShortsProject) => {
    setCurrentProject(project);
    const matchedFig = figures.find((f) => f.name === project.figureName);
    if (matchedFig) {
      setSelectedFigure(matchedFig);
    } else {
      setSelectedFigure({
        id: `fig-${Date.now()}`,
        name: project.figureName,
        title: project.titles[0] || '화제의 인물',
        category: project.category,
        viralityScore: 95,
        timeframe: '24h',
        buzzSummary: project.description,
        controversyOrIssue: '',
        suggestedAngle: '',
        tags: project.hashtags.map((h) => h.replace('#', '')),
      });
    }
    setCurrentTab('studio');
    setStudioStep('editor');
  };

  // Open Video Renderer: Transitions to Step 3 (페이지 넘김)
  const handleOpenVideoRenderer = (project: ShortsProject) => {
    setRenderingProject(project);
    setCurrentProject(project);
    setStudioStep('renderer');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // API Call: Refresh trends with live Google Trends/News RSS + Google Search Gemini
  const handleRefreshTrends = async (timeframe: TimeFilter, category: CategoryType, channel: SourceChannel = 'all') => {
    setIsLoadingTrends(true);
    setErrorMessage(null);
    try {
      const settings = loadSinsooSettings();
      let newFigures: TrendingFigure[] = [];
      let fetchedLive = false;

      if (settings.geminiKey?.trim()) {
        const liveRes = await fetchLiveTrendingFigures({
          timeframe,
          category,
          channel,
          limit: category === 'all' ? 18 : 12,
        });
        newFigures = liveRes.figures;
        fetchedLive = newFigures.length > 0;
      } else {
        const res = await fetch('/api/gemini/trending', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ timeframe, category, channel }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || '트렌드 데이터를 불러오는 중 오류가 발생했습니다.');
        }
        const serverList: TrendingFigure[] = await res.json();
        newFigures = serverList;
        fetchedLive = Array.isArray(serverList) && serverList.some((f) => f.isLive);
      }

      if (Array.isArray(newFigures) && newFigures.length > 0) {
        const formatted = newFigures.map((item, idx) => {
          const dynamicScore = item.viralityScore || Math.min(100, Math.max(91, 100 - idx));
          return {
            ...item,
            id: item.id || `fig-gen-${Date.now()}-${idx}`,
            category: ((category !== 'all' ? category : item.category) as CategoryType) || 'viral',
            timeframe: (item.timeframe as TimeFilter) || timeframe,
            primaryChannel: normalizeChannel(item.primaryChannel),
            viralityScore: dynamicScore,
            isHot: item.isHot ?? (idx < 5),
            isLive: fetchedLive || item.isLive,
            ...(item.isUpcoming || category === 'upcoming' ? { isUpcoming: true } : {}),
            ...(item.scheduledDate ? { scheduledDate: String(item.scheduledDate).trim() } : {}),
          };
        });

        let updatedList: TrendingFigure[] = formatted;
        setFigures((prev) => {
          if (fetchedLive) {
            if (category === 'all' && timeframe === '24h' && channel === 'all') {
              // Replace outdated static figures completely with today's fresh live figures
              updatedList = [...formatted].sort((a, b) => b.viralityScore - a.viralityScore);
              return updatedList;
            }
            // Merge with other live figures only (dropping stale static 2024 figures)
            const newNames = new Set(formatted.map((f) => normalizeFigureKey(f.name)));
            const keptLive = (prev || []).filter(
              (p) => p.isLive && !newNames.has(normalizeFigureKey(p.name))
            );
            updatedList = [...formatted, ...keptLive].sort((a, b) => b.viralityScore - a.viralityScore);
            return updatedList;
          }

          const baseFigures = prev && prev.length > 0 ? prev : INITIAL_TRENDING_FIGURES;
          const newNames = new Set(formatted.map((f) => normalizeFigureKey(f.name)));
          const kept = baseFigures.filter((p) => !newNames.has(normalizeFigureKey(p.name)));
          updatedList = [...formatted, ...kept].sort((a, b) => b.viralityScore - a.viralityScore);
          return updatedList;
        });

        setSelectedFigure((prevSel) => {
          if (prevSel && updatedList.some((u) => u.id === prevSel.id)) return prevSel;
          return updatedList[0] || formatted[0];
        });

        if (fetchedLive) {
          const now = new Date();
          const hhmm = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
          setIsLiveTrendsLoaded(true);
          setLastLiveSyncedAt(hhmm);
          try {
            sessionStorage.setItem(
              LIVE_TRENDS_CACHE_KEY,
              JSON.stringify({
                todayKst: getKstTodayKey(),
                savedAt: Date.now(),
                syncedAt: hhmm,
                figures: updatedList,
              })
            );
          } catch {
            // ignore storage quota
          }
        }
      }
    } catch (err: any) {
      console.error('Error refreshing trends:', err);
      throw err;
    } finally {
      setIsLoadingTrends(false);
    }
  };

  // Auto-load live figures on mount and keep fresh when tab regains focus after TTL or KST date change
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const todayKst = getKstTodayKey();
    let hasFreshCache = false;

    try {
      const rawCache = sessionStorage.getItem(LIVE_TRENDS_CACHE_KEY);
      if (rawCache) {
        const cached = JSON.parse(rawCache);
        const isSameDay = cached?.todayKst === todayKst;
        const isFresh = cached?.savedAt && Date.now() - cached.savedAt < LIVE_TRENDS_TTL_MS;
        if (isSameDay && isFresh && Array.isArray(cached.figures) && cached.figures.length > 0) {
          setFigures(cached.figures);
          setSelectedFigure(cached.figures[0]);
          setIsLiveTrendsLoaded(true);
          setLastLiveSyncedAt(cached.syncedAt || null);
          hasFreshCache = true;
        }
      }
    } catch {
      // ignore cache parse errors
    }

    if (!hasFreshCache) {
      handleRefreshTrends('24h', 'all', 'all').catch((e) => {
        console.warn('Auto live trend refresh skipped:', e?.message || e);
      });
    }

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const raw = sessionStorage.getItem(LIVE_TRENDS_CACHE_KEY);
        if (!raw) {
          handleRefreshTrends('24h', 'all', 'all').catch(() => {});
          return;
        }
        const parsed = JSON.parse(raw);
        const expired = !parsed?.savedAt || Date.now() - parsed.savedAt >= LIVE_TRENDS_TTL_MS;
        const dayChanged = parsed?.todayKst !== getKstTodayKey();
        if (expired || dayChanged) {
          handleRefreshTrends('24h', 'all', 'all').catch(() => {});
        }
      } catch {
        // ignore
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // API Call: Analyze Custom Figure (uses live Google Search via browser Gemini key first)
  const handleAnalyzeCustomFigure = async (figureName: string, category: CategoryType) => {
    setErrorMessage(null);
    try {
      const settings = loadSinsooSettings();
      let newFig: TrendingFigure | null = null;

      if (settings.geminiKey?.trim()) {
        newFig = await analyzeLiveFigure({ figureName, category });
      } else {
        const res = await fetch('/api/gemini/analyze-figure', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ figureName, category }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || '인물 분석 실패');
        }
        const data = await res.json();
        newFig = {
          id: `fig-custom-${Date.now()}`,
          name: data.name || figureName,
          title: data.title || `${figureName}의 충격 비하인드`,
          category,
          viralityScore: data.viralityScore || 95,
          timeframe: '24h',
          buzzSummary: data.buzzSummary || '',
          controversyOrIssue: data.controversyOrIssue || '',
          suggestedAngle: data.suggestedAngle || '',
          hookLine: data.hookLine || undefined,
          tags: data.tags || ['쇼츠', '화제의인물'],
          isHot: true,
          isLive: Boolean(data.isLive),
        };
      }

      if (newFig) {
        const cleanNew = normalizeFigureKey(newFig.name);
        setFigures((prev) => [newFig!, ...prev.filter((p) => normalizeFigureKey(p.name) !== cleanNew)]);
        setSelectedFigure(newFig);
      }
    } catch (err: any) {
      console.error('Error analyzing custom figure:', err);
      setErrorMessage(err.message || '인물 분석 중 오류가 발생했습니다.');
      throw err;
    }
  };

  const [refreshCounter, setRefreshCounter] = useState(0);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // API Call: Generate Complete Shorts Package (Supports Formats, Speech Tones, Story Angles and Refresh)
  const handleGenerateScript = async (
    targetPersona: TargetPersona,
    duration: 45 | 60,
    videoTone: VideoMoodTone = 'Cinematic',
    storyAngle: string = 'random',
    customKeyword: string = '',
    scriptFormat: ScriptFormatType = 'overcoming_story',
    speechTone: ScriptSpeechTone = 'friendly_story'
  ) => {
    if (!selectedFigure) return;
    setIsGeneratingScript(true);
    setErrorMessage(null);
    try {
      const nextCount = refreshCounter + 1;
      setRefreshCounter(nextCount);

      let data: any = null;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        controller.abort();
      }, 25000);

      try {
        const res = await fetch('/api/gemini/generate-shorts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            figureName: selectedFigure.name,
            title: selectedFigure.title,
            buzzSummary: selectedFigure.buzzSummary,
            controversyOrIssue: selectedFigure.controversyOrIssue,
            suggestedAngle: selectedFigure.suggestedAngle,
            hookLine: selectedFigure.hookLine,
            targetPersona,
            targetDuration: duration,
            videoTone,
            storyAngle,
            scriptFormat,
            speechTone,
            customKeyword,
            refreshCounter: nextCount,
            pinnedCategory: channelBranding.pinnedCategory,
            channelConcept: channelBranding.channelConcept,
            geminiApiKey: loadSinsooSettings().geminiKey || '',
          }),
        });

        clearTimeout(timeoutId);
        if (res.ok) {
          data = await res.json();
        }
      } catch (fetchErr: any) {
        if (fetchErr.name === 'AbortError') {
          console.warn('API call to /api/gemini/generate-shorts timed out after 25s, using instant high-speed generator.');
        } else {
          console.warn('API call to /api/gemini/generate-shorts failed, using fallback:', fetchErr);
        }
      } finally {
        clearTimeout(timeoutId);
      }

      // If server hit its offline fallback (or timed out/failed) and browser Gemini key exists, call Gemini directly via sinsooApi
      if ((!data || data.isFallback || !data.scenes || data.scenes.length === 0) && getActiveGeminiKey()) {
        try {
          const directResult = await generateShortsScriptDirect({
            figureName: selectedFigure.name,
            title: selectedFigure.title,
            buzzSummary: selectedFigure.buzzSummary,
            controversyOrIssue: selectedFigure.controversyOrIssue,
            suggestedAngle: selectedFigure.suggestedAngle,
            hookLine: selectedFigure.hookLine,
            targetPersona,
            targetDuration: duration,
            videoTone,
            storyAngle,
            scriptFormat,
            speechTone,
            customKeyword,
            refreshCounter: nextCount,
            pinnedCategory: channelBranding.pinnedCategory,
            channelConcept: channelBranding.channelConcept,
          });
          if (directResult && Array.isArray(directResult.scenes) && directResult.scenes.length > 0) {
            data = directResult;
          }
        } catch (directErr) {
          console.warn('Direct browser Gemini script generation failed, keeping best available fallback:', directErr);
        }
      }

      // If API was unavailable or returned empty data, use figure-aware client fallback generator
      let usedSmartFallback = false;
      if (!data || !data.scenes || data.scenes.length === 0) {
        usedSmartFallback = true;
        data = generateClientFallbackScript(
          selectedFigure.name,
          duration,
          nextCount,
          storyAngle,
          targetPersona,
          customKeyword,
          scriptFormat,
          speechTone,
          {
            title: selectedFigure.title,
            buzzSummary: selectedFigure.buzzSummary,
            controversyOrIssue: selectedFigure.controversyOrIssue,
            suggestedAngle: selectedFigure.suggestedAngle,
            hookLine: selectedFigure.hookLine,
          }
        );
      }
      if (usedSmartFallback || data.isFallback) {
        setSuccessToast('⚡ AI 트래픽이 몰려 인물 맞춤 스마트 템플릿으로 즉시 생성했습니다. 언제든 다시 생성하실 수 있습니다.');
        setTimeout(() => setSuccessToast(null), 5000);
      }
      const charCount = (data.fullScript || '').replace(/\s+/g, '').length;
      const estimatedSeconds = Math.round(charCount / 6.5);

      // Prepopulate default motion effects and image URLs from selectedFigure if present
      const rawScenes = data.scenes || [];
      const motions: ('zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'pan_down')[] = [
        'zoom_in', 'pan_left', 'zoom_out', 'pan_right', 'pan_down'
      ];
      const scenesWithDefaults = rawScenes.map((s: any, i: number) => ({
        ...s,
        motionEffect: s.motionEffect || motions[i % motions.length],
        uploadedImageUrl: s.uploadedImageUrl || (i === 0 && selectedFigure.imageUrl ? selectedFigure.imageUrl : getSceneFallbackImage(selectedFigure.name, selectedFigure.category, i)),
      }));

      const newProject: ShortsProject = {
        id: `proj-${Date.now()}`,
        figureName: selectedFigure.name,
        category: selectedFigure.category,
        targetPersona,
        targetDuration: duration,
        videoTone,
        scriptFormat,
        speechTone,
        safetyCheck: data.safetyCheck,
        hooks: data.hooks || [],
        selectedHookIndex: 0,
        titles: data.titles || [],
        hashtags: data.hashtags || ['#shorts', `#${selectedFigure.name}`],
        description: data.description || '',
        pinnedComment: data.pinnedComment || '',
        fullScript: data.fullScript || '',
        scenes: scenesWithDefaults,
        copyrightDefenseNote: data.copyrightDefenseNote || '2차 저작물성 입증 완료',
        charCount,
        estimatedSeconds,
        createdAt: new Date().toISOString(),
        isSaved: false,
        selectedVoiceId: resolveVoiceOption(currentProject?.selectedVoiceId || loadSinsooSettings().voice).id,
        voiceSpeedMultiplier: currentProject?.voiceSpeedMultiplier || 1.1,
        ttsModel: currentProject?.ttsModel || loadSinsooSettings().ttsModel,
        ttsStyle: currentProject?.ttsStyle || loadSinsooSettings().ttsStyle,
        photoAspectRatio: currentProject?.photoAspectRatio || '1:1',
        backdropStyle: currentProject?.backdropStyle || 'blur',
      };

      setCurrentProject(newProject);
      setRenderingProject(newProject);

      // Auto-save newly generated Untold Shorts project to Supabase Cloud & LocalStorage
      handleSaveProject(newProject);

      const formatLabel =
        scriptFormat === 'overcoming_story' ? '역경극복·감동미담형' :
        scriptFormat === 'humble_twist' ? '소박한 반전매력형' :
        scriptFormat === 'life_timeline' ? '인생변천사형' :
        '기업인+스포츠/비즈니스형';

      setSuccessToast(`✨ [${formatLabel}] 맞춤 쇼츠 대본 생성이 완료되었습니다!`);
      setTimeout(() => setSuccessToast(null), 3500);
    } catch (err: any) {
      console.error('Error generating script:', err);
      setErrorMessage(err.message || '쇼츠 대본 생성에 실패했습니다.');
    } finally {
      setIsGeneratingScript(false);
    }
  };

  // Apply real YouTube View-to-Subscriber breakout metrics onto figures
  const handleApplyYoutubeBreakouts = (metricsById: Map<string, YoutubeBreakoutMetric>) => {
    setFigures((prev) =>
      prev.map((fig) => {
        const m = metricsById.get(fig.id);
        if (!m) return fig;
        return {
          ...fig,
          youtubeBreakout: m,
          channelMetrics: {
            ...(fig.channelMetrics || {}),
            youtubeViews: `유튜브 최고 ${formatKoreanViewCount(m.maxViews)}뷰 (구독자 ${m.bestSubRatio}배)`,
          },
        };
      })
    );
  };

  // Global Reset to Home View (Step 1 Trending Radar)
  const handleResetToHome = () => {
    setCurrentTab('studio');
    setStudioStep('trends');
    setIsVideoRendererOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#37352F] flex flex-col font-sans selection:bg-[#EAE9E5] selection:text-[#37352F] w-full max-w-full overflow-x-hidden">
      {/* Global Header with Notion Light Theme */}
      <Header
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        savedCount={savedProjects.length}
        onResetToHome={handleResetToHome}
        onOpenManual={() => setIsManualOpen(true)}
        onOpenSponsorKit={() => setIsSponsorKitOpen(true)}
        onOpenNewsletter={() => setIsNewsletterOpen(true)}
        onOpenMediaCollector={() => {
          setMediaCollectorQuery(selectedFigure?.name || '');
          setIsMediaCollectorOpen(true);
        }}
      />

      {/* Error notification banner */}
      {errorMessage && (
        <div
          role="alert"
          className="bg-rose-50 border-b border-rose-200 text-rose-800 px-4 py-2.5 text-xs flex items-center justify-between"
        >
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center space-x-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-semibold truncate">{errorMessage}</span>
            </div>
            <button
              type="button"
              aria-label="오류 알림 닫기"
              onClick={() => setErrorMessage(null)}
              className="text-rose-500 hover:text-rose-800 p-1 rounded-md cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Success / Refresh notification banner */}
      {successToast && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#23272A] text-white px-4 py-2.5 text-xs font-medium border-b border-[#111213]"
        >
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center space-x-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-[#A5B4FC] shrink-0" />
              <span className="truncate">{successToast}</span>
            </div>
            <button
              type="button"
              aria-label="알림 닫기"
              onClick={() => setSuccessToast(null)}
              className="text-neutral-400 hover:text-white p-1 rounded-md cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main View Area (Mobile-First Safe Area & Spacing to Prevent Any Clipping) */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] sm:pb-[calc(7rem+env(safe-area-inset-bottom,0px))] md:pb-12 flex flex-col min-w-0 max-w-full">
        {currentTab === 'studio' && (
          <div className="flex-1 flex flex-col min-h-0 w-full">
            {studioStep === 'trends' && (
              <div className="mb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <h1 className="text-lg sm:text-[22px] font-bold text-[#191919] tracking-[-0.02em] leading-snug">
                    {studioMode === 'repurpose'
                      ? '기존 영상 AI 재가공'
                      : '오늘 바로 제작할 화제 인물'}
                  </h1>
                  <p className="text-xs text-[#787774]">
                    {studioMode === 'repurpose'
                      ? '업로드한 원본 클립에서 3초 훅과 9:16 쇼츠 대본을 재구성합니다.'
                      : '인물을 선택하면 3초 훅 대본과 9:16 쇼츠·캐러셀 작업 화면으로 바로 이동합니다.'}
                  </p>
                </div>

                <div className="inline-flex items-center bg-[#F1F1EF] p-1 rounded-xl border border-[#E3E2DE] text-xs gap-0.5 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setStudioMode('trends_new')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      studioMode === 'trends_new'
                        ? 'bg-white text-[#191919] shadow-2xs font-semibold'
                        : 'text-[#5C5A54] hover:text-[#191919] font-medium'
                    }`}
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${studioMode === 'trends_new' ? 'text-[#4338CA]' : 'text-[#787774]'}`} />
                    <span>트렌드 신규 제작</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioMode('repurpose')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      studioMode === 'repurpose'
                        ? 'bg-white text-[#191919] shadow-2xs font-semibold'
                        : 'text-[#5C5A54] hover:text-[#191919] font-medium'
                    }`}
                  >
                    <Flame className={`w-3.5 h-3.5 ${studioMode === 'repurpose' ? 'text-[#4338CA]' : 'text-[#787774]'}`} />
                    <span>기존 영상 재가공</span>
                  </button>
                </div>
              </div>
            )}

            {studioStep === 'trends' && studioMode === 'repurpose' ? (
              <Suspense fallback={<StudioLoadingFallback label="기존 영상 재가공 스튜디오 로딩 중..." />}>
                <VideoRepurposeStudio
                  incomingFile={incomingRepurposeFile}
                  onConsumeIncomingFile={() => setIncomingRepurposeFile(null)}
                  onOpenSettings={() => setIsApiSettingsOpen(true)}
                  onOpenCollector={(q) => {
                    setMediaCollectorQuery(q || '');
                    setIsMediaCollectorOpen(true);
                  }}
                  onSendToRenderer={(repurposedProject) => {
                    setCurrentProject(repurposedProject);
                    setRenderingProject(repurposedProject);
                    setStudioStep('renderer');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              </Suspense>
            ) : studioStep === 'trends' ? (
              <div className="flex-1 flex flex-col min-h-0 space-y-3 w-full">
                {/* Compact Dismissible 3-Step Quickstart Strip */}
                {showQuickstartBanner && (
                  <div className="bg-white rounded-xl px-3.5 py-2.5 border border-[#E9E9E7] flex items-start sm:items-center justify-between gap-2 w-full text-xs text-[#37352F]">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-[#EEF2FF] text-[#3730A3] font-semibold text-[11px]">
                        빠른 시작
                      </span>
                      <span className="font-medium">1. 인물 선택</span>
                      <span className="text-[#C4C2BC]" aria-hidden="true">/</span>
                      <span className="font-medium">2. 대본 생성</span>
                      <span className="text-[#C4C2BC]" aria-hidden="true">/</span>
                      <span className="font-medium">3. 사진 추가 후 9:16 렌더링</span>
                      <span className="text-[11px] text-[#787774]">(API 키 없이 바로 시작 가능)</span>
                    </div>
                    <button
                      type="button"
                      aria-label="빠른 시작 가이드 닫기"
                      onClick={() => {
                        setShowQuickstartBanner(false);
                        try { localStorage.setItem('untold_quickstart_dismissed_v1', '1'); } catch {}
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#787774] hover:text-[#191919] p-1 sm:px-2 sm:py-0.5 rounded-md hover:bg-[#F1F1EF] shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5 sm:hidden" />
                      <span className="hidden sm:inline">닫기</span>
                    </button>
                  </div>
                )}

                {/* Full-width Trend Radar */}
                <div className="flex-1 min-h-[600px] flex flex-col w-full">
                  <TrendRadar
                    figures={figures}
                    selectedFigure={selectedFigure}
                    onSelectFigure={(fig) => {
                      setSelectedFigure(fig);
                      if (!currentProject || currentProject.figureName !== fig.name) {
                        const draftProj: ShortsProject = {
                          id: `proj-${Date.now()}`,
                          figureName: fig.name,
                          category: fig.category,
                          targetPersona: '4060_emotional',
                          targetDuration: 60,
                          videoTone: 'Cinematic',
                          hooks: [
                            {
                              type: 'question',
                              label: fig.hookLine ? '첫 3초 훅 추천' : '질문형 후킹',
                              text: fig.hookLine || `여러분은 ${fig.name} 님이 가장 절망적이었던 순간을 어떻게 이겨냈는지 아십니까?`
                            },
                            {
                              type: 'provocative',
                              label: '도발/논란형 후킹',
                              text: `모두가 불가능하다고 손가락질했지만, ${fig.name} 님은 단 한마디 말도 없이 증명해냈습니다.`
                            },
                            {
                              type: 'emotional',
                              label: '감성/공감형 후킹',
                              text: `가장 밑바닥에 떨어졌던 그날 밤, ${fig.name} 님이 홀로 삼켰던 눈물의 의미.`
                            }
                          ],
                          selectedHookIndex: 0,
                          titles: [
                            `${fig.name}의 아무도 몰랐던 충격적인 인생 역전 실화 #shorts`,
                            `단 1분 만에 보는 ${fig.name}의 숨겨진 비하인드 스토리 #감동실화`,
                            `모두가 포기하라 했을 때 ${fig.name}이 보여준 기적 같은 반전 #동기부여`
                          ],
                          hashtags: ['#shorts', `#${fig.name}`, '#인생역전', '#비하인드'],
                          description: `${fig.name}의 비하인드 스토리와 역경 극복 드라마를 2차 창작으로 조명한 감동 숏폼입니다.`,
                          pinnedComment: `여러분도 포기하고 싶은 순간이 있으셨나요? ${fig.name} 님의 이야기를 보고 느낀 점을 댓글로 나눠주세요!`,
                          fullScript: `[📖 대본 생성 가이드 — 아직 '${fig.name}' AI 대본이 생성되지 않았습니다]\n\n1단계: 위에서 [기획 포맷]과 [대본 말투](친근한 썰풀이 / 직설·다큐체 / 뉴스 브리핑체)를 선택해 주세요.\n\n2단계: (선택) 꼭 넣고 싶은 사건·숫자가 있다면 [강조 키워드]에 입력하거나, [🎭 1인 3각도 연작]에서 원하는 각도를 선택하세요.\n\n3단계: 상단 검은색 [✨ 대본 생성] 버튼을 누르면 '${fig.name}'의 실제 이력과 팩트가 담긴 5단계 쇼츠 대본이 즉시 생성됩니다!`,
                          scenes: [
                            {
                              sceneNumber: 1,
                              timeRange: '00:00 - 00:05',
                              narration: `[가이드 · 1단계 0~3초 후킹] '${fig.name}'의 충격적 숫자나 반전 질문으로 시선을 사로잡는 도입부가 생성됩니다. 상단 [✨ 대본 생성] 버튼을 눌러주세요!`,
                              visualGuide: `${fig.name}의 대표 사진 클로즈업과 강렬한 첫 3초 훅 자막`,
                              imageSearchKeyword: `${fig.name} 고화질`,
                              visualEffect: '슬로우 줌인',
                              uploadedImageUrl: fig.imageUrl,
                              motionEffect: 'zoom_in'
                            },
                            {
                              sceneNumber: 2,
                              timeRange: '00:05 - 00:15',
                              narration: `[가이드 · 2단계 의외의 배경] 지루한 출생연도 나열 대신 '${fig.name}'의 의외의 출발점과 인간적인 배경이 채워집니다.`,
                              visualGuide: `${fig.name}의 초창기 또는 무명 시절 아카이브 사진`,
                              imageSearchKeyword: `${fig.name} 과거 초기 모습`,
                              visualEffect: '좌측 패닝',
                              motionEffect: 'pan_left'
                            },
                            {
                              sceneNumber: 3,
                              timeRange: '00:15 - 00:40',
                              narration: `[가이드 · 3단계 위기/반전 디테일] '${fig.name}'만의 실제 사건·구체적 숫자·현장 디테일이 담긴 핵심 서사가 생성됩니다.`,
                              visualGuide: `${fig.name} 관련 핵심 기사·현장 사진`,
                              imageSearchKeyword: `${fig.name} 화제 기사 사진`,
                              visualEffect: '천천히 줌인',
                              motionEffect: 'zoom_in'
                            },
                            {
                              sceneNumber: 4,
                              timeRange: '00:40 - 00:55',
                              narration: `[가이드 · 4단계 통 큰 결단과 성취] 홍보팀 기준 100% 안전한 미담·성취·인간미 포인트가 정리됩니다.`,
                              visualGuide: `${fig.name}의 대표 성과 또는 미소 짓는 장면`,
                              imageSearchKeyword: `${fig.name} 인터뷰 최근`,
                              visualEffect: '우측 패닝',
                              motionEffect: 'pan_right'
                            },
                            {
                              sceneNumber: 5,
                              timeRange: '00:55 - 01:00',
                              narration: `[가이드 · 5단계 여운 엔딩] 시청자의 칭찬 댓글과 공유를 자연스럽게 유도하는 여운 엔딩이 완성됩니다.`,
                              visualGuide: `${fig.name} 엔딩 프로필 & 댓글 유도 카드`,
                              imageSearchKeyword: `${fig.name} 프로필 고화질`,
                              visualEffect: '엔딩 페이드 아웃',
                              motionEffect: 'zoom_out'
                            }
                          ],
                          copyrightDefenseNote: '[가이드] 상단 [✨ 대본 생성] 버튼을 누르면 실제 AI 맞춤 대본으로 교체됩니다.',
                          charCount: 430,
                          estimatedSeconds: 60,
                          createdAt: new Date().toISOString(),
                          isSaved: false,
                          selectedVoiceId: resolveVoiceOption(loadSinsooSettings().voice).id,
                          voiceSpeedMultiplier: 1.1,
                          ttsModel: loadSinsooSettings().ttsModel,
                          ttsStyle: loadSinsooSettings().ttsStyle,
                          photoAspectRatio: '1:1',
                          backdropStyle: 'blur'
                        };
                        setCurrentProject(draftProj);
                        setRenderingProject(draftProj);
                      }
                      setStudioStep('editor');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onSelectFigureForCarousel={(fig) => {
                      setSelectedFigure(fig);
                      setViralTopic(fig.name);
                      setCurrentTab('carousel');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onRefreshTrends={handleRefreshTrends}
                    onAnalyzeCustomFigure={handleAnalyzeCustomFigure}
                    onApplyYoutubeBreakouts={handleApplyYoutubeBreakouts}
                    onOpenApiSettings={() => setIsApiSettingsOpen(true)}
                    channelBranding={channelBranding}
                    onUpdateChannelBranding={handleUpdateChannelBranding}
                    isLoading={isLoadingTrends}
                    isLiveData={isLiveTrendsLoaded}
                    lastLiveSyncedAt={lastLiveSyncedAt}
                  />
                </div>
              </div>
            ) : studioStep === 'editor' ? (
              <div className="flex-1 flex flex-col min-h-0 space-y-3 sm:space-y-4 w-full max-w-full min-w-0 overflow-hidden">
                {/* Step 2 Header Navigation Bar (Notion Style) */}
                <div className="bg-white rounded-2xl border border-[#E9E9E7] p-2.5 sm:p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 w-full max-w-full min-w-0 overflow-hidden">
                  <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setStudioStep('trends');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="flex items-center space-x-1 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl bg-[#F1F1EF] hover:bg-white text-[#37352F] font-medium text-xs transition border border-[#E3E2DE] cursor-pointer shadow-2xs shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 text-[#787774] shrink-0" />
                      <span className="hidden xs:inline">인물 재선택</span>
                      <span className="xs:hidden">인물 변경</span>
                    </button>

                    <div className="flex items-center space-x-1.5 min-w-0 overflow-hidden">
                      <span className="text-[11px] sm:text-xs font-semibold text-[#191919] bg-[#F1F1EF] px-2 py-1 rounded-xl border border-[#E3E2DE] truncate">
                        {selectedFigure ? selectedFigure.name : '인물 미선택'}
                      </span>
                      {selectedFigure && (
                        <span className="text-[10px] sm:text-[11px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded-full border border-rose-200/60 flex items-center gap-0.5 shrink-0">
                          <Flame className="w-3 h-3 fill-rose-500 text-rose-500 shrink-0" />
                          <span>{selectedFigure.viralityScore}점</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Step Progress Indicators */}
                  <div className="flex items-center justify-between sm:justify-end space-x-1.5 sm:space-x-2 text-[11px] sm:text-xs font-medium text-[#787774] bg-[#F1F1EF] sm:bg-transparent p-1 sm:p-0 rounded-xl sm:rounded-none border border-[#E3E2DE] sm:border-0 w-full sm:w-auto overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setStudioStep('trends');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-[#787774] hover:text-[#191919] transition cursor-pointer shrink-0"
                    >
                      <span className="sm:hidden">1. 인물</span>
                      <span className="hidden sm:inline">1단계: 인물 선택</span>
                    </button>
                    <span className="text-[#D3D1CB] shrink-0">➔</span>
                    <span className="text-[#191919] font-bold bg-white sm:bg-[#F1F1EF] px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg border border-[#E3E2DE] shadow-2xs shrink-0">
                      <span className="sm:hidden">2. 대본</span>
                      <span className="hidden sm:inline">2단계: 대본 스튜디오</span>
                    </span>
                    <span className="text-[#D3D1CB] shrink-0">➔</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (currentProject) {
                          setRenderingProject(currentProject);
                          setStudioStep('renderer');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-[#23272A] hover:bg-[#111213] text-white font-semibold transition cursor-pointer shrink-0 shadow-xs flex items-center gap-1 active:scale-95"
                    >
                      <span>3. 영상 제작</span>
                      <span>➔</span>
                    </button>
                  </div>
                </div>

                {/* Full-width ScriptStudio */}
                <div className="flex-1 min-h-[720px] flex flex-col w-full max-w-full min-w-0">
                  <ScriptStudio
                    selectedFigure={selectedFigure}
                    currentProject={currentProject}
                    onGenerateScript={handleGenerateScript}
                    onSaveProject={handleSaveProject}
                    onUpdateProject={(updated) => {
                      setCurrentProject(updated);
                      setDraftProject(updated);
                    }}
                    onOpenVideoRenderer={handleOpenVideoRenderer}
                    onOpenViralStudio={(topic) => {
                      setViralTopic(topic);
                      setCurrentTab('viral');
                    }}
                    onBackToTrends={() => setStudioStep('trends')}
                    isGenerating={isGeneratingScript}
                  />
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0 space-y-4">
                {/* Step 3: 쇼츠 영상 렌더링 & 변환 풀 페이지 */}
                <Suspense fallback={<StudioLoadingFallback label="쇼츠 영상 렌더러 로딩 중..." />}>
                  <VideoRendererModal
                    isOpen={true}
                    isPageMode={true}
                    onClose={() => {
                      setStudioStep('editor');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onBackToEditor={() => {
                      setStudioStep('editor');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onBackToTrends={() => {
                      setStudioStep('trends');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    project={renderingProject || currentProject || SAMPLE_PROJECT}
                    onUpdateProject={(updated) => {
                      setCurrentProject(updated);
                      setRenderingProject(updated);
                    }}
                    onSaveProject={handleSaveProject}
                  />
                </Suspense>
              </div>
            )}
          </div>
        )}

        {currentTab === 'carousel' && (
          <Suspense fallback={<StudioLoadingFallback label="캐러셀 스튜디오 로딩 중..." />}>
            <CarouselStudio
              initialTopic={selectedFigure?.name || currentProject?.figureName || viralTopic}
              initialCategory={selectedFigure?.category || 'entertainment'}
              initialScript={currentProject?.fullScript || (currentProject?.scenes ? currentProject.scenes.map(s => s.narration).join('\n') : '')}
              currentProject={currentProject}
              onBackToStudio={() => {
                setCurrentTab('studio');
                setStudioStep('trends');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </Suspense>
        )}

        {currentTab === 'viral' && (
          <Suspense fallback={<StudioLoadingFallback label="썸네일 스튜디오 로딩 중..." />}>
            <ViralStudio
              initialTopic={selectedFigure?.name || currentProject?.figureName || viralTopic}
              initialCategory={selectedFigure?.category || 'entertainment'}
              initialScript={currentProject?.fullScript || (currentProject?.scenes ? currentProject.scenes.map(s => s.narration).join('\n') : '')}
              currentProject={currentProject}
              onBackToStudio={() => setCurrentTab('studio')}
            />
          </Suspense>
        )}

        {currentTab === 'saved' && (
          <Suspense fallback={<StudioLoadingFallback label="보관함 불러오는 중..." />}>
            <SavedProjectsView
              projects={savedProjects}
              draftProject={draftProject}
              onOpenProject={handleOpenProject}
              onDeleteProject={handleDeleteProject}
              onSyncRefresh={handleSyncRefresh}
              onImportProjects={handleImportProjects}
            />
          </Suspense>
        )}

        {currentTab === 'about' && (
          <Suspense fallback={<StudioLoadingFallback label="프로그램 소개 불러오는 중..." />}>
            <AboutProgramView
              onStartStudio={() => {
                setCurrentTab('studio');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenManual={() => setIsManualOpen(true)}
              onOpenSponsorKit={() => setIsSponsorKitOpen(true)}
            />
          </Suspense>
        )}
      </main>

      {/* Creator-Centric Footer (Warm Notion Surface) */}
      <footer className="hidden md:block border-t border-[#EDEDEB] bg-[#FBFBFA] py-4 px-4 sm:px-6 lg:px-8 text-xs text-[#787774] mt-auto shrink-0 w-full z-20">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[#5C5A54]">
            <span className="font-bold text-[#191919] tracking-tight">Untold AutoShorts</span>
            <span aria-hidden="true">·</span>
            <span>화제의 인물 쇼츠 스튜디오</span>
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-200/80">
              2차 저작물 가이드 준수
            </span>
          </div>

          <div className="flex items-center gap-3 text-[#787774] text-[11px]">
            <span>브라우저 1080p 실시간 렌더링</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setIsNewsletterOpen(true)}
              className="text-[#4338CA] hover:underline font-medium cursor-pointer"
            >
              매일 07:00 모닝 브리핑 구독
            </button>
          </div>
        </div>
      </footer>

      {/* In-Browser Video Renderer Modal (1080p / 720p Shorts Generator) */}
      {isVideoRendererOpen && renderingProject && (
        <ErrorBoundary fallbackTitle="비디오 렌더러 복구" onReset={() => setIsVideoRendererOpen(false)}>
          <Suspense fallback={<StudioLoadingFallback label="비디오 렌더러 모달 로딩 중..." />}>
            <VideoRendererModal
              isOpen={isVideoRendererOpen}
              onClose={() => setIsVideoRendererOpen(false)}
              project={renderingProject}
              onUpdateProject={(updated) => {
                setCurrentProject(updated);
                setRenderingProject(updated);
              }}
              onSaveProject={handleSaveProject}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      {/* Api Settings & Media Collector Modals (Lazy loaded) */}
      {isApiSettingsOpen && (
        <Suspense fallback={null}>
          <ApiSettingsModal
            isOpen={isApiSettingsOpen}
            onClose={() => {
              setIsApiSettingsOpen(false);
              if (!isLiveTrendsLoaded && loadSinsooSettings().geminiKey?.trim()) {
                handleRefreshTrends('24h', 'all', 'all').catch(() => {});
              }
            }}
          />
        </Suspense>
      )}
      {isNewsletterOpen && (
        <Suspense fallback={null}>
          <NewsletterModal
            isOpen={isNewsletterOpen}
            onClose={() => setIsNewsletterOpen(false)}
            onSelectForShorts={(fig) => {
              setFigures((prev) => [fig, ...prev.filter((p) => normalizeFigureKey(p.name) !== normalizeFigureKey(fig.name))]);
              setSelectedFigure(fig);
              const draftProj: ShortsProject = {
                id: `proj-${Date.now()}`,
                figureName: fig.name,
                category: fig.category,
                targetPersona: '4060_emotional',
                targetDuration: 60,
                videoTone: 'Cinematic',
                hooks: [
                  {
                    type: 'question',
                    label: fig.hookLine ? '첫 3초 훅 추천' : '질문형 후킹',
                    text: fig.hookLine || `여러분은 ${fig.name} 님이 지금 왜 주목받는지 아십니까?`,
                  },
                ],
                selectedHookIndex: 0,
                titles: [`${fig.name} 오늘 화제 핵심 정리 #shorts`],
                hashtags: fig.tags.map((t) => `#${t}`),
                description: fig.buzzSummary,
                pinnedComment: `${fig.name} 소식에 대해 어떻게 생각하시나요?`,
                fullScript: `${fig.hookLine || fig.title}\n\n${fig.buzzSummary}\n\n${fig.controversyOrIssue}`,
                scenes: [
                  {
                    sceneNumber: 1,
                    timeRange: '00:00 - 00:05',
                    narration: fig.hookLine || fig.title,
                    visualGuide: `${fig.name} 클로즈업`,
                    imageSearchKeyword: `${fig.name} 고화질`,
                    visualEffect: '슬로우 줌인',
                    uploadedImageUrl: getSceneFallbackImage(fig.name, fig.category, 0),
                    motionEffect: 'zoom_in',
                  },
                ],
                copyrightDefenseNote: '2차 저작물 공정 이용 가이드 준수',
                charCount: 300,
                estimatedSeconds: 45,
                createdAt: new Date().toISOString(),
                isSaved: false,
                selectedVoiceId: resolveVoiceOption(currentProject?.selectedVoiceId || loadSinsooSettings().voice).id,
                voiceSpeedMultiplier: currentProject?.voiceSpeedMultiplier || 1.1,
                ttsModel: currentProject?.ttsModel || loadSinsooSettings().ttsModel,
                ttsStyle: currentProject?.ttsStyle || loadSinsooSettings().ttsStyle,
                photoAspectRatio: currentProject?.photoAspectRatio || '1:1',
                backdropStyle: currentProject?.backdropStyle || 'blur',
              };
              setCurrentProject(draftProj);
              setRenderingProject(draftProj);
              setCurrentTab('studio');
              setStudioStep('editor');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSelectForCarousel={(fig) => {
              setFigures((prev) => [fig, ...prev.filter((p) => normalizeFigureKey(p.name) !== normalizeFigureKey(fig.name))]);
              setSelectedFigure(fig);
              setViralTopic(fig.name);
              setCurrentTab('carousel');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </Suspense>
      )}
      {isMediaCollectorOpen && (
        <Suspense fallback={null}>
          <MediaCollectorModal
            isOpen={isMediaCollectorOpen}
            onClose={() => setIsMediaCollectorOpen(false)}
            defaultQuery={mediaCollectorQuery}
            onOpenSettings={() => setIsApiSettingsOpen(true)}
            onSendFileToRepurpose={(file) => {
              setIncomingRepurposeFile(file);
              setCurrentTab('studio');
              setStudioStep('trends');
              setStudioMode('repurpose');
            }}
          />
        </Suspense>
      )}

      {isSponsorKitOpen && (
        <Suspense fallback={null}>
          <SponsorKitModal
            isOpen={isSponsorKitOpen}
            onClose={() => setIsSponsorKitOpen(false)}
            channelBranding={channelBranding}
          />
        </Suspense>
      )}

      {isManualOpen && (
        <Suspense fallback={null}>
          <ManualModal
            isOpen={isManualOpen}
            onClose={() => setIsManualOpen(false)}
          />
        </Suspense>
      )}

      {isPricingOpen && (
        <Suspense fallback={null}>
          <PricingModal
            isOpen={isPricingOpen}
            onClose={() => setIsPricingOpen(false)}
            account={account}
            onAccountChange={setAccount}
            onOpenApiSettings={() => setIsApiSettingsOpen(true)}
          />
        </Suspense>
      )}

      {/* Mobile Double-back Exit Toast */}
      {exitToastMessage && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[999] px-4 py-2.5 bg-slate-900/95 text-white text-xs font-bold rounded-2xl shadow-2xl backdrop-blur-md border border-slate-700 animate-fade-in flex items-center gap-2 pointer-events-none">
          <span>{exitToastMessage}</span>
        </div>
      )}

      {/* Mobile First Native Bottom Navigation Bar (Thumb-friendly) */}
      {!isVideoRendererOpen && (
        <MobileBottomNav
          currentTab={currentTab}
          setCurrentTab={(tab) => {
            setCurrentTab(tab);
            if (tab === 'studio' && studioStep === 'renderer') {
              setStudioStep('editor');
            }
          }}
          savedCount={savedProjects.length}
        />
      )}
    </div>
  );
}
