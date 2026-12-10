import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import nodemailer from 'nodemailer';
import { GoogleGenAI } from '@google/genai';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  collectLiveTrendSignals,
  buildSignalFallbackFigures,
  getKstTodayString,
  getKstTomorrowString,
} from './liveTrendsSignals';
import { escapeHtmlText, normalizeSupabaseUrl } from './serverSafety';

export interface NewsletterSubscriber {
  id: string;
  email: string;
  name?: string;
  sendHourKst: number;
  isActive: boolean;
  lastSentKst?: string | null;
  createdAt: string;
}

export interface NewsletterBriefItem {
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

export interface NewsletterIssue {
  dateKst: string;
  tomorrowKst: string;
  subject: string;
  previewText: string;
  intro: string;
  revisitNote: string;
  generatedAt: string;
  usedAi: boolean;
  items: NewsletterBriefItem[];
  upcoming: NewsletterBriefItem[];
}

export interface NewsletterStatus {
  emailConfigured: boolean;
  emailProvider: 'resend' | 'brevo' | 'smtp' | 'none';
  supabaseConfigured: boolean;
  cronUtc: string;
  cronKst: string;
  subscriberCount: number;
}

const TMP_DIR = os.tmpdir ? os.tmpdir() : '/tmp';
const TMP_SUBS_FILE = path.join(TMP_DIR, 'untold_newsletter_subscribers.json');
const TMP_ISSUE_FILE = path.join(TMP_DIR, 'untold_newsletter_issue.json');

const SYS_SUBS_ROW_ID = '__sys_newsletter_subscribers';
const DEFAULT_REVISIT_NOTE =
  '출근 전 5분이면 1순위 인물 대본 초안이 끝납니다. 오늘 올린 주제를 답장으로 알려주시면 내일 브리핑에 후속 앵글을 먼저 챙겨드립니다.';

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

const g = globalThis as any;
if (!g.__untoldNewsletterSubs) {
  g.__untoldNewsletterSubs = new Map<string, NewsletterSubscriber>();
}
if (!g.__untoldNewsletterIssues) {
  g.__untoldNewsletterIssues = new Map<string, NewsletterIssue>();
}
if (!g.__untoldNewsletterInFlight) {
  g.__untoldNewsletterInFlight = new Map<string, Promise<NewsletterIssue>>();
}

const memSubs: Map<string, NewsletterSubscriber> = g.__untoldNewsletterSubs;
const memIssues: Map<string, NewsletterIssue> = g.__untoldNewsletterIssues;
const inFlightIssueBuilds: Map<string, Promise<NewsletterIssue>> = g.__untoldNewsletterInFlight;

let cachedSbCacheKey = '';
let cachedSbClient: SupabaseClient | null = null;

function getSupabaseAdminClient(): SupabaseClient | null {
  const rawUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    '';
  const url = normalizeSupabaseUrl(rawUrl);
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  if (!url || !key || url.includes('placeholder') || key === 'placeholder' || !url.startsWith('https://')) {
    return null;
  }
  const cacheKey = `${url}::${key}`;
  if (cachedSbClient && cachedSbCacheKey === cacheKey) {
    return cachedSbClient;
  }
  cachedSbCacheKey = cacheKey;
  cachedSbClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedSbClient;
}

function getAppBaseUrl(): string {
  return (process.env.APP_URL || 'https://untold-dashboard.vercel.app').trim().replace(/\/+$/, '');
}

function loadDiskSubs() {
  try {
    if (fs.existsSync(TMP_SUBS_FILE)) {
      const list = JSON.parse(fs.readFileSync(TMP_SUBS_FILE, 'utf8'));
      if (Array.isArray(list)) {
        list.forEach((s: NewsletterSubscriber) => {
          if (s?.email && !memSubs.has(s.email)) {
            memSubs.set(s.email, s);
          }
        });
      }
    }
  } catch {
    // ignore corrupt/unreadable tmp cache
  }
}

function saveDiskSubs() {
  try {
    fs.writeFileSync(TMP_SUBS_FILE, JSON.stringify(Array.from(memSubs.values())), 'utf8');
  } catch {
    // ignore read-only tmp environments
  }
}

function hydrateIssueDefaults(raw: Partial<NewsletterIssue> & { dateKst: string; tomorrowKst: string }): NewsletterIssue {
  const items = Array.isArray(raw.items) ? raw.items : [];
  const upcoming = Array.isArray(raw.upcoming) ? raw.upcoming : [];
  const built = buildSubjectAndPreview(items, upcoming, raw.dateKst);
  return {
    dateKst: raw.dateKst,
    tomorrowKst: raw.tomorrowKst,
    subject: sanitizeShortEmailLine(raw.subject || '') || built.subject,
    previewText: sanitizeShortEmailLine(raw.previewText || '') || built.previewText,
    intro:
      String(raw.intro || '').trim() ||
      `${raw.dateKst.slice(5).replace('-', '/')} 오전 7시 기준, 바로 쇼츠 대본으로 옮길 화제 인물 ${items.length || 6}명과 내일 선점 일정을 추렸습니다.`,
    revisitNote: String(raw.revisitNote || '').trim() || DEFAULT_REVISIT_NOTE,
    generatedAt: raw.generatedAt || new Date().toISOString(),
    usedAi: Boolean(raw.usedAi),
    items,
    upcoming,
  };
}

function loadDiskIssue(dateKst: string): NewsletterIssue | null {
  if (memIssues.has(dateKst)) return memIssues.get(dateKst)!;
  try {
    if (fs.existsSync(TMP_ISSUE_FILE)) {
      const obj = JSON.parse(fs.readFileSync(TMP_ISSUE_FILE, 'utf8'));
      if (obj && obj.dateKst === dateKst && Array.isArray(obj.items) && obj.items.length > 0) {
        const hydrated = hydrateIssueDefaults(obj);
        memIssues.set(dateKst, hydrated);
        return hydrated;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function saveDiskIssue(issue: NewsletterIssue) {
  memIssues.set(issue.dateKst, issue);
  try {
    fs.writeFileSync(TMP_ISSUE_FILE, JSON.stringify(issue), 'utf8');
  } catch {
    // ignore
  }
}

loadDiskSubs();

export function normalizeEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function isAlreadySentToday(lastSentKst: string | null | undefined, dateKst: string): boolean {
  if (!lastSentKst || !dateKst) return false;
  return String(lastSentKst).trim().slice(0, 10) === String(dateKst).trim().slice(0, 10);
}

function sanitizeShortEmailLine(line: string): string {
  return String(line || '')
    .replace(/^(?:re|fwd)\s*:\s*/i, '')
    .replace(/[—–]/g, ', ')
    .replace(/[!]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds an open-rate optimized subject line and non-duplicate inbox preview text:
 * - Front-loads the #1 concrete figure & trigger (no 20-char bracket prefix eating mobile inboxes)
 * - Keeps subject <= 50 chars, zero em-dashes, zero fake Re:/Fwd: bait
 * - Preview text extends the subject with the #1 3-second hook + tomorrow's pre-emptive pick
 */
export function buildSubjectAndPreview(
  items: NewsletterBriefItem[],
  upcoming: NewsletterBriefItem[],
  dateKst: string,
  aiSubject?: string,
  aiPreviewText?: string
): { subject: string; previewText: string } {
  const mmdd = dateKst.slice(5).replace('-', '/');
  const lead = items[0];
  const second = items[1];
  const nextPick = upcoming[0];
  const count = items.length || 6;

  let subject = '';
  const cleanedAiSubject = sanitizeShortEmailLine(aiSubject || '').replace(/^\[[^\]]+\]\s*/, '').trim();
  if (cleanedAiSubject && cleanedAiSubject.length >= 12 && cleanedAiSubject.length <= 52 && (!lead || cleanedAiSubject.includes(lead.name))) {
    subject = cleanedAiSubject;
  } else if (lead) {
    const cleanTitle = sanitizeShortEmailLine(lead.title || '').replace(new RegExp(`^${lead.name}\\s*[,:·-]?\\s*`), '');
    const shortTrigger = cleanTitle.length > 18 ? `${cleanTitle.slice(0, 18).trim()}…` : cleanTitle;
    const candidate = shortTrigger
      ? `${lead.name} ${shortTrigger} 외 오늘 쇼츠 ${count}건 (${mmdd})`
      : `${lead.name}${second ? `·${second.name}` : ''} 지금 뜨는 이유 외 ${count}건 (${mmdd})`;
    subject = candidate.length <= 52 ? candidate : `${lead.name}${second ? `·${second.name}` : ''} 외 오늘 쇼츠 ${count}건 (${mmdd})`;
  } else {
    subject = `오늘 바로 찍을 화제 인물 ${count}건과 내일 선점 (${mmdd})`;
  }

  let previewText = '';
  const cleanedAiPreview = sanitizeShortEmailLine(aiPreviewText || '');
  if (cleanedAiPreview && cleanedAiPreview.length >= 25 && cleanedAiPreview.length <= 125 && cleanedAiPreview !== subject) {
    previewText = cleanedAiPreview;
  } else {
    const parts: string[] = [];
    if (lead?.hookLine) {
      const cleanHook = sanitizeShortEmailLine(lead.hookLine);
      const clippedHook = cleanHook.length > 52 ? `${cleanHook.slice(0, 52).trim()}…` : cleanHook;
      parts.push(`첫 3초 훅: "${clippedHook}"`);
    }
    if (nextPick?.name) {
      parts.push(`내일 선점: ${nextPick.name}`);
    } else if (second?.name) {
      parts.push(`함께 뜬 인물: ${second.name}`);
    }
    previewText =
      parts.join(' · ') ||
      `${mmdd} 오전 7시 실시간 급상승 인물 ${count}명의 3초 훅과 쇼츠 앵글을 바로 확인하세요.`;
  }

  if (previewText === subject) {
    previewText = `${mmdd} 1순위 인물 3초 훅부터 내일 선점 소재까지 2분 안에 확인하고 바로 대본으로 옮겨보세요.`;
  }

  return { subject, previewText };
}

export function buildStudioDeepLink(
  appUrl: string,
  opts: {
    dateKst: string;
    figureName?: string;
    action?: 'shorts' | 'carousel' | 'newsletter';
    placement: string;
  }
): string {
  const base = appUrl.trim().replace(/\/+$/, '');
  const u = new URL(`${base}/`);
  u.searchParams.set('utm_source', 'newsletter');
  u.searchParams.set('utm_medium', 'email');
  u.searchParams.set('utm_campaign', `daily_0700_${opts.dateKst}`);
  u.searchParams.set('utm_content', opts.placement);
  if (opts.figureName) {
    u.searchParams.set('figure', opts.figureName);
  }
  if (opts.action === 'newsletter') {
    u.searchParams.set('open', 'newsletter');
  } else if (opts.action) {
    u.searchParams.set('action', opts.action);
  }
  return u.toString();
}

export function renderUnsubscribeHtml(email: string, appUrl = getAppBaseUrl()): string {
  const safeEmail = escapeHtmlText(email);
  const safeAppUrl = escapeHtmlText(appUrl.replace(/\/+$/, ''));
  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>구독 해지 완료 · Untold</title>
</head>
<body style="margin:0;padding:40px 16px;background:#faf9f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Noto Sans KR',sans-serif;color:#191919;">
  <div style="max-width:460px;margin:0 auto;background:#ffffff;border:1px solid #e9e9e7;border-radius:16px;padding:32px 24px;text-align:center;">
    <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;color:#787774;margin-bottom:8px;">UNTOLD BRIEFING</div>
    <h1 style="margin:0 0 12px;font-size:20px;line-height:1.35;color:#191919;">구독 해지가 완료되었습니다</h1>
    <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#5c5a54;">
      <strong style="color:#191919;">${safeEmail}</strong> 주소로 더 이상 오전 7시 브리핑이 발송되지 않습니다.
    </p>
    <a href="${safeAppUrl}/" style="display:inline-block;background:#191919;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:11px 20px;border-radius:10px;">
      Untold 스튜디오로 돌아가기
    </a>
    <p style="margin:16px 0 0;font-size:12px;color:#787774;">
      다시 받아보고 싶다면 <a href="${safeAppUrl}/?open=newsletter" style="color:#4338ca;text-decoration:underline;">여기서 언제든 재구독</a>할 수 있습니다.
    </p>
  </div>
</body>
</html>`;
}

function getEnvMailConfig() {
  return {
    resendKey: process.env.RESEND_API_KEY?.trim() || '',
    brevoKey: process.env.BREVO_API_KEY?.trim() || '',
    smtpHost: process.env.SMTP_HOST?.trim() || '',
    smtpPort: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : undefined,
    smtpUser: (process.env.SMTP_USER || process.env.GMAIL_USER)?.trim() || '',
    smtpPass: (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD)?.trim() || '',
    fromEmail: process.env.NEWSLETTER_FROM_EMAIL?.trim() || '',
    replyTo: process.env.NEWSLETTER_REPLY_TO?.trim() || '',
  };
}

async function syncSubsToFallbackDb() {
  const sb = getSupabaseAdminClient();
  if (!sb) return;
  try {
    const { error } = await sb.from('untold_projects').upsert(
      {
        id: SYS_SUBS_ROW_ID,
        figure_name: '__system_newsletter_subscribers__',
        category: 'social',
        data: { __system: true, subscribers: Array.from(memSubs.values()) },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      const { error: retryErr } = await sb.from('untold_projects').upsert(
        {
          id: SYS_SUBS_ROW_ID,
          figure_name: '__system_newsletter_subscribers__',
          data: { __system: true, subscribers: Array.from(memSubs.values()) },
        },
        { onConflict: 'id' }
      );
      if (retryErr) {
        console.warn('Fallback subscriber sync warning:', retryErr.message);
      }
    }
  } catch (err: any) {
    console.warn('Fallback subscriber sync error:', err?.message || err);
  }
}

export async function listActiveSubscribers(): Promise<NewsletterSubscriber[]> {
  loadDiskSubs();
  const sb = getSupabaseAdminClient();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('newsletter_subscribers')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        return data.map((row: any) => ({
          id: String(row.id),
          email: normalizeEmail(row.email),
          name: row.name || undefined,
          sendHourKst: Number(row.send_hour_kst) || 7,
          isActive: Boolean(row.is_active),
          lastSentKst: row.last_sent_kst ? String(row.last_sent_kst).slice(0, 10) : null,
          createdAt: row.created_at || new Date().toISOString(),
        }));
      }
    } catch {
      // fall through to untold_projects backup
    }

    try {
      const { data: sysRow, error: sysErr } = await sb
        .from('untold_projects')
        .select('data')
        .eq('id', SYS_SUBS_ROW_ID)
        .maybeSingle();
      if (!sysErr) {
        const dbSubs = sysRow?.data?.subscribers;
        if (Array.isArray(dbSubs)) {
          dbSubs.forEach((s: NewsletterSubscriber) => {
            if (s?.email) memSubs.set(normalizeEmail(s.email), s);
          });
          saveDiskSubs();
        }
      }
    } catch {
      // fall through to local memory/tmp store
    }
  }
  return Array.from(memSubs.values()).filter((s) => s.isActive);
}

export async function getNewsletterStatus(): Promise<NewsletterStatus> {
  const cfg = getEnvMailConfig();
  const emailProvider: 'resend' | 'brevo' | 'smtp' | 'none' = cfg.resendKey
    ? 'resend'
    : cfg.brevoKey
    ? 'brevo'
    : cfg.smtpUser && cfg.smtpPass
    ? 'smtp'
    : 'none';
  const subs = await listActiveSubscribers();

  return {
    emailConfigured: emailProvider !== 'none',
    emailProvider,
    supabaseConfigured: Boolean(getSupabaseAdminClient()),
    cronUtc: '0 22 * * *',
    cronKst: '매일 오전 07:00 (KST)',
    subscriberCount: subs.length,
  };
}

export async function subscribeNewsletter(
  rawEmail: string,
  name?: string
): Promise<{ ok: boolean; subscriber: NewsletterSubscriber; alreadySubscribed: boolean; status: NewsletterStatus }> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    throw new Error('올바른 이메일 주소를 입력해 주세요.');
  }

  await listActiveSubscribers().catch(() => {});
  const existing = memSubs.get(email);
  const nowIso = new Date().toISOString();
  const sub: NewsletterSubscriber = {
    id: existing?.id || `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    email,
    name: name?.trim() || existing?.name || undefined,
    sendHourKst: 7,
    isActive: true,
    lastSentKst: existing?.lastSentKst || null,
    createdAt: existing?.createdAt || nowIso,
  };

  memSubs.set(email, sub);
  saveDiskSubs();

  const sb = getSupabaseAdminClient();
  let alreadySubscribed = Boolean(existing?.isActive);
  let savedToDedicatedTable = false;
  if (sb) {
    try {
      const { data: prevRow, error: selErr } = await sb
        .from('newsletter_subscribers')
        .select('id, is_active')
        .eq('email', email)
        .maybeSingle();
      if (!selErr && prevRow?.is_active) alreadySubscribed = true;

      const { data: upserted, error: upErr } = await sb
        .from('newsletter_subscribers')
        .upsert(
          {
            email,
            name: sub.name || null,
            send_hour_kst: 7,
            is_active: true,
            updated_at: nowIso,
          },
          { onConflict: 'email' }
        )
        .select()
        .maybeSingle();
      if (!upErr) {
        savedToDedicatedTable = true;
        if (upserted?.id) sub.id = String(upserted.id);
      } else {
        console.warn('newsletter_subscribers upsert fallback:', upErr.message);
      }
    } catch {
      // fall through
    }
    if (!savedToDedicatedTable) {
      await syncSubsToFallbackDb();
    }
  }

  const status = await getNewsletterStatus();
  return { ok: true, subscriber: sub, alreadySubscribed, status };
}

export async function unsubscribeNewsletter(rawEmail: string): Promise<{ ok: boolean; email: string }> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    throw new Error('올바른 이메일 주소가 아닙니다.');
  }
  await listActiveSubscribers().catch(() => {});
  const existing = memSubs.get(email);
  if (existing) {
    existing.isActive = false;
    memSubs.set(email, existing);
    saveDiskSubs();
  }
  const sb = getSupabaseAdminClient();
  if (sb) {
    try {
      const { error } = await sb
        .from('newsletter_subscribers')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('email', email);
      if (error) {
        console.warn('newsletter_subscribers unsubscribe warning:', error.message);
      }
    } catch {
      // ignore
    }
    await syncSubsToFallbackDb();
  }
  return { ok: true, email };
}

async function markSubscriberSent(email: string, dateKst: string) {
  const existing = memSubs.get(email);
  if (existing) {
    existing.lastSentKst = dateKst;
    memSubs.set(email, existing);
    saveDiskSubs();
  }
  const sb = getSupabaseAdminClient();
  if (sb) {
    let saved = false;
    try {
      const { error } = await sb
        .from('newsletter_subscribers')
        .update({ last_sent_kst: dateKst, updated_at: new Date().toISOString() })
        .eq('email', email);
      if (!error) saved = true;
    } catch {
      // ignore
    }
    if (!saved) {
      await syncSubsToFallbackDb();
    }
  }
}

async function persistNewsletterIssueToDb(issue: NewsletterIssue, sentCount?: number) {
  const sb = getSupabaseAdminClient();
  if (!sb) return;
  const fullPayload: Record<string, any> = {
    issue_date: issue.dateKst,
    subject: issue.subject,
    preview_text: issue.previewText,
    summary: issue.intro,
    revisit_note: issue.revisitNote,
    items_json: issue.items,
    upcoming_json: issue.upcoming,
    html_body: renderNewsletterEmailHtml(issue),
    ...(typeof sentCount === 'number' ? { sent_count: sentCount } : {}),
  };
  try {
    const { error } = await sb.from('newsletter_issues').upsert(fullPayload, { onConflict: 'issue_date' });
    if (error && (error.code === 'PGRST204' || error.code === '42703' || /preview_text|revisit_note/i.test(error.message || ''))) {
      const { preview_text: _p, revisit_note: _r, ...legacyPayload } = fullPayload;
      const { error: retryErr } = await sb.from('newsletter_issues').upsert(legacyPayload, { onConflict: 'issue_date' });
      if (retryErr) {
        console.warn('newsletter_issues fallback upsert warning:', retryErr.message);
      }
    } else if (error) {
      console.warn('newsletter_issues upsert warning:', error.message);
    }
  } catch (err: any) {
    console.warn('newsletter_issues upsert error:', err?.message || err);
  }
}

async function generateDailyMorningIssueInternal(
  dateKst: string,
  tomorrowKst: string,
  opt?: { geminiKey?: string }
): Promise<NewsletterIssue> {
  const liveSignals = await collectLiveTrendSignals({
    timeframe: '24h',
    category: 'all',
    channel: 'all',
  }).catch(() => null);

  const apiKey = (opt?.geminiKey || process.env.GEMINI_API_KEY || '').trim();
  let items: NewsletterBriefItem[] = [];
  let upcoming: NewsletterBriefItem[] = [];
  let usedAi = false;
  let aiSubject = '';
  let aiPreviewText = '';
  let intro = `${dateKst.slice(5).replace('-', '/')} 오전 7시 기준, 검색량과 뉴스 반응이 동시에 올라온 인물 6명과 내일(${tomorrowKst.slice(5).replace('-', '/')}) 선점 일정을 추렸습니다.`;
  let revisitNote = DEFAULT_REVISIT_NOTE;

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
      const briefText = liveSignals?.formattedBrief
        ? `\n[실시간 수집 신호 (${dateKst} KST)]\n${liveSignals.formattedBrief}\n`
        : '';

      const prompt = `당신은 쇼츠·릴스 크리에이터용 데일리 뉴스레터 'Untold 모닝 브리핑' 수석 에디터입니다.
오늘 날짜는 ${dateKst}(한국시간), 내일은 ${tomorrowKst}입니다.
${briefText}
[카피라이팅 절대 원칙 — 오픈율·클릭률 중심, AI 티 전면 금지]
- "단순한 X가 아니라 Y", "X 없이, Y 없이", "혁신적인", "놓치지 마세요", "좋은 아침입니다" 같은 AI 상투어와 과장 감탄사(!)를 절대 쓰지 마세요.
- 제목(subject)과 프리뷰(previewText)에 대괄호 접두사([Untold...]), 긴 대시(—), 가짜 Re:/Fwd:, 과도한 이모지를 넣지 마세요.
- subject는 1순위 인물명 + 구체적 사건/숫자를 맨 앞에 두고 44자 이내로 작성하세요.
- previewText는 subject를 반복하지 말고 1순위 인물의 첫 3초 훅과 내일 선점 인물을 암시하는 60~100자 문장으로 쓰세요.
- revisitNote는 크리에이터가 아침 루틴으로 스튜디오에 재방문해 바로 대본을 열도록 돕는 담백한 1~2문장으로 쓰세요.

Google Search와 위 실시간 뉴스/검색어 신호를 결합하여 아래 JSON 객체만 출력하세요(설명·마크다운 금지):
1. "items": 오늘(${dateKst}) 쇼츠/캐러셀 조회수가 가장 잘 나올 분야별 화제 인물 정확히 6명 (연예·스포츠·경제·사회·바이럴·글로벌 고루 배분). 과거 수년 전 일화 절대 금지.
2. "upcoming": 내일(${tomorrowKst})~이번 주 예정 일정으로 오늘 미리 업로드하면 검색량을 선점할 인물 2명.
{
  "subject": "1순위 인물 + 핵심 숫자/이슈 선배치 44자 이내 제목",
  "previewText": "제목을 반복하지 않는 60~100자 인박스 프리뷰 문장",
  "intro": "오늘 아침 바로 찍을 1순위 흐름을 짚어주는 1~2문장",
  "revisitNote": "스튜디오 재방문과 다음 제작 루틴을 유도하는 담백한 1~2문장",
  "items": [
    {
      "rank": 1,
      "name": "인물명",
      "category": "viral | entertainment | actor | sports | economy | social | global",
      "title": "지금 왜 화제인지 구체적 한 줄 제목",
      "whyNow": "최근 24~48시간 구체적 날짜·숫자 기반 핵심 사건 1~2문장",
      "facts": ["팩트 1", "팩트 2", "팩트 3"],
      "hookLine": "첫 3초 스크롤을 멈추는 구체적 오프닝 훅 1줄",
      "shortsIdea": "바로 찍을 수 있는 쇼츠 구성 아이디어 1줄",
      "tags": ["태그1", "태그2", "태그3", "태그4"],
      "viralityScore": 98
    }
  ],
  "upcoming": [
    {
      "rank": 1,
      "name": "인물명",
      "category": "upcoming",
      "title": "내일 예정 이슈 제목",
      "whyNow": "내일(${tomorrowKst}) 예정 일정 및 기대 포인트",
      "facts": ["일정 팩트 1", "관전 포인트 2"],
      "hookLine": "선점용 첫 3초 오프닝 훅",
      "shortsIdea": "선점 쇼츠 아이디어 1줄",
      "tags": ["내일예고", "선점추천", "키워드"],
      "viralityScore": 94,
      "scheduledDate": "내일(${tomorrowKst.slice(5).replace('-', '/')})"
    }
  ]
}`;

      const models = ['gemini-flash-latest', 'gemini-2.5-flash'];
      for (const mod of models) {
        try {
          const resp = await Promise.race([
            ai.models.generateContent({
              model: mod,
              contents: prompt,
              config: { temperature: 0.3, tools: [{ googleSearch: {} }] },
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`Gemini timeout (${mod})`)), 12000)
            ),
          ]);
          const raw = String(resp.text || '')
            .trim()
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/, '');
          const s = raw.indexOf('{');
          const e = raw.lastIndexOf('}');
          const parsed = JSON.parse(s >= 0 && e > s ? raw.slice(s, e + 1) : raw);
          if (Array.isArray(parsed?.items) && parsed.items.length > 0) {
            if (parsed.subject) aiSubject = String(parsed.subject).trim();
            if (parsed.previewText) aiPreviewText = String(parsed.previewText).trim();
            if (parsed.intro) intro = String(parsed.intro).trim();
            if (parsed.revisitNote) revisitNote = String(parsed.revisitNote).trim();
            items = parsed.items.slice(0, 6).map((it: any, i: number) => ({
              rank: i + 1,
              name: String(it.name || '').trim(),
              category: String(it.category || 'viral'),
              title: String(it.title || '').trim(),
              whyNow: String(it.whyNow || '').trim(),
              facts: Array.isArray(it.facts) ? it.facts.slice(0, 3).map(String) : [],
              hookLine: String(it.hookLine || '').trim(),
              shortsIdea: String(it.shortsIdea || '').trim(),
              tags: Array.isArray(it.tags) ? it.tags.slice(0, 5).map((t: any) => String(t).replace(/^#/, '')) : [],
              viralityScore: Math.min(100, Math.max(88, Number(it.viralityScore) || 98 - i)),
            }));
            upcoming = Array.isArray(parsed.upcoming)
              ? parsed.upcoming.slice(0, 3).map((u: any, i: number) => ({
                  rank: i + 1,
                  name: String(u.name || '').trim(),
                  category: 'upcoming',
                  title: String(u.title || '').trim(),
                  whyNow: String(u.whyNow || '').trim(),
                  facts: Array.isArray(u.facts) ? u.facts.slice(0, 3).map(String) : [],
                  hookLine: String(u.hookLine || '').trim(),
                  shortsIdea: String(u.shortsIdea || '').trim(),
                  tags: Array.isArray(u.tags) ? u.tags.slice(0, 4).map((t: any) => String(t).replace(/^#/, '')) : ['내일예고', '선점'],
                  viralityScore: Number(u.viralityScore) || 93,
                  scheduledDate: String(u.scheduledDate || `내일(${tomorrowKst.slice(5).replace('-', '/')})`),
                }))
              : [];
            usedAi = true;
            break;
          }
        } catch {
          // try next model
        }
      }
    } catch {
      // fall through to RSS signal builder
    }
  }

  if (items.length === 0) {
    const rssToday = buildSignalFallbackFigures(liveSignals, '24h', 'all').slice(0, 6);
    items = rssToday.map((f: any, idx: number) => ({
      rank: idx + 1,
      name: String(f.name || `이슈 ${idx + 1}`),
      category: String(f.category || 'viral'),
      title: String(f.title || ''),
      whyNow: String(f.buzzSummary || ''),
      facts: [String(f.controversyOrIssue || ''), String(f.suggestedAngle || '')].filter(Boolean),
      hookLine: String(f.hookLine || ''),
      shortsIdea: String(f.suggestedAngle || ''),
      tags: Array.isArray(f.tags) ? f.tags : ['오늘화제', '실시간'],
      viralityScore: Number(f.viralityScore) || 95 - idx,
    }));

    const rssUp = buildSignalFallbackFigures(liveSignals, '24h', 'upcoming').slice(0, 2);
    upcoming = rssUp.map((u: any, idx: number) => ({
      rank: idx + 1,
      name: String(u.name || `예정 ${idx + 1}`),
      category: 'upcoming',
      title: String(u.title || ''),
      whyNow: String(u.buzzSummary || ''),
      facts: [String(u.controversyOrIssue || '')].filter(Boolean),
      hookLine: String(u.hookLine || ''),
      shortsIdea: String(u.suggestedAngle || ''),
      tags: ['내일예고', '선점추천'],
      viralityScore: 93 - idx,
      scheduledDate: `내일(${tomorrowKst.slice(5).replace('-', '/')})`,
    }));
  }

  const { subject, previewText } = buildSubjectAndPreview(items, upcoming, dateKst, aiSubject, aiPreviewText);
  const issue: NewsletterIssue = {
    dateKst,
    tomorrowKst,
    subject,
    previewText,
    intro,
    revisitNote,
    generatedAt: new Date().toISOString(),
    usedAi,
    items,
    upcoming,
  };

  saveDiskIssue(issue);
  await persistNewsletterIssueToDb(issue);

  return issue;
}

export async function buildDailyMorningIssue(opt?: {
  forceRefresh?: boolean;
  geminiKey?: string;
}): Promise<NewsletterIssue> {
  const dateKst = getKstTodayString();
  const tomorrowKst = getKstTomorrowString();

  if (!opt?.forceRefresh) {
    const cached = loadDiskIssue(dateKst);
    if (cached && cached.items.length > 0) {
      return cached;
    }
    const sb = getSupabaseAdminClient();
    if (sb) {
      try {
        const { data, error } = await sb
          .from('newsletter_issues')
          .select('*')
          .eq('issue_date', dateKst)
          .maybeSingle();
        if (!error && data && Array.isArray(data.items_json) && data.items_json.length > 0) {
          const fromDb = hydrateIssueDefaults({
            dateKst,
            tomorrowKst,
            subject: data.subject,
            previewText: data.preview_text,
            intro: data.summary,
            revisitNote: data.revisit_note,
            generatedAt: data.created_at || new Date().toISOString(),
            usedAi: true,
            items: data.items_json,
            upcoming: Array.isArray(data.upcoming_json) ? data.upcoming_json : [],
          });
          saveDiskIssue(fromDb);
          return fromDb;
        }
      } catch {
        // ignore missing table
      }
    }
  }

  // Deduplicate concurrent builds for the same day/refresh key
  const buildKey = `${dateKst}:${opt?.forceRefresh ? 'force' : 'normal'}`;
  const existingPromise = inFlightIssueBuilds.get(buildKey);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = generateDailyMorningIssueInternal(dateKst, tomorrowKst, { geminiKey: opt?.geminiKey }).finally(() => {
    inFlightIssueBuilds.delete(buildKey);
  });
  inFlightIssueBuilds.set(buildKey, promise);
  return promise;
}

function getCategoryLabelKo(cat: string): string {
  return CATEGORY_LABELS_KO[String(cat || '').toLowerCase()] || '화제';
}

export function renderNewsletterEmailHtml(issue: NewsletterIssue, recipientEmail?: string): string {
  const hydrated = hydrateIssueDefaults(issue);
  const appUrl = getAppBaseUrl();
  const unsubUrl = recipientEmail
    ? `${appUrl}/api/newsletter/preview?unsubscribe=${encodeURIComponent(recipientEmail)}`
    : `${appUrl}/?open=newsletter`;
  const mmdd = hydrated.dateKst.slice(5).replace('-', '/');

  const lead = hydrated.items[0];
  const restItems = hydrated.items.slice(1);
  const studioRadarUrl = buildStudioDeepLink(appUrl, {
    dateKst: hydrated.dateKst,
    placement: 'footer_radar',
  });
  const manageUrl = buildStudioDeepLink(appUrl, {
    dateKst: hydrated.dateKst,
    action: 'newsletter',
    placement: 'footer_manage',
  });

  const leadShortsUrl = lead
    ? buildStudioDeepLink(appUrl, {
        dateKst: hydrated.dateKst,
        figureName: lead.name,
        action: 'shorts',
        placement: 'hero_pick',
      })
    : studioRadarUrl;
  const leadCarouselUrl = lead
    ? buildStudioDeepLink(appUrl, {
        dateKst: hydrated.dateKst,
        figureName: lead.name,
        action: 'carousel',
        placement: 'hero_carousel',
      })
    : studioRadarUrl;

  const leadHtml = lead
    ? `
      <tr>
        <td style="padding:0 28px 24px 28px;" class="px-sm">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid #e9e9e7;border-radius:14px;">
            <tr>
              <td style="padding:22px 22px 20px 22px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="font-size:12px;font-weight:700;color:#4338ca;letter-spacing:0.02em;padding-bottom:8px;">
                      오늘 1순위 추천 &middot; ${escapeHtmlText(getCategoryLabelKo(lead.category))}
                    </td>
                    <td align="right" style="font-size:12px;font-weight:700;color:#b91c1c;padding-bottom:8px;white-space:nowrap;">
                      화제성 ${lead.viralityScore}점
                    </td>
                  </tr>
                </table>
                <h2 style="margin:0 0 8px 0;font-size:20px;line-height:1.35;font-weight:800;color:#191919;letter-spacing:-0.02em;">
                  ${escapeHtmlText(lead.name)}: ${escapeHtmlText(lead.title)}
                </h2>
                <p style="margin:0 0 14px 0;font-size:14px;line-height:1.65;color:#37352f;">
                  ${escapeHtmlText(lead.whyNow)}
                </p>
                ${
                  lead.facts.length > 0
                    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px 0;">
                        ${lead.facts
                          .slice(0, 3)
                          .map(
                            (f) => `
                          <tr>
                            <td width="14" valign="top" style="font-size:13px;line-height:1.6;color:#787774;padding-bottom:4px;">&bull;</td>
                            <td style="font-size:13px;line-height:1.6;color:#5c5a54;padding-bottom:4px;">${escapeHtmlText(f)}</td>
                          </tr>`
                          )
                          .join('')}
                       </table>`
                    : ''
                }
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#faf9f7;border:1px solid #ededeb;border-radius:10px;margin:0 0 18px 0;">
                  <tr>
                    <td style="padding:13px 15px;">
                      <div style="font-size:11px;font-weight:700;color:#787774;margin-bottom:4px;">첫 3초 훅</div>
                      <div style="font-size:14px;font-weight:700;line-height:1.5;color:#191919;">
                        &ldquo;${escapeHtmlText(lead.hookLine)}&rdquo;
                      </div>
                      ${
                        lead.shortsIdea
                          ? `<div style="font-size:12px;line-height:1.55;color:#5c5a54;margin-top:8px;padding-top:8px;border-top:1px solid #e9e9e7;">
                              <strong style="color:#37352f;">구성 앵글:</strong> ${escapeHtmlText(lead.shortsIdea)}
                             </div>`
                          : ''
                      }
                    </td>
                  </tr>
                </table>
                <!-- Primary Bulletproof CTA -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="left">
                      <a href="${escapeHtmlText(leadShortsUrl)}" style="display:inline-block;background:#191919;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;line-height:1.2;padding:13px 22px;border-radius:10px;mso-padding-alt:0;">
                        ${escapeHtmlText(lead.name)} 3초 훅으로 대본 바로 열기
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding-top:10px;font-size:12px;color:#787774;">
                      인스타·블로그용이라면
                      <a href="${escapeHtmlText(leadCarouselUrl)}" style="color:#4338ca;font-weight:600;text-decoration:underline;">캐러셀 카드로 바로 열기 &rarr;</a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    : '';

  const restRowsHtml =
    restItems.length > 0
      ? `
      <tr>
        <td style="padding:0 28px 24px 28px;" class="px-sm">
          <div style="font-size:13px;font-weight:700;color:#191919;margin:0 0 10px 2px;">
            함께 급상승한 ${restItems.length}명 한눈에 보기
          </div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid #e9e9e7;border-radius:14px;">
            ${restItems
              .map((it, idx) => {
                const shortsHref = buildStudioDeepLink(appUrl, {
                  dateKst: hydrated.dateKst,
                  figureName: it.name,
                  action: 'shorts',
                  placement: `rank_${it.rank}_shorts`,
                });
                const carouselHref = buildStudioDeepLink(appUrl, {
                  dateKst: hydrated.dateKst,
                  figureName: it.name,
                  action: 'carousel',
                  placement: `rank_${it.rank}_carousel`,
                });
                const borderTop = idx > 0 ? 'border-top:1px solid #ededeb;' : '';
                return `
                <tr>
                  <td style="padding:16px 20px;${borderTop}">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="font-size:15px;font-weight:700;color:#191919;line-height:1.4;">
                          <span style="color:#787774;font-size:12px;font-weight:700;margin-right:6px;">#${it.rank}</span>${escapeHtmlText(it.name)}
                          <span style="font-size:11px;font-weight:600;color:#5c5a54;background:#f1f1ef;padding:2px 7px;border-radius:6px;margin-left:6px;">${escapeHtmlText(getCategoryLabelKo(it.category))}</span>
                        </td>
                        <td align="right" style="font-size:12px;font-weight:700;color:#787774;white-space:nowrap;">
                          ${it.viralityScore}점
                        </td>
                      </tr>
                    </table>
                    <div style="font-size:13px;font-weight:600;color:#37352f;margin:5px 0 4px 0;line-height:1.45;">
                      ${escapeHtmlText(it.title)}
                    </div>
                    <div style="font-size:13px;color:#5c5a54;line-height:1.55;margin:0 0 8px 0;">
                      ${escapeHtmlText(it.whyNow)}
                    </div>
                    <div style="font-size:12px;color:#191919;background:#faf9f7;border-radius:8px;padding:8px 11px;line-height:1.5;margin:0 0 8px 0;">
                      <span style="color:#787774;font-weight:700;">3초 훅:</span> &ldquo;${escapeHtmlText(it.hookLine)}&rdquo;
                    </div>
                    <div style="font-size:12px;line-height:1.4;">
                      <a href="${escapeHtmlText(shortsHref)}" style="color:#4338ca;font-weight:700;text-decoration:none;margin-right:14px;">쇼츠 대본 열기 &rarr;</a>
                      <a href="${escapeHtmlText(carouselHref)}" style="color:#5c5a54;font-weight:600;text-decoration:none;">캐러셀로 열기 &rarr;</a>
                    </div>
                  </td>
                </tr>`;
              })
              .join('')}
          </table>
        </td>
      </tr>`
      : '';

  const upcomingHtml =
    hydrated.upcoming.length > 0
      ? `
      <tr>
        <td style="padding:0 28px 24px 28px;" class="px-sm">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:14px;">
            <tr>
              <td style="padding:18px 20px;">
                <div style="font-size:12px;font-weight:700;color:#5b21b6;margin-bottom:10px;">
                  내일(${escapeHtmlText(hydrated.tomorrowKst.slice(5).replace('-', '/'))}) 먼저 올리면 검색량 선점
                </div>
                ${hydrated.upcoming
                  .map((u, idx) => {
                    const upHref = buildStudioDeepLink(appUrl, {
                      dateKst: hydrated.dateKst,
                      figureName: u.name,
                      action: 'shorts',
                      placement: `upcoming_${u.rank}`,
                    });
                    const divider = idx > 0 ? 'padding-top:12px;margin-top:12px;border-top:1px solid #e9d5ff;' : '';
                    return `
                    <div style="${divider}">
                      <div style="font-size:14px;font-weight:700;color:#191919;line-height:1.4;">
                        ${escapeHtmlText(u.name)}
                        <span style="font-size:11px;font-weight:600;color:#5b21b6;background:#ede9fe;padding:2px 7px;border-radius:6px;margin-left:6px;">${escapeHtmlText(u.scheduledDate || '내일 예정')}</span>
                      </div>
                      <div style="font-size:13px;color:#37352f;margin:4px 0;line-height:1.5;">
                        ${escapeHtmlText(u.title)}
                      </div>
                      <div style="font-size:12px;color:#5b21b6;line-height:1.5;margin-bottom:6px;">
                        선점 훅: &ldquo;${escapeHtmlText(u.hookLine)}&rdquo;
                      </div>
                      <a href="${escapeHtmlText(upHref)}" style="font-size:12px;font-weight:700;color:#4338ca;text-decoration:none;">
                        선점 초안 미리 열기 &rarr;
                      </a>
                    </div>`;
                  })
                  .join('')}
              </td>
            </tr>
          </table>
        </td>
      </tr>`
      : '';

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${escapeHtmlText(hydrated.subject)}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .container { width: 100% !important; }
      .px-sm { padding-left: 16px !important; padding-right: 16px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#faf9f7;-webkit-font-smoothing:antialiased;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Segoe UI',Roboto,'Noto Sans KR',sans-serif;color:#191919;">
  <!-- Hidden Inbox Preview Text (Preheader) -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#faf9f7;mso-hide:all;">
    ${escapeHtmlText(hydrated.previewText)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#faf9f7;">
    <tr>
      <td align="center" style="padding:24px 12px 36px 12px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="container" style="width:600px;max-width:600px;">
          <!-- Masthead -->
          <tr>
            <td style="padding:4px 28px 18px 28px;" class="px-sm">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="font-size:13px;font-weight:800;letter-spacing:0.04em;color:#191919;">
                    UNTOLD 모닝 브리핑
                  </td>
                  <td align="right" style="font-size:12px;font-weight:600;color:#787774;">
                    ${escapeHtmlText(mmdd)} 오전 07:00 KST
                  </td>
                </tr>
              </table>
              <h1 style="margin:12px 0 8px 0;font-size:22px;line-height:1.35;font-weight:800;color:#191919;letter-spacing:-0.02em;">
                오늘 바로 대본으로 옮길 화제 인물 ${hydrated.items.length}명
              </h1>
              <p style="margin:0;font-size:14px;line-height:1.65;color:#5c5a54;">
                ${escapeHtmlText(hydrated.intro)}
              </p>
            </td>
          </tr>

          <!-- #1 Spotlight Pick + Primary CTA -->
          ${leadHtml}

          <!-- #2-#6 Quick Scan -->
          ${restRowsHtml}

          <!-- Tomorrow Pre-Emptive Radar -->
          ${upcomingHtml}

          <!-- Re-visit Habit Loop -->
          <tr>
            <td style="padding:0 28px 20px 28px;" class="px-sm">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid #e9e9e7;border-radius:14px;">
                <tr>
                  <td style="padding:18px 20px;">
                    <div style="font-size:13px;font-weight:700;color:#191919;margin-bottom:6px;">
                      오늘 오전 7시 제작 루틴
                    </div>
                    <p style="margin:0 0 12px 0;font-size:13px;line-height:1.6;color:#5c5a54;">
                      ${escapeHtmlText(hydrated.revisitNote)}
                    </p>
                    <a href="${escapeHtmlText(studioRadarUrl)}" style="font-size:13px;font-weight:700;color:#4338ca;text-decoration:none;">
                      실시간 트렌드 레이더에서 전체 순위 보기 &rarr;
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="padding:8px 28px 0 28px;font-size:11px;line-height:1.7;color:#787774;" class="px-sm">
              매일 오전 7시(KST) Untold AutoShorts 뉴스레터 구독자에게 발송됩니다.<br />
              <a href="${escapeHtmlText(studioRadarUrl)}" style="color:#5c5a54;text-decoration:underline;">스튜디오 열기</a>
              &nbsp;&middot;&nbsp;
              <a href="${escapeHtmlText(manageUrl)}" style="color:#5c5a54;text-decoration:underline;">구독 설정</a>
              &nbsp;&middot;&nbsp;
              <a href="${escapeHtmlText(unsubUrl)}" style="color:#5c5a54;text-decoration:underline;">수신 거부(1클릭 해지)</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderNewsletterEmailText(issue: NewsletterIssue, recipientEmail?: string): string {
  const hydrated = hydrateIssueDefaults(issue);
  const appUrl = getAppBaseUrl();
  const unsubUrl = recipientEmail
    ? `${appUrl}/api/newsletter/preview?unsubscribe=${encodeURIComponent(recipientEmail)}`
    : `${appUrl}/?open=newsletter`;

  const lines: string[] = [
    `UNTOLD 모닝 브리핑 (${hydrated.dateKst} 07:00 KST)`,
    hydrated.subject,
    '',
    hydrated.intro,
    '',
  ];

  hydrated.items.forEach((it) => {
    const deepLink = buildStudioDeepLink(appUrl, {
      dateKst: hydrated.dateKst,
      figureName: it.name,
      action: 'shorts',
      placement: it.rank === 1 ? 'text_hero_pick' : `text_rank_${it.rank}`,
    });
    lines.push(`${it.rank === 1 ? '[오늘 1순위] ' : ''}#${it.rank} ${it.name}: ${it.title} (${it.viralityScore}점)`);
    lines.push(`- 왜 지금: ${it.whyNow}`);
    lines.push(`- 첫 3초 훅: "${it.hookLine}"`);
    if (it.shortsIdea) lines.push(`- 쇼츠 앵글: ${it.shortsIdea}`);
    lines.push(`- 대본 바로 열기: ${deepLink}`);
    lines.push('');
  });

  if (hydrated.upcoming.length > 0) {
    lines.push(`[내일(${hydrated.tomorrowKst}) 선점 추천]`);
    hydrated.upcoming.forEach((u) => {
      const upLink = buildStudioDeepLink(appUrl, {
        dateKst: hydrated.dateKst,
        figureName: u.name,
        action: 'shorts',
        placement: `text_upcoming_${u.rank}`,
      });
      lines.push(`- ${u.name} (${u.scheduledDate || '내일'}): ${u.title}`);
      lines.push(`  훅: "${u.hookLine}"`);
      lines.push(`  선점 초안 열기: ${upLink}`);
    });
    lines.push('');
  }

  lines.push(hydrated.revisitNote);
  lines.push(`스튜디오 전체 보기: ${buildStudioDeepLink(appUrl, { dateKst: hydrated.dateKst, placement: 'text_footer_radar' })}`);
  lines.push(`수신 거부: ${unsubUrl}`);
  return lines.join('\n');
}

function inferSmtpFromEmail(email: string, hostOverride?: string, portOverride?: number) {
  if (hostOverride) {
    const port = portOverride || 587;
    return { host: hostOverride, port, secure: port === 465 };
  }
  const lower = email.toLowerCase();
  if (lower.endsWith('@naver.com')) {
    return { host: 'smtp.naver.com', port: 465, secure: true };
  }
  if (lower.endsWith('@daum.net') || lower.endsWith('@hanmail.net') || lower.endsWith('@kakao.com')) {
    return { host: 'smtp.daum.net', port: 465, secure: true };
  }
  return { host: 'smtp.gmail.com', port: 465, secure: true };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  maxRetries = 2
): Promise<Response> {
  let lastErr: any = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok || (res.status < 500 && res.status !== 429) || attempt === maxRetries) {
        return res;
      }
      const retryAfterSec = Number(res.headers.get('Retry-After'));
      const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec >= 0
        ? Math.min(retryAfterSec * 1000, 3000)
        : 400 * (attempt + 1);
      await sleep(waitMs);
    } catch (err: any) {
      lastErr = err;
      if (attempt === maxRetries) throw err;
      await sleep(400 * (attempt + 1));
    }
  }
  throw lastErr || new Error('Network request failed');
}

export async function sendNewsletterEmail(
  to: string,
  issue: NewsletterIssue,
  opt?: { idempotencySalt?: string }
): Promise<{ ok: boolean; configured: boolean; provider: 'resend' | 'brevo' | 'smtp' | 'none'; error?: string }> {
  const cfg = getEnvMailConfig();
  const hydrated = hydrateIssueDefaults(issue);
  const appUrl = getAppBaseUrl();
  const unsubUrl = `${appUrl}/api/newsletter/preview?unsubscribe=${encodeURIComponent(to)}`;
  const html = renderNewsletterEmailHtml(hydrated, to);
  const text = renderNewsletterEmailText(hydrated, to);

  if (cfg.resendKey) {
    const from = cfg.fromEmail || 'Untold 모닝 브리핑 <onboarding@resend.dev>';
    const recipientHash = crypto.createHash('sha256').update(normalizeEmail(to)).digest('hex').slice(0, 16);
    const idempotencyKey = opt?.idempotencySalt
      ? `untold-${hydrated.dateKst}-${recipientHash}-${opt.idempotencySalt}`
      : `untold-daily-${hydrated.dateKst}-${recipientHash}`;

    const payload: Record<string, any> = {
      from,
      to: [to],
      subject: hydrated.subject,
      html,
      text,
      headers: {
        'List-Unsubscribe': `<${unsubUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
      tags: [
        { name: 'campaign', value: 'daily-briefing' },
        { name: 'issue_date', value: hydrated.dateKst },
      ],
    };
    if (cfg.replyTo && isValidEmail(cfg.replyTo)) {
      payload.reply_to = cfg.replyTo;
    }

    try {
      const r = await fetchWithRetry('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.resendKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });
      if (!r.ok) {
        const errBody = await r.text().catch(() => '');
        const hint = /only send testing emails to your own email/i.test(errBody)
          ? ' (Resend 도메인 인증 완료 또는 운영자 본인 메일 테스트 시 정상 발송됩니다.)'
          : '';
        return {
          ok: false,
          configured: true,
          provider: 'resend',
          error: `Resend 오류 (${r.status})${hint}: ${errBody.slice(0, 160)}`,
        };
      }
      return { ok: true, configured: true, provider: 'resend' };
    } catch (err: any) {
      return {
        ok: false,
        configured: true,
        provider: 'resend',
        error: `Resend 요청 시간 초과 또는 네트워크 오류: ${String(err?.message || err).slice(0, 140)}`,
      };
    }
  }

  if (cfg.brevoKey) {
    const senderEmail = cfg.fromEmail || 'noreply@untold-dashboard.vercel.app';
    try {
      const r = await fetchWithRetry('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': cfg.brevoKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'Untold 모닝 브리핑', email: senderEmail },
          to: [{ email: to }],
          subject: hydrated.subject,
          htmlContent: html,
          textContent: text,
          headers: {
            'List-Unsubscribe': `<${unsubUrl}>`,
          },
        }),
      });
      if (!r.ok) {
        const errBody = await r.text().catch(() => '');
        return { ok: false, configured: true, provider: 'brevo', error: `Brevo 오류 (${r.status}): ${errBody.slice(0, 160)}` };
      }
      return { ok: true, configured: true, provider: 'brevo' };
    } catch (err: any) {
      return {
        ok: false,
        configured: true,
        provider: 'brevo',
        error: `Brevo 네트워크 오류: ${String(err?.message || err).slice(0, 140)}`,
      };
    }
  }

  if (cfg.smtpUser && cfg.smtpPass) {
    const smtp = inferSmtpFromEmail(cfg.smtpUser, cfg.smtpHost, cfg.smtpPort);
    const isGmail = /@gmail\.com$|@googlemail\.com$/i.test(cfg.smtpUser);
    const normalizedPass = isGmail ? cfg.smtpPass.replace(/\s+/g, '') : cfg.smtpPass;
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: {
        user: cfg.smtpUser,
        pass: normalizedPass,
      },
    });
    try {
      await transporter.sendMail({
        from: `"Untold 모닝 브리핑" <${cfg.smtpUser}>`,
        to,
        ...(cfg.replyTo && isValidEmail(cfg.replyTo) ? { replyTo: cfg.replyTo } : {}),
        subject: hydrated.subject,
        text,
        html,
        headers: {
          'List-Unsubscribe': `<${unsubUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      });
      return { ok: true, configured: true, provider: 'smtp' };
    } catch (err: any) {
      const msg = String(err?.message || err);
      const hint = /auth|535|invalid|login|username/i.test(msg)
        ? ' (네이버 메일은 해외 로그인 차단 해제 및 POP3/SMTP 허용, Gmail은 2단계 인증 앱 비밀번호를 확인해 주세요.)'
        : '';
      return {
        ok: false,
        configured: true,
        provider: 'smtp',
        error: `SMTP 발송 실패${hint}: ${msg.slice(0, 160)}`,
      };
    } finally {
      transporter.close();
    }
  }

  return {
    ok: false,
    configured: false,
    provider: 'none',
    error:
      '구독 목록에 등록되었습니다. 실제 메일 발송은 서버 환경변수(RESEND_API_KEY + NEWSLETTER_FROM_EMAIL 또는 SMTP_USER · SMTP_PASS)를 설정하면 매일 오전 7시에 자동 작동합니다.',
  };
}

export async function runDailyNewsletterCron(opt?: { forceResendSameDay?: boolean }): Promise<{
  ok: boolean;
  dateKst: string;
  totalActive: number;
  sent: number;
  skipped: number;
  failed: number;
  failures?: Array<{ email: string; error: string }>;
  deliveryConfigured: boolean;
  message: string;
}> {
  const issue = await buildDailyMorningIssue({ forceRefresh: true });
  const subs = await listActiveSubscribers();
  const status = await getNewsletterStatus();

  if (!status.emailConfigured) {
    return {
      ok: true,
      dateKst: issue.dateKst,
      totalActive: subs.length,
      sent: 0,
      skipped: subs.length,
      failed: 0,
      deliveryConfigured: false,
      message: `오늘(${issue.dateKst}) 07:00 브리핑은 생성되었으나, 메일 발송 연동(Resend 또는 SMTP)이 아직 설정되지 않아 대기 중입니다.`,
    };
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const failures: Array<{ email: string; error: string }> = [];
  const shouldPace = status.emailProvider === 'resend' && subs.length > 1;
  const salt = opt?.forceResendSameDay ? String(Date.now()) : undefined;

  for (let i = 0; i < subs.length; i++) {
    const sub = subs[i];
    if (!opt?.forceResendSameDay && isAlreadySentToday(sub.lastSentKst, issue.dateKst)) {
      skipped += 1;
      continue;
    }
    const res = await sendNewsletterEmail(sub.email, issue, salt ? { idempotencySalt: salt } : undefined);
    if (res.ok) {
      sent += 1;
      await markSubscriberSent(sub.email, issue.dateKst);
    } else {
      failed += 1;
      if (failures.length < 10) {
        failures.push({ email: sub.email, error: res.error || 'Unknown delivery error' });
      }
    }
    if (shouldPace && i < subs.length - 1) {
      await sleep(550);
    }
  }

  if (sent > 0) {
    await persistNewsletterIssueToDb(issue, sent);
  }

  return {
    ok: failed === 0,
    dateKst: issue.dateKst,
    totalActive: subs.length,
    sent,
    skipped,
    failed,
    ...(failures.length > 0 ? { failures } : {}),
    deliveryConfigured: true,
    message: `${issue.dateKst} 오전 7시 브리핑 발송 완료: 성공 ${sent}명, 건너뜀 ${skipped}명, 실패 ${failed}명`,
  };
}
