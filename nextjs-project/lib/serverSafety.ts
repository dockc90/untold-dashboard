import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

const ALLOWED_YOUTUBE_API_PATHS = new Set([
  '/search',
  '/videos',
  '/channels',
  '/commentThreads',
  '/playlistItems',
]);

/**
 * Deterministically maps any custom string project ID to a valid RFC-4122 v4 UUID.
 * Existing valid UUIDs are returned unchanged.
 */
export function toValidUUID(id: string): string {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(id)) return id;

  const hashHex = crypto.createHash('sha256').update(String(id || '')).digest('hex');
  const part1 = hashHex.slice(0, 8);
  const part2 = hashHex.slice(8, 12);
  const part3 = `4${hashHex.slice(13, 16)}`;
  const variantNibble = ((parseInt(hashHex[16], 16) & 0x3) | 0x8).toString(16);
  const part4 = `${variantNibble}${hashHex.slice(17, 20)}`;
  const part5 = hashHex.slice(20, 32);
  return `${part1}-${part2}-${part3}-${part4}-${part5}`;
}

/**
 * Restricts YouTube Data API v3 proxy paths to a safe explicit allowlist,
 * blocking SSRF, protocol-relative URLs (//evil.com), query injection, and path traversal.
 */
export function isAllowedYouTubeApiPath(pathStr: string): boolean {
  if (typeof pathStr !== 'string') return false;
  const trimmed = pathStr.trim();
  if (!trimmed || trimmed.includes('?') || trimmed.includes('#') || trimmed.includes('..')) {
    return false;
  }
  return ALLOWED_YOUTUBE_API_PATHS.has(trimmed);
}

/**
 * Timing-safe Bearer token check for cron endpoints.
 * When CRON_SECRET is unset/blank, local/unprotected mode is allowed.
 */
export function verifyCronAuthorization(
  authHeader: string | null | undefined,
  secret: string | undefined
): { authorized: boolean; reason?: string } {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret) {
    return { authorized: true };
  }
  const provided = String(authHeader || '').trim();
  const expected = `Bearer ${cleanSecret}`;
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (providedBuf.length !== expectedBuf.length) {
    return { authorized: false, reason: 'Unauthorized cron request' };
  }
  const matched = crypto.timingSafeEqual(providedBuf, expectedBuf);
  return matched ? { authorized: true } : { authorized: false, reason: 'Unauthorized cron request' };
}

export function escapeHtmlText(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeSupabaseUrl(rawUrl: string): string {
  return String(rawUrl || '')
    .trim()
    .replace(/\/rest\/v1\/?$/, '')
    .replace(/\/+$/, '');
}

export interface UntoldProjectUpsertRow {
  id: string;
  figure_name: string;
  category?: string;
  full_script?: string;
  data: any;
  updated_at: string;
}

function isMissingColumnError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    /column .* does not exist/i.test(msg) ||
    /could not find the ['"]?full_script['"]? column/i.test(msg)
  );
}

/**
 * Safely upserts into untold_projects while checking Supabase { error }.
 * Automatically retries without `full_script` if the remote table has not yet migrated that column.
 */
export async function upsertUntoldProjectSafe(
  sb: SupabaseClient,
  row: UntoldProjectUpsertRow
): Promise<{ ok: boolean; fallbackUsed?: boolean; error?: string }> {
  try {
    const { error } = await sb.from('untold_projects').upsert(row, { onConflict: 'id' });
    if (!error) {
      return { ok: true, fallbackUsed: false };
    }

    if ('full_script' in row && isMissingColumnError(error)) {
      const { full_script: _omit, ...minimalRow } = row;
      const { error: retryErr } = await sb.from('untold_projects').upsert(minimalRow, { onConflict: 'id' });
      if (!retryErr) {
        return { ok: true, fallbackUsed: true };
      }
      return { ok: false, fallbackUsed: true, error: retryErr.message || 'Supabase fallback upsert failed' };
    }

    return { ok: false, fallbackUsed: false, error: error.message || 'Supabase upsert failed' };
  } catch (err: any) {
    return { ok: false, fallbackUsed: false, error: err?.message || 'Unexpected Supabase error' };
  }
}
