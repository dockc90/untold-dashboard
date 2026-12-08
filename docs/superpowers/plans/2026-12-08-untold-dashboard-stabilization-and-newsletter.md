# Untold Dashboard Stabilization, Newsletter Upgrade & UI Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate silent runtime/data-loss failures across Express (`server.ts`), Supabase sync, and Resend/SMTP email delivery; lift newsletter open/click/re-visit rates with a high-craft Resend HTML template and deep-linked creator workflow; and distill/polish the dashboard UI in Operate mode.

**Architecture:** `untold-dashboard` runs a Vite + React SPA paired with an Express local server (`server.ts`) and a Vercel Next.js API service (`nextjs-project/app/api/**`), both sharing `nextjs-project/lib/newsletterService.ts` and Supabase (`untold_projects`, `shorts_projects`, `newsletter_subscribers`, `newsletter_issues`). All newsletter rendering, copy rules, Resend delivery hardening, and Supabase fallback logic stay centralized in `nextjs-project/lib/newsletterService.ts` and shared helpers, while both Express and Next.js route handlers enforce identical auth, validation, escaping, and error semantics.

**Tech Stack:** TypeScript, Express 4, React 19, Vite 6, Tailwind CSS 4, Next.js 15 App Router, Supabase JS v2, Resend HTTP API, Nodemailer, Node native `node:test` via `tsx --test`.

**Spec:** User request `⑤ untold-dashboard` — (1) `marketing-skills` (`emails`, `copywriting`) newsletter subject, preview text, body hierarchy, re-visit CTA copy, and Resend template quality upgrade; (2) `superpowers:writing-plans` failure-mode audit and stabilization of Express server, Supabase integration, and email sending; (3) `impeccable` Operate-mode dashboard UI cleanup (`distill` + `polish` + `harden`).

## Global Constraints

- Preserve existing API routes and response keys (`/api/newsletter/preview`, `/api/newsletter/subscribe`, `/api/newsletter/send-test`, `/api/newsletter/cron`, `/api/projects`, `/api/youtube/proxy`, `/api/tts`) for backwards compatibility with deployed clients.
- Never print, log, or commit secret values from `.env` or `.env.local` (report key names only).
- All newsletter copy and Gemini generation prompts must obey `marketing-skills` (`emails` + `copywriting`) No AI Tells rules: no contrast reveals ("단순한 X가 아니라 Y"), no negation lists, no em-dashes in subject or preview text, no fake `Re:`/`Fwd:` bait, no stock openers, no exclamation-mark hype in body copy, one primary CTA per email, concrete figures/numbers first.
- All Resend email HTML must use table-based responsive layout (`max-width: 600px`), hidden preheader (`previewText`), dark-mode safe metadata, RFC 8058 `List-Unsubscribe` / `List-Unsubscribe-Post` headers, `Idempotency-Key`, fetch timeout + transient retry, and UTM + figure deep links (`/?figure=...&action=shorts|carousel`).
- UI polish operates in Impeccable **Operate** mode: preserve the incumbent warm Notion-light palette (`#FBFBFA`, `#FFFFFF`, `#F1F1EF`, `#191919`, `#37352F`, `#23272A`, `#4338CA` accent), remove eyebrow kickers above headings, remove nested-card duplication, fix keyboard/focus/a11y regressions, and verify via `impeccable.cmd shot` and `impeccable.cmd detect --json --changed`.
- Windows PowerShell compatibility: use `os.tmpdir()` instead of hardcoded `/tmp`, and run Node tooling with `npm.cmd` / `npx.cmd`.

## Review Focus

