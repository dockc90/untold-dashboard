import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSubjectAndPreview,
  buildStudioDeepLink,
  isAlreadySentToday,
  renderNewsletterEmailHtml,
  renderNewsletterEmailText,
  renderUnsubscribeHtml,
  sendNewsletterEmail,
  type NewsletterBriefItem,
  type NewsletterIssue,
} from '../nextjs-project/lib/newsletterService.ts';

const SAMPLE_ITEMS: NewsletterBriefItem[] = [
  {
    rank: 1,
    name: '손흥민',
    category: 'sports',
    title: '리그 2경기 연속 결승골로 검색량 3배 급등',
    whyNow: '어젯밤 후반 추가시간 결승골 직후 국내 검색량과 쇼츠 조회가 동시 상승했습니다.',
    facts: ['후반 92분 결승골 기록', '경기 직후 유튜브 하이라이트 180만 회 돌파', '현지 언론 평점 팀 내 1위'],
    hookLine: '후반 92분, 경기장 전체를 조용하게 만든 왼발 한 방이었습니다',
    shortsIdea: '경기 전 비판 여론과 후반 92분 결승골 장면을 15초 대비로 구성',
    tags: ['손흥민', '결승골', '프리미어리그', '스포츠쇼츠'],
    viralityScore: 99,
  },
  {
    rank: 2,
    name: '안성재',
    category: 'entertainment',
    title: '신규 미식 프로젝트 공개 직후 댓글 반응 폭발',
    whyNow: '새 시즌 티저 공개 6시간 만에 관련 키워드가 급상승했습니다.',
    facts: ['티저 영상 6시간 만에 95만 조회', '심사 기준 발언 재조명'],
    hookLine: '심사위원석에서 내려온 안성재가 주방에서 꺼낸 첫 마디였습니다',
    shortsIdea: '심사 철학 3문장을 실제 요리 컷과 빠르게 교차 편집',
    tags: ['안성재', '미식', '비하인드'],
    viralityScore: 96,
  },
];

const SAMPLE_UPCOMING: NewsletterBriefItem[] = [
  {
    rank: 1,
    name: '페이커',
    category: 'upcoming',
    title: '내일 결승 미디어데이 기자회견 예정',
    whyNow: '내일 오후 2시 결승 미디어데이 직전 우승 기록 요약 검색이 미리 올라오고 있습니다.',
    facts: ['내일 오후 2시 공식 미디어데이 진행'],
    hookLine: '결승 전날, 페이커가 매번 반복하는 루틴은 딱 하나입니다',
    shortsIdea: '결승 직전 12시간 전 선점 업로드용 커리어 30초 압축',
    tags: ['페이커', '내일예고', '선점'],
    viralityScore: 95,
    scheduledDate: '내일(12/09)',
  },
];

const SAMPLE_ISSUE: NewsletterIssue = {
  dateKst: '2026-12-08',
  tomorrowKst: '2026-12-09',
  subject: '손흥민 결승골 검색 3배 외 오늘 쇼츠 소재 2건 (12/08)',
  previewText: '첫 3초 훅: "후반 92분, 경기장 전체를 조용하게 만든 왼발 한 방이었습니다" · 내일 선점: 페이커',
  intro: '12/08 오전 7시 기준, 바로 대본으로 옮길 화제 인물 2명과 내일 선점 일정을 추렸습니다.',
  revisitNote: '출근 전 5분이면 1순위 인물 대본 초안이 끝납니다. 스튜디오에서 바로 열어 3초 훅부터 확인해 보세요.',
  generatedAt: '2026-12-08T00:00:00.000Z',
  usedAi: true,
  items: SAMPLE_ITEMS,
  upcoming: SAMPLE_UPCOMING,
};

const originalFetch = globalThis.fetch;
const originalResendKey = process.env.RESEND_API_KEY;
const originalFrom = process.env.NEWSLETTER_FROM_EMAIL;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalResendKey === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = originalResendKey;
  if (originalFrom === undefined) delete process.env.NEWSLETTER_FROM_EMAIL;
  else process.env.NEWSLETTER_FROM_EMAIL = originalFrom;
});

