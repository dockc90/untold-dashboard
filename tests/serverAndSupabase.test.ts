import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  toValidUUID,
  isAllowedYouTubeApiPath,
  verifyCronAuthorization,
  escapeHtmlText,
  normalizeSupabaseUrl,
  upsertUntoldProjectSafe,
} from '../nextjs-project/lib/serverSafety.ts';

describe('serverSafety helpers', () => {
  it('generates deterministic valid UUIDs and preserves existing UUIDs', () => {
    const existing = '123e4567-e89b-42d3-a456-426614174000';
    assert.equal(toValidUUID(existing), existing);

    const a = toValidUUID('proj-1733629000000');
    const b = toValidUUID('proj-1733629000000');
    assert.equal(a, b);
    assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

    const c = toValidUUID('proj-different-id');
    assert.notEqual(a, c);
  });

  it('allows only safe YouTube Data API v3 paths and blocks traversal/SSRF', () => {
    assert.equal(isAllowedYouTubeApiPath('/search'), true);
    assert.equal(isAllowedYouTubeApiPath('/videos'), true);
    assert.equal(isAllowedYouTubeApiPath('/channels'), true);
    assert.equal(isAllowedYouTubeApiPath('/commentThreads'), true);
    assert.equal(isAllowedYouTubeApiPath('/playlistItems'), true);

    assert.equal(isAllowedYouTubeApiPath('//evil.com/search'), false);
    assert.equal(isAllowedYouTubeApiPath('/../v2/search'), false);
    assert.equal(isAllowedYouTubeApiPath('/search?key=steal'), false);
    assert.equal(isAllowedYouTubeApiPath('https://evil.com/search'), false);
    assert.equal(isAllowedYouTubeApiPath('/unknown'), false);
    assert.equal(isAllowedYouTubeApiPath(''), false);
  });

  it('verifies CRON_SECRET with constant-time comparison', () => {
    assert.deepEqual(verifyCronAuthorization(null, undefined), { authorized: true });
    assert.deepEqual(verifyCronAuthorization(undefined, '   '), { authorized: true });
    assert.deepEqual(verifyCronAuthorization('Bearer my-secret-123', 'my-secret-123'), { authorized: true });

    const missing = verifyCronAuthorization(null, 'my-secret-123');
    assert.equal(missing.authorized, false);

    const wrong = verifyCronAuthorization('Bearer wrong-secret', 'my-secret-123');
    assert.equal(wrong.authorized, false);

    const differentLen = verifyCronAuthorization('Bearer short', 'my-secret-123');
    assert.equal(differentLen.authorized, false);
  });

  it('escapes all HTML special characters safely', () => {
    assert.equal(
      escapeHtmlText(`<script>alert("x&'y'")</script>`),
      '&lt;script&gt;alert(&quot;x&amp;&#39;y&#39;&quot;)&lt;/script&gt;'
    );
  });

  it('normalizes Supabase URLs by stripping /rest/v1 and trailing slashes', () => {
    assert.equal(
      normalizeSupabaseUrl('https://abc.supabase.co/rest/v1/'),
      'https://abc.supabase.co'
    );
    assert.equal(
      normalizeSupabaseUrl('  https://abc.supabase.co///  '),
      'https://abc.supabase.co'
    );
    assert.equal(normalizeSupabaseUrl(''), '');
  });

  it('retries untold_projects upsert without full_script when PGRST204 schema error occurs', async () => {
    const payloads: any[] = [];
    const mockSb: any = {
      from(table: string) {
        assert.equal(table, 'untold_projects');
        return {
          async upsert(payload: any) {
            payloads.push(payload);
            if ('full_script' in payload) {
              return {
                error: {
                  code: 'PGRST204',
                  message: "Could not find the 'full_script' column of 'untold_projects' in the schema cache",
                },
              };
            }
            return { error: null };
          },
        };
      },
    };

    const res = await upsertUntoldProjectSafe(mockSb, {
      id: 'proj-1',
      figure_name: '손흥민',
      category: 'sports',
      full_script: '대본 본문',
      data: { id: 'proj-1', figureName: '손흥민', scenes: [] },
      updated_at: '2026-12-08T00:00:00.000Z',
    });

    assert.equal(res.ok, true);
    assert.equal(res.fallbackUsed, true);
    assert.equal(payloads.length, 2);
    assert.equal('full_script' in payloads[0], true);
    assert.equal('full_script' in payloads[1], false);
  });

  it('returns error without silent success on non-schema Supabase failures', async () => {
    const mockSb: any = {
      from() {
        return {
          async upsert() {
            return { error: { code: '42501', message: 'permission denied for table untold_projects' } };
          },
        };
      },
    };

    const res = await upsertUntoldProjectSafe(mockSb, {
      id: 'proj-2',
      figure_name: '페이커',
      data: { id: 'proj-2' },
      updated_at: '2026-12-08T00:00:00.000Z',
    });

    assert.equal(res.ok, false);
    assert.match(res.error || '', /permission denied/);
  });
});