1. **Missing `.env.local` in Express local runtime**: `server.ts` previously only called `dotenv.config()`, leaving Supabase, Resend, ElevenLabs, and YouTube keys in `.env.local` unloaded. Expected: Express loads `.env` then `.env.local` (with `override: true`) before initializing Supabase/AI clients and exposes non-secret readiness via `/api/health`.
2. **Silent Supabase upsert failures due to missing `full_script` column in `untold_projects`**: `supabase/schema.sql` omitted `full_script` while `server.ts`, `nextjs-project/app/api/projects/route.ts`, and `src/lib/supabase.ts` sent `full_script` without checking `{ error }`. Expected: schema adds `full_script` + newsletter RLS/indexes, and every server/client upsert inspects `{ error }` and automatically falls back to minimal columns on `PGRST204`/`42703` instead of losing data silently.
3. **Unauthenticated `/api/newsletter/cron` + unescaped HTML in unsubscribe + non-deterministic `toValidUUID` on DELETE**: Express cron accepted unauthenticated requests, unsubscribe interpolated raw `email` into HTML, and Next.js `projects/route.ts` generated timestamp-dependent UUIDs so deletes missed `shorts_projects`. Expected: timing-safe `CRON_SECRET` enforcement in both Express and Next.js, escaped HTML unsubscribe page with re-subscribe link, and deterministic `toValidUUID`.
4. **Resend rate-limit, timeout, duplicate-send, and deliverability risks in cron**: Bare `fetch` without timeout/retry, no `Idempotency-Key`, no `List-Unsubscribe` headers, naive `lastSentKst === dateKst` date-string check (breaks on `YYYY-MM-DDT00:00:00Z`), and `sent_count` never updated. Expected: 12s timeout + 429/5xx backoff retry, `Idempotency-Key`, RFC 8058 unsubscribe headers, normalized `YYYY-MM-DD` date comparison, paced cron loop, and `sent_count` persistence.
5. **YouTube proxy SSRF / path-traversal & Express 100 KB JSON body cap**: `POST /api/youtube/proxy` allowed `//evil.com` or `../` in `path`, and default `express.json()` rejected >100 KB base64 photo payloads with HTML errors. Expected: strict YouTube endpoint allowlist, `15mb` JSON limit, and structured JSON error middleware.

---

## File Structure

- Create: `tests/newsletterService.test.ts` — Unit tests for newsletter subject/preview generation, No-AI-Tells constraints, Resend payload/headers/retry/timeout, HTML & text rendering, deep-link URLs, date normalization, and cron pacing/dedup.
- Create: `tests/serverAndSupabase.test.ts` — Unit tests for `toValidUUID` determinism, YouTube proxy path allowlist, `CRON_SECRET` timing-safe check, HTML escaping on unsubscribe, and Supabase `untold_projects` fallback helper.
- Modify: `supabase/schema.sql` & `src/data/rawSqlSchema.ts` — Add `full_script` column migration (`ADD COLUMN IF NOT EXISTS`), newsletter tables, RLS policies, and performance indexes.
- Modify: `nextjs-project/lib/supabase.ts` — Export `isSupabaseAdminConfigured()`, normalize URL safely, keep singleton clients.
- Modify: `nextjs-project/lib/newsletterService.ts` — Singleton Supabase client cache, `previewText` + `revisitPrompt` + `leadAngle` fields, marketing-grade subject/preview/body copy & Gemini prompt, table-based Resend HTML template with deep links + UTMs, `Idempotency-Key` + `List-Unsubscribe` + timeout/retry, cron pacing + `sent_count` persistence + normalized `lastSentKst` comparison, escaped unsubscribe HTML renderer helper, and in-flight issue build deduplication.
- Modify: `nextjs-project/app/api/newsletter/{cron,preview,send-test}/route.ts` — Timing-safe `CRON_SECRET` check, escaped unsubscribe confirmation HTML, return `htmlPreview` on preview/send-test, accurate HTTP status handling.
- Modify: `nextjs-project/app/api/projects/route.ts` — Use `os.tmpdir()`, deterministic `toValidUUID`, inspect `{ error }` on Supabase upserts/deletes with automatic `full_script` column fallback.
- Modify: `server.ts` — Load `.env` + `.env.local` (override), `express.json({ limit: '15mb' })` + JSON error middleware, normalized Supabase client + `full_script` fallback + `sync_code` parity with Next.js, timing-safe `CRON_SECRET` on `/api/newsletter/cron`, escaped unsubscribe HTML + `htmlPreview` on preview, strict `/api/youtube/proxy` path allowlist, `/api/health` readiness endpoint, remove hardcoded LAN IP.
- Modify: `src/lib/supabase.ts` — Inspect `{ error }` on `untold_projects` upsert and automatically retry without `full_script` on schema column error.
- Modify: `index.html` & `src/index.css` — `lang="ko"`, restore pinch-zoom accessibility, remove duplicate font imports, define design tokens, browser surface styling (`selection`, `caret`, `focus-visible`, `tabular-nums`), and mobile input font-size >= 16px where appropriate.
- Modify: `src/App.tsx` — Handle deep-link query params (`?figure=...&action=shorts|carousel`, `?open=newsletter`), distill 3 stacked top banners into 1 clean Operate workspace header, align footer/toasts with warm Notion surface tokens, pass `onOpenNewsletter` to `Header`.
- Modify: `src/components/Header.tsx` & `src/components/MobileBottomNav.tsx` — Unify restrained utility button toolbar, add direct `07:00 뉴스레터` access, remove decorative `NEW`/pulsing noise, add `aria-label` / `aria-current` / `focus-visible` states.
- Modify: `src/components/TrendRadar.tsx` — Compact paired channel + timeframe filter bar, collapsible channel-category lock, flatten nested card boxes (eliminate duplicated `buzzSummary` / `화제 이유` box), reduce badge clutter, replace emoji structural chrome with Lucide icons, improve keyboard accessibility.
- Modify: `src/components/NewsletterModal.tsx` — Add `카드 브리핑` / `이메일 미리보기` (desktop & mobile width preview of the actual Resend HTML) tabs, show Subject Line + char length + Preview Text, update Resend/SMTP status messaging, add `role="dialog"`, Escape/backdrop close, and clear focus states.

