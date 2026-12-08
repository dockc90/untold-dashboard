import React, { useEffect, useState } from 'react';
import {
  Mail,
  X,
  Clock,
  Check,
  Copy,
  Send,
  RotateCw,
  Film,
  Layers,
  AlertCircle,
  CheckCircle2,
  Monitor,
  Smartphone,
  LayoutGrid,
  Eye,
  Flame,
  CalendarClock,
} from 'lucide-react';
import type { CategoryType, TrendingFigure } from '../types';
import { getActiveGeminiKey } from '../services/sinsooApi';

interface NewsletterBriefItem {
  rank: number;
  name: string;
  category: string;
  title: string;
  whyNow: string;
  facts: string[];
  hookLine: string;
  shortsIdea: string;
  tags: string[];
  viralityScore: number;
  scheduledDate?: string;
}

interface NewsletterIssue {
  dateKst: string;
  tomorrowKst: string;
  subject: string;
  previewText?: string;
  intro: string;
  revisitNote?: string;
  generatedAt: string;
  usedAi: boolean;
  items: NewsletterBriefItem[];
  upcoming: NewsletterBriefItem[];
}

interface NewsletterStatus {
  emailConfigured: boolean;
  emailProvider: 'resend' | 'brevo' | 'smtp' | 'none';
  supabaseConfigured: boolean;
  cronUtc: string;
  cronKst: string;
  subscriberCount: number;
}

interface NewsletterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectForShorts: (figure: TrendingFigure) => void;
  onSelectForCarousel?: (figure: TrendingFigure) => void;
}

const VALID_CATEGORIES = new Set<CategoryType>([
  'upcoming',
  'viral',
  'entertainment',
  'actor',
  'sports',
  'economy',
  'social',
  'global',
]);

const CATEGORY_LABELS_KO: Record<string, string> = {
  viral: '바이럴',
  entertainment: '연예·가수',
  actor: '배우·드라마',
  sports: '스포츠',
  economy: '경제·기업',
  social: '사회·이슈',
  global: '글로벌',
  upcoming: '내일 선점',
};

const PROVIDER_LABELS: Record<NewsletterStatus['emailProvider'], string> = {
  resend: 'Resend 자동 발송 활성',
  brevo: 'Brevo 자동 발송 활성',
  smtp: 'SMTP 자동 발송 활성',
  none: '구독 접수 활성 · 발신 키 대기',
};

function toTrendingFigure(item: NewsletterBriefItem, isUpcoming = false): TrendingFigure {
  const cat: CategoryType = isUpcoming
    ? 'upcoming'
    : VALID_CATEGORIES.has(item.category as CategoryType)
    ? (item.category as CategoryType)
    : 'viral';
  return {
    id: `fig-nl-${Date.now()}-${item.rank}-${isUpcoming ? 'up' : 'now'}`,
    name: item.name,
    title: item.title,
    category: cat,
    viralityScore: item.viralityScore || 95,
    timeframe: '24h',
    buzzSummary: item.whyNow,
    controversyOrIssue: (item.facts || []).join(' · ') || item.whyNow,
    suggestedAngle: item.shortsIdea || item.hookLine,
    hookLine: item.hookLine,
    tags: Array.isArray(item.tags) ? item.tags : [item.name, '오전7시브리핑'],
    primaryChannel: 'multi',
    isHot: item.rank <= 3,
    isLive: true,
    ...(isUpcoming ? { isUpcoming: true, scheduledDate: item.scheduledDate || '내일·예정' } : {}),
  };
}