describe('newsletter marketing copy & template', () => {
  it('builds a front-loaded, concise subject and non-duplicate previewText with zero AI tells', () => {
    const { subject, previewText } = buildSubjectAndPreview(SAMPLE_ITEMS, SAMPLE_UPCOMING, '2026-12-08');

    // Lead figure must appear near the front (no heavy bracketed prefix eating mobile inbox width)
    assert.equal(subject.startsWith('['), false, `Subject should not start with bracket prefix: ${subject}`);
    assert.ok(subject.includes('손흥민'), `Subject should lead with top figure: ${subject}`);
    assert.ok(subject.length <= 54, `Subject too long for mobile inbox (${subject.length}): ${subject}`);
    assert.equal(subject.includes('—'), false, 'Subject must not contain em-dash');
    assert.equal(/^(re:|fwd:)/i.test(subject), false, 'Subject must not use fake Re:/Fwd: bait');

    assert.ok(previewText.length >= 25 && previewText.length <= 130, `Preview text out of range: ${previewText}`);
    assert.notEqual(previewText, subject);
    assert.equal(previewText.includes('—'), false, 'Preview text must not contain em-dash');
    assert.ok(previewText.includes('페이커') || previewText.includes('후반 92분'));
  });

  it('constructs UTM-tagged studio deep links for figures and actions', () => {
    const url = buildStudioDeepLink('https://untold-dashboard.vercel.app/', {
      dateKst: '2026-12-08',
      figureName: '손흥민',
      action: 'shorts',
      placement: 'hero_pick',
    });

    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://untold-dashboard.vercel.app');
    assert.equal(parsed.searchParams.get('utm_source'), 'newsletter');
    assert.equal(parsed.searchParams.get('utm_medium'), 'email');
    assert.equal(parsed.searchParams.get('utm_campaign'), 'daily_0700_2026-12-08');
    assert.equal(parsed.searchParams.get('utm_content'), 'hero_pick');
    assert.equal(parsed.searchParams.get('figure'), '손흥민');
    assert.equal(parsed.searchParams.get('action'), 'shorts');
  });

  it('renders a table-based Resend HTML email with hidden preheader, spotlight CTA, quick-scan links, and re-visit block', () => {
    const html = renderNewsletterEmailHtml(SAMPLE_ISSUE, 'creator@example.com');

    assert.ok(html.includes('role="presentation"'), 'Should use table-based email layout');
    assert.ok(html.includes('color-scheme'), 'Should include dark-mode color-scheme metadata');
    assert.ok(html.includes('첫 3초 훅: &quot;후반 92분'), 'Should include HTML-escaped hidden preheader text');
    assert.ok(html.includes('utm_source=newsletter'), 'Should include UTM parameters');
    assert.ok(html.includes('figure=%EC%86%90%ED%9D%A5%EB%AF%BC'), 'Should deep-link #1 spotlight figure');
    assert.ok(html.includes('figure=%EC%95%88%EC%84%B1%EC%9E%AC'), 'Should deep-link secondary figure');
    assert.ok(html.includes('figure=%ED%8E%98%EC%9D%B4%EC%BB%A4'), 'Should deep-link tomorrow upcoming figure');
    assert.ok(html.includes('unsubscribe=creator%40example.com'), 'Should include recipient unsubscribe link');
    assert.ok(html.includes('출근 전 5분'), 'Should include re-visit cue copy');
  });

  it('renders plain text fallback with deep link and unsubscribe URL', () => {
    const text = renderNewsletterEmailText(SAMPLE_ISSUE, 'creator@example.com');
    assert.ok(text.includes('손흥민'));
    assert.ok(text.includes('페이커'));
    assert.ok(text.includes('utm_source=newsletter'));
    assert.ok(text.includes('unsubscribe=creator%40example.com'));
  });

  it('escapes HTML when rendering unsubscribe confirmation page', () => {
    const html = renderUnsubscribeHtml(`"bad<script>@example.com`, 'https://untold-dashboard.vercel.app');
    assert.equal(html.includes('<script>'), false);
    assert.ok(html.includes('&lt;script&gt;'));
    assert.ok(html.includes('https://untold-dashboard.vercel.app'));
  });

  it('normalizes DATE / ISO timestamp strings when checking already-sent status', () => {
    assert.equal(isAlreadySentToday('2026-12-08', '2026-12-08'), true);
    assert.equal(isAlreadySentToday('2026-12-08T00:00:00.000Z', '2026-12-08'), true);
    assert.equal(isAlreadySentToday('2026-12-07', '2026-12-08'), false);
    assert.equal(isAlreadySentToday(null, '2026-12-08'), false);
  });

  it('sends Resend headers (Idempotency-Key, List-Unsubscribe, tags) and retries transient 429', async () => {
    process.env.RESEND_API_KEY = 're_test_key_123';
    process.env.NEWSLETTER_FROM_EMAIL = 'Untold 모닝 브리핑 <briefing@untold.kr>';

    let calls = 0;
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: any = null;

    globalThis.fetch = (async (_url: any, init: any) => {
      calls += 1;
      capturedHeaders = init.headers;
      capturedBody = JSON.parse(init.body);
      if (calls === 1) {
        return new Response(JSON.stringify({ message: 'Too many requests' }), {
          status: 429,
          headers: { 'Retry-After': '0' },
        });
      }
      return new Response(JSON.stringify({ id: 'email_123' }), { status: 200 });
    }) as any;

    const res = await sendNewsletterEmail('creator@example.com', SAMPLE_ISSUE);
    assert.equal(res.ok, true);
    assert.equal(res.provider, 'resend');
    assert.equal(calls, 2, 'Should retry once after 429');
    assert.ok(capturedHeaders['Idempotency-Key'], 'Should send Idempotency-Key header');
    assert.ok(capturedBody.headers?.['List-Unsubscribe'], 'Should include List-Unsubscribe header');
    assert.equal(capturedBody.headers?.['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.ok(Array.isArray(capturedBody.tags) && capturedBody.tags.length >= 2, 'Should attach Resend tags');
  });
});