---

### Task 1: Backend Security, Supabase Sync & Helpers (TDD)

**Files:**
- Create: `nextjs-project/lib/serverSafety.ts`
- Create: `tests/serverAndSupabase.test.ts`
- Modify: `supabase/schema.sql`
- Modify: `src/data/rawSqlSchema.ts`
- Modify: `nextjs-project/lib/supabase.ts`
- Modify: `nextjs-project/app/api/projects/route.ts`
- Modify: `src/lib/supabase.ts`
- Modify: `server.ts`

**Interfaces:**
- Produces in `nextjs-project/lib/serverSafety.ts`:
  - `toValidUUID(id: string): string` (deterministic)
  - `isAllowedYouTubeApiPath(pathStr: string): boolean`
  - `verifyCronAuthorization(authHeader: string | null | undefined, secret: string | undefined): { authorized: boolean; reason?: string }`
  - `escapeHtmlText(input: string): string`
  - `normalizeSupabaseUrl(rawUrl: string): string`
  - `upsertUntoldProjectSafe(sb: SupabaseClient, row: { id: string; figure_name: string; category?: string; full_script?: string; data: any; updated_at: string }): Promise<{ ok: boolean; fallbackUsed?: boolean; error?: string }>`

- [ ] **Step 1: Write failing unit tests in `tests/serverAndSupabase.test.ts`**
  - Verify `toValidUUID('proj-123')` returns identical valid UUID across repeated calls and preserves existing UUIDs.
  - Verify `isAllowedYouTubeApiPath` accepts `/search`, `/videos`, `/channels`, `/commentThreads`, `/playlistItems` and rejects `//evil.com`, `/../foo`, `/search?x=1`, `http://evil`.
  - Verify `verifyCronAuthorization` passes when secret unset, passes on exact `Bearer <secret>`, rejects missing/wrong/length-mismatched tokens.
  - Verify `escapeHtmlText` escapes `& < > " '`.
  - Verify `upsertUntoldProjectSafe` retries without `full_script` when mock Supabase returns `{ error: { code: 'PGRST204', message: "Could not find the 'full_script' column" } }` and returns `{ ok: true, fallbackUsed: true }`.
- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx.cmd tsx --test tests/serverAndSupabase.test.ts`
  - Expected: FAIL (`Cannot find module '../nextjs-project/lib/serverSafety.ts'`).
- [ ] **Step 3: Implement `nextjs-project/lib/serverSafety.ts` and wire into `server.ts`, `nextjs-project/lib/supabase.ts`, `nextjs-project/app/api/projects/route.ts`, `src/lib/supabase.ts`, `supabase/schema.sql`, and `src/data/rawSqlSchema.ts`**
  - In `server.ts`: load `.env` then `.env.local` (`override: true`), increase JSON body limit to `15mb` with JSON error middleware, add `/api/health`, enforce `verifyCronAuthorization` on `/api/newsletter/cron`, enforce `isAllowedYouTubeApiPath` on `/api/youtube/proxy`, sync `sync_code` parity in `POST /api/projects`, use `upsertUntoldProjectSafe`, remove hardcoded LAN IP.
- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx.cmd tsx --test tests/serverAndSupabase.test.ts`
  - Expected: PASS (all cases green).

---

### Task 2: Marketing-Grade Newsletter Copy, Resend Template & Delivery Hardening (TDD)

**Files:**
- Create: `tests/newsletterService.test.ts`
- Modify: `nextjs-project/lib/newsletterService.ts`
- Modify: `nextjs-project/app/api/newsletter/cron/route.ts`
- Modify: `nextjs-project/app/api/newsletter/preview/route.ts`
- Modify: `nextjs-project/app/api/newsletter/send-test/route.ts`
- Modify: `server.ts` (newsletter routes)