export const NewsletterModal: React.FC<NewsletterModalProps> = ({
  isOpen,
  onClose,
  onSelectForShorts,
  onSelectForCarousel,
}) => {
  const [status, setStatus] = useState<NewsletterStatus | null>(null);
  const [issue, setIssue] = useState<NewsletterIssue | null>(null);
  const [htmlPreview, setHtmlPreview] = useState('');
  const [textBrief, setTextBrief] = useState('');
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'cards' | 'email'>('cards');
  const [emailViewport, setEmailViewport] = useState<'desktop' | 'mobile'>('desktop');

  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem('autoshorts.newsletter.email') || '';
    } catch {
      return '';
    }
  });
  const [name, setName] = useState('');
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadPreview = async (force = false) => {
    setIsLoadingPreview(true);
    setPreviewError(null);
    try {
      const res = await fetch(`/api/newsletter/preview${force ? '?force=1' : ''}`, { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && json?.issue) {
        setStatus(json.status || null);
        setIssue(json.issue);
        setHtmlPreview(json.htmlPreview || '');
        setTextBrief(json.textBrief || '');
      } else {
        setPreviewError(json?.error || '브리핑 미리보기를 불러오지 못했습니다.');
      }
    } catch {
      setPreviewError('서버와 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setIsLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    loadPreview(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setIsSubscribing(true);
    setNotice(null);
    try {
      localStorage.setItem('autoshorts.newsletter.email', email.trim());
    } catch {
      // ignore
    }
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), name: name.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || '구독 신청에 실패했습니다.');
      }
      if (json.status) setStatus(json.status);
      const deliveryHint = json.status?.emailConfigured
        ? '매일 오전 7시(KST) 이메일로 자동 발송됩니다.'
        : '구독 목록에 등록되었습니다. 서버에 RESEND_API_KEY 또는 SMTP 환경변수를 설정하면 매일 오전 7시에 발송됩니다.';
      setNotice({
        ok: true,
        text: `${json.subscriber.email} 등록 완료. ${deliveryHint}`,
      });
    } catch (err: any) {
      setNotice({ ok: false, text: err?.message || '구독 등록 중 오류가 발생했습니다.' });
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleSendTest = async () => {
    const targetEmail = email.trim();
    if (!targetEmail) {
      setNotice({ ok: false, text: '먼저 받아볼 이메일 주소를 입력해 주세요.' });
      return;
    }
    setIsSendingTest(true);
    setNotice(null);
    try {
      localStorage.setItem('autoshorts.newsletter.email', targetEmail);
    } catch {
      // ignore
    }
    try {
      const geminiKey = getActiveGeminiKey();
      const res = await fetch('/api/newsletter/send-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetEmail,
          name: name.trim() || undefined,
          geminiKey,
        }),
      });
      const json = await res.json();
      if (json?.status) setStatus(json.status);
      if (json?.issue) setIssue(json.issue);
      if (json?.htmlPreview) setHtmlPreview(json.htmlPreview);
      if (json?.textBrief) setTextBrief(json.textBrief);

      if (json?.ok) {
        setNotice({ ok: true, text: json.message || '테스트 메일을 발송했습니다.' });
      } else {
        setNotice({
          ok: false,
          text:
            json?.message ||
            '구독 이메일은 등록되었습니다. 실제 발송은 서버 환경변수(RESEND_API_KEY 또는 SMTP_USER · SMTP_PASS) 설정 후 작동합니다.',
        });
      }
    } catch (err: any) {
      setNotice({ ok: false, text: err?.message || '테스트 메일 요청 중 오류가 발생했습니다.' });
    } finally {
      setIsSendingTest(false);
    }
  };

  const subjectLength = issue?.subject?.length || 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="newsletter-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div className="bg-white border border-[#E9E9E7] rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden text-[#37352F]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#23272A] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-[#C7D2FE]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="newsletter-modal-title" className="text-sm sm:text-base font-bold truncate">
                  오전 7시 모닝 브리핑 뉴스레터
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-white/10 text-neutral-200">
                  <Clock className="w-3 h-3" />
                  매일 07:00 KST
                </span>
              </div>
              <p className="text-xs text-neutral-300 truncate mt-0.5">
                오늘 1순위 화제 인물 3초 훅과 내일 선점 소재를 매일 아침 7시에 이메일로 받습니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="뉴스레터 모달 닫기"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>닫기</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#FAF9F7] space-y-5">
          {/* Subscription & Status Bar */}
          <div className="bg-white border border-[#E9E9E7] rounded-xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="font-semibold text-[#191919]">구독 및 테스트 발송</span>
                {status && (
                  <>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                        status.emailConfigured
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-[#F1F1EF] text-[#5C5A54] border-[#E3E2DE]'
                      }`}
                    >
                      {PROVIDER_LABELS[status.emailProvider]}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#F1F1EF] text-[#37352F] border border-[#E3E2DE] tabular-nums">
                      구독자 {status.subscriberCount}명
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {htmlPreview && (
                  <button
                    type="button"
                    onClick={() => copyText('html-brief', htmlPreview)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F1EF] hover:bg-[#E9E9E7] border border-[#E3E2DE] text-[11px] font-medium text-[#37352F] cursor-pointer transition-colors"
                  >
                    {copiedKey === 'html-brief' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'html-brief' ? 'HTML 복사됨' : 'HTML 복사'}</span>
                  </button>
                )}
                {textBrief && (
                  <button
                    type="button"
                    onClick={() => copyText('full-brief', textBrief)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F1EF] hover:bg-[#E9E9E7] border border-[#E3E2DE] text-[11px] font-medium text-[#37352F] cursor-pointer transition-colors"
                  >
                    {copiedKey === 'full-brief' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'full-brief' ? '텍스트 복사됨' : '텍스트 복사'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => loadPreview(true)}
                  disabled={isLoadingPreview}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F1EF] hover:bg-[#E9E9E7] border border-[#E3E2DE] text-[11px] font-medium text-[#37352F] cursor-pointer transition-colors disabled:opacity-50"
                >
                  <RotateCw className={`w-3 h-3 ${isLoadingPreview ? 'animate-spin' : ''}`} />
                  <span>새로고침</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleSubscribe} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="email"
                required
                aria-label="뉴스레터를 받을 이메일 주소"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="오전 7시에 받을 이메일 주소"
                className="sm:col-span-5 bg-[#FAF9F7] border border-[#E3E2DE] rounded-lg px-3 py-2 text-xs text-[#191919] placeholder-[#9B9A97] focus:border-[#4338CA]"
              />
              <input
                type="text"
                aria-label="구독자 닉네임 (선택)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="닉네임 (선택)"
                className="sm:col-span-3 bg-[#FAF9F7] border border-[#E3E2DE] rounded-lg px-3 py-2 text-xs text-[#191919] placeholder-[#9B9A97] focus:border-[#4338CA]"
              />
              <button
                type="submit"
                disabled={isSubscribing || !email.trim()}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#23272A] hover:bg-[#111213] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{isSubscribing ? '등록 중...' : '07:00 구독'}</span>
              </button>
              <button
                type="button"
                onClick={handleSendTest}
                disabled={isSendingTest || !email.trim()}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#F1F1EF] border border-[#E3E2DE] text-[#37352F] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                title="입력한 주소로 오늘 브리핑 테스트 발송"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingTest ? '발송 중...' : '테스트 발송'}</span>
              </button>
            </form>

            {notice && (
              <div
                role="status"
                className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                  notice.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {notice.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <span className="leading-relaxed">{notice.text}</span>
              </div>
            )}
          </div>

          {/* Preview Content */}
          {previewError && !issue ? (
            <div className="bg-white border border-rose-200 rounded-xl p-6 text-center space-y-2.5">
              <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
              <p className="text-xs font-semibold text-rose-800">{previewError}</p>
              <button
                type="button"
                onClick={() => loadPreview(false)}
                className="px-3 py-1.5 rounded-lg bg-[#23272A] text-white text-xs font-semibold cursor-pointer"
              >
                다시 불러오기
              </button>
            </div>
          ) : isLoadingPreview && !issue ? (
            <div className="bg-white border border-[#E9E9E7] rounded-xl p-10 text-center text-xs text-[#787774] space-y-2">
              <RotateCw className="w-5 h-5 animate-spin mx-auto text-[#4338CA]" />
              <p>오늘 오전 7시 기준 브리핑을 구성하고 있습니다...</p>
            </div>
          ) : issue ? (
            <div className="space-y-4">
              {/* Inbox Subject & Preview Text Inspector */}
              <div className="bg-white border border-[#E9E9E7] rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold text-[#787774]">발송 제목 · 인박스 프리뷰</span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded font-medium tabular-nums ${
                        subjectLength <= 48
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      제목 {subjectLength}자
                    </span>
                  </div>

                  {/* View Mode Switch: Cards vs Resend HTML Preview */}
                  <div className="inline-flex items-center bg-[#F1F1EF] p-0.5 rounded-lg border border-[#E3E2DE] text-[11px]">
                    <button
                      type="button"
                      onClick={() => setViewMode('cards')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        viewMode === 'cards' ? 'bg-white text-[#191919] font-semibold shadow-2xs' : 'text-[#5C5A54]'
                      }`}
                    >
                      <LayoutGrid className="w-3 h-3" />
                      <span>바로 제작 카드</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('email')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        viewMode === 'email' ? 'bg-white text-[#191919] font-semibold shadow-2xs' : 'text-[#5C5A54]'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>Resend 이메일 보기</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1 pt-1 border-t border-[#EDEDEB]">
                  <p className="text-sm font-bold text-[#191919] leading-snug">{issue.subject}</p>
                  {issue.previewText && (
                    <p className="text-xs text-[#5C5A54] leading-relaxed">
                      <span className="text-[#787774] font-medium mr-1.5">프리뷰:</span>
                      {issue.previewText}
                    </p>
                  )}
                </div>
              </div>

              {viewMode === 'email' && htmlPreview ? (
                <div className="bg-white border border-[#E9E9E7] rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#FBFBFA] border-b border-[#EDEDEB] flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#5C5A54]">
                      구독자 수신함 렌더링 미리보기 (Resend 발송 템플릿)
                    </span>
                    <div className="inline-flex items-center bg-[#F1F1EF] p-0.5 rounded-lg border border-[#E3E2DE] text-[11px]">
                      <button
                        type="button"
                        onClick={() => setEmailViewport('desktop')}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer ${
                          emailViewport === 'desktop' ? 'bg-white text-[#191919] font-semibold' : 'text-[#5C5A54]'
                        }`}
                      >
                        <Monitor className="w-3 h-3" />
                        <span>데스크톱</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmailViewport('mobile')}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer ${
                          emailViewport === 'mobile' ? 'bg-white text-[#191919] font-semibold' : 'text-[#5C5A54]'
                        }`}
                      >
                        <Smartphone className="w-3 h-3" />
                        <span>모바일</span>
                      </button>
                    </div>
                  </div>
                  <div className="p-4 bg-[#F1F1EF] flex justify-center">
                    <iframe
                      title="Resend 뉴스레터 이메일 미리보기"
                      srcDoc={htmlPreview}
                      sandbox="allow-popups allow-popups-to-escape-sandbox"
                      className={`bg-white border border-[#E3E2DE] rounded-xl transition-all duration-200 h-[520px] ${
                        emailViewport === 'mobile' ? 'w-[375px] max-w-full' : 'w-full max-w-[640px]'
                      }`}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(issue.items || []).map((item) => {
                      const fig = toTrendingFigure(item, false);
                      const isLead = item.rank === 1;
                      return (
                        <div
                          key={`${item.rank}-${item.name}`}
                          className={`bg-white border rounded-xl p-4 flex flex-col justify-between space-y-3 ${
                            isLead ? 'md:col-span-2 border-[#C7D2FE]' : 'border-[#E9E9E7]'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                                    isLead ? 'bg-[#4338CA] text-white' : 'bg-[#F1F1EF] text-[#37352F]'
                                  }`}
                                >
                                  {isLead ? '오늘 1순위' : `#${item.rank}`}
                                </span>
                                <span className="font-bold text-sm text-[#191919]">{item.name}</span>
                                <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#F1F1EF] text-[#5C5A54]">
                                  {CATEGORY_LABELS_KO[item.category] || item.category}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#191919] tabular-nums">
                                <Flame className="w-3.5 h-3.5 text-rose-500" />
                                {item.viralityScore}점
                              </span>
                            </div>

                            <p className="text-xs font-semibold text-[#191919] leading-snug">{item.title}</p>
                            <p className="text-xs text-[#5C5A54] leading-relaxed">{item.whyNow}</p>

                            <div className="p-3 rounded-lg bg-[#F7F7F5] space-y-1">
                              <div className="text-[10px] font-semibold text-[#787774]">첫 3초 훅</div>
                              <p className="text-xs font-semibold text-[#191919]">“{item.hookLine}”</p>
                              {item.shortsIdea && (
                                <p className="text-[11px] text-[#5C5A54]">구성 앵글: {item.shortsIdea}</p>
                              )}
                            </div>

                            <div className="flex items-center flex-wrap gap-1">
                              {(item.tags || []).slice(0, 4).map((t) => {
                                const k = `${item.rank}-${t}`;
                                return (
                                  <button
                                    key={k}
                                    type="button"
                                    onClick={() => copyText(k, `#${t}`)}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#F1F1EF] hover:bg-[#23272A] hover:text-white text-[10px] text-[#5C5A54] transition-colors cursor-pointer"
                                    title="클릭해서 해시태그 복사"
                                  >
                                    {copiedKey === k ? (
                                      <>
                                        <Check className="w-2.5 h-2.5 text-emerald-500" />
                                        <span>복사됨</span>
                                      </>
                                    ) : (
                                      <span>#{t}</span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectForShorts(fig);
                                onClose();
                              }}
                              className="py-2 px-2.5 rounded-lg bg-[#23272A] hover:bg-[#111213] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Film className="w-3.5 h-3.5" />
                              <span>쇼츠 대본 열기</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (onSelectForCarousel) {
                                  onSelectForCarousel(fig);
                                } else {
                                  onSelectForShorts(fig);
                                }
                                onClose();
                              }}
                              className="py-2 px-2.5 rounded-lg bg-white hover:bg-[#F1F1EF] border border-[#E3E2DE] text-[#37352F] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Layers className="w-3.5 h-3.5 text-[#5C5A54]" />
                              <span>캐러셀 열기</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {(issue.upcoming || []).length > 0 && (
                    <div className="bg-[#F5F3FF] border border-[#DDD6FE] rounded-xl p-4 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#5B21B6]">
                        <CalendarClock className="w-4 h-4" />
                        <span>내일({issue.tomorrowKst}) 먼저 올리면 검색량 선점</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {(issue.upcoming || []).map((u) => {
                          const upFig = toTrendingFigure(u, true);
                          return (
                            <div
                              key={`up-${u.rank}-${u.name}`}
                              className="bg-white border border-[#E9D5FF] rounded-lg p-3 flex items-center justify-between gap-2.5"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-xs text-[#191919]">{u.name}</span>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#EDE9FE] text-[#5B21B6] font-semibold">
                                    {u.scheduledDate || '내일 예정'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#5C5A54] line-clamp-1 mt-0.5">{u.title}</p>
                                <p className="text-[11px] text-[#5B21B6] line-clamp-1 mt-0.5">“{u.hookLine}”</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectForShorts(upFig);
                                  onClose();
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-[#23272A] hover:bg-[#111213] text-white text-[11px] font-semibold shrink-0 cursor-pointer transition-colors"
                              >
                                선점 제작
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