**Interfaces:**
- Consumes: `escapeHtmlText`, `normalizeSupabaseUrl`, `verifyCronAuthorization` from `nextjs-project/lib/serverSafety.ts`
- Produces in `nextjs-project/lib/newsletterService.ts`:
  - `NewsletterIssue` extended with `previewText: string` and `revisitNote: string` (backwards compatible when reading older cached JSON)
  - `buildSubjectAndPreview(items, upcoming, dateKst): { subject: string; previewText: string }`
  - `buildStudioDeepLink(appUrl, opts): string` (UTM + `figure` + `action`)
  - `renderNewsletterEmailHtml(issue, recipientEmail?): string` (table-based Resend-grade template, hidden preheader, #1 spotlight + primary CTA, #2-#6 scannable links, tomorrow pre-emptive radar, re-visit loop card, 1-click unsubscribe)
  - `renderNewsletterEmailText(issue, recipientEmail?): string`
  - `renderUnsubscribeHtml(email, appUrl): string`
  - `sendNewsletterEmail(to, issue, opts?)` (Resend `Idempotency-Key`, `List-Unsubscribe`, `List-Unsubscribe-Post`, `tags`, optional `reply_to`, 12s timeout + 429/5xx backoff retry)
  - `runDailyNewsletterCron(opt?)` (normalized `YYYY-MM-DD` `lastSentKst` dedup, rate-limit pacing for Resend, `sent_count` update in `newsletter_issues`, per-failure summary)

- [ ] **Step 1: Write failing unit tests in `tests/newsletterService.test.ts`**
  - Verify `buildSubjectAndPreview` puts lead figure/trigger first (no `[Untold 오전 7시...]` bracket prefix), <= 52 chars, zero em-dashes (`—`), zero fake `Re:`/`Fwd:`, and `previewText` does not duplicate `subject`.
  - Verify `renderNewsletterEmailHtml` includes hidden preheader, table layout (`role="presentation"`), #1 spotlight primary CTA button with `utm_source=newsletter` and encoded `figure=...&action=shorts`, secondary links for items #2..#6, tomorrow's upcoming pick, subscriber re-visit block, and escaped unsubscribe URL.
  - Verify `renderUnsubscribeHtml` escapes malicious email characters (`<script>`).
  - Verify `sendNewsletterEmail` sends `Idempotency-Key`, `List-Unsubscribe`, `List-Unsubscribe-Post`, and `tags` to Resend API, and retries once on `429` before succeeding.
  - Verify `isAlreadySentToday('2026-12-08T00:00:00.000Z', '2026-12-08')` returns `true`.
- [ ] **Step 2: Run tests to verify failure**
  - Run: `npx.cmd tsx --test tests/newsletterService.test.ts`
  - Expected: FAIL (`buildSubjectAndPreview` not exported).
- [ ] **Step 3: Implement newsletter marketing upgrade + Resend delivery hardening in `nextjs-project/lib/newsletterService.ts` and update Next.js + Express newsletter routes**
- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx.cmd tsx --test tests/newsletterService.test.ts`
  - Expected: PASS (all cases green).

---

### Task 3: Impeccable Dashboard Polish, Deep-Link Wiring & NewsletterModal Upgrade

**Files:**
- Modify: `index.html`
- Modify: `src/index.css`
- Modify: `src/App.tsx`
- Modify: `src/components/Header.tsx`
- Modify: `src/components/MobileBottomNav.tsx`
- Modify: `src/components/TrendRadar.tsx`
- Modify: `src/components/NewsletterModal.tsx`

**Interfaces:**
- Consumes: `htmlPreview`, `issue.previewText`, `issue.revisitNote` from `/api/newsletter/preview` and `/api/newsletter/send-test`
- Produces: Deep-link query parameter support on `/` (`?figure=<name>&action=shorts|carousel`, `?open=newsletter`) that immediately opens the target figure or modal and clears stale query params safely.

- [ ] **Step 1: Fix HTML/CSS foundations (`index.html`, `src/index.css`)**
  - Set `<html lang="ko">`, remove zoom lock (`maximum-scale=1.0, user-scalable=no`), remove duplicate `@import` font loads in `src/index.css`, define CSS surface/ink tokens, selection/caret/focus-visible/tabular-nums polish, and fix mobile input font-size.
- [ ] **Step 2: Distill and polish `src/App.tsx`, `src/components/Header.tsx`, and `src/components/MobileBottomNav.tsx`**
  - Consolidate 3 stacked top banners into one crisp Operate workspace bar without eyebrow kickers.
  - Harmonize desktop/mobile header toolbar buttons (neutral utilitarian chrome + direct `07:00 뉴스레터` access + remove decorative `NEW`/pulsing dot + accessible `aria-label`/`aria-current`).
  - Wire `?figure=...&action=shorts|carousel` and `?open=newsletter` deep links in `App.tsx` so newsletter clicks land subscribers directly in their chosen figure's studio.
  - Harmonize footer and toast banners with warm Notion tokens.
- [ ] **Step 3: Distill and polish `src/components/TrendRadar.tsx`**
  - Pair Channel & Timeframe controls into a single balanced toolbar on desktop; make `내 채널 카테고리 고정` a collapsible progressive-disclosure bar; remove decorative emojis from filter chrome; flatten figure cards by removing the duplicated `화제 이유` nested box and reducing badge overflow.
- [ ] **Step 4: Upgrade `src/components/NewsletterModal.tsx`**
  - Add Subject Line (with mobile length indicator) + Preview Text display, `카드 브리핑` vs `Resend 이메일 미리보기` (desktop 600px / mobile 375px toggle using sandboxed `iframe srcDoc`), accurate Resend/SMTP status guidance, Escape/backdrop close, and `role="dialog"`.

---

### Task 4: Full Verification (Tests, Typecheck, Production Build, Rendered UI & Impeccable Detector)

- [ ] **Step 1: Run all automated unit tests**
  - Run: `npx.cmd tsx --test tests/serverAndSupabase.test.ts tests/newsletterService.test.ts`
  - Expected: 0 failures.
- [ ] **Step 2: Run TypeScript checks and production builds**
  - Run: `npm.cmd run lint`, `npm.cmd run build`, and `cd nextjs-project; npx.cmd tsc --noEmit`
  - Expected: exit code 0 across all checks.
- [ ] **Step 3: Start dev server, verify `/api/health` and `/api/newsletter/preview`, capture desktop & mobile rendered UI with `impeccable.cmd shot`, and run `impeccable.cmd detect --json --changed`**
  - Inspect rendered screenshots and detector findings; fix any real visual or structural defects before finishing.
