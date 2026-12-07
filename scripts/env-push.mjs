import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const ENV_FILE_PATH = path.join(rootDir, '.env.local');
const DEFAULT_VERCEL_PROJECT = process.env.VERCEL_PROJECT || 'untold';
const VALID_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const isWin = process.platform === 'win32';

function runCommand(cmd, args, options = {}) {
  const baseOptions = {
    cwd: options.cwd ?? rootDir,
    encoding: 'utf8',
    stdio: options.stdio ?? ['pipe', 'pipe', 'pipe'],
    input: options.input,
  };

  if (isWin && (cmd === 'npm' || cmd === 'npx')) {
    return spawnSync(
      process.env.ComSpec || 'cmd.exe',
      ['/d', '/c', `${cmd}.cmd`, ...args],
      baseOptions,
    );
  }

  return spawnSync(cmd, args, baseOptions);
}

function fallbackParseEnv(content) {
  const result = {};
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const cleaned = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eqIndex = cleaned.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = cleaned.slice(0, eqIndex).trim();
    let value = cleaned.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      const quote = value[0];
      value = value.slice(1, -1);
      if (quote === '"') {
        value = value
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\t/g, '\t')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
      }
    } else {
      const commentIndex = value.search(/\s+#/);
      if (commentIndex !== -1) {
        value = value.slice(0, commentIndex).trim();
      }
    }

    result[key] = value;
  }

  return result;
}

async function parseEnvFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  try {
    const dotenvModule = await import('dotenv');
    const parse = dotenvModule.parse || dotenvModule.default?.parse;
    if (typeof parse === 'function') {
      return parse(raw);
    }
  } catch {
    // Fall back to built-in parser when node_modules is unavailable.
  }
  return fallbackParseEnv(raw);
}

function isReservedVercelKey(key) {
  return (
    key === 'VERCEL' ||
    key.startsWith('VERCEL_') ||
    key.startsWith('NOW_') ||
    key === 'NX_DAEMON' ||
    key.startsWith('TURBO_')
  );
}

function isPublicClientKey(key) {
  return key.startsWith('NEXT_PUBLIC_') || key.startsWith('VITE_');
}

function redactSecrets(text, secretValues) {
  let safe = String(text || '');
  // Redact exact secret values from .env.local (longest first to avoid partial leaks).
  const sortedSecrets = [...secretValues]
    .filter((v) => typeof v === 'string' && v.length >= 4)
    .sort((a, b) => b.length - a.length);

  for (const secret of sortedSecrets) {
    safe = safe.split(secret).join('[REDACTED]');
  }

  // Also mask common bearer/JWT/API key patterns in unexpected CLI error messages.
  safe = safe
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED_JWT]')
    .replace(/\b(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|re_[0-9A-Za-z_-]{16,})\b/g, '[REDACTED_KEY]');

  return safe.trim();
}

function ensureVercelAuthAndLink(secretValues) {
  const whoami = runCommand('npx', ['--yes', 'vercel', 'whoami'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (whoami.error || whoami.status !== 0 || !(whoami.stdout || '').trim()) {
    console.error(
      '❌ Vercel CLI에 로그인되어 있지 않습니다. 먼저 `npx.cmd vercel login`으로 로그인한 뒤 다시 실행해 주세요.',
    );
    process.exit(whoami.status ?? 1);
  }
  console.log(`✅ Vercel 로그인 확인됨 (${whoami.stdout.trim().split(/\r?\n/).pop()})`);

  const vercelProjectJson = path.join(rootDir, '.vercel', 'project.json');
  if (fs.existsSync(vercelProjectJson)) {
    return;
  }

  console.log(
    `🔗 Vercel 프로젝트가 아직 연결되지 않았습니다. (${DEFAULT_VERCEL_PROJECT}) 연결 시도 중...`,
  );
  const linkResult = runCommand(
    'npx',
    ['--yes', 'vercel', 'link', '--yes', '--project', DEFAULT_VERCEL_PROJECT],
    { stdio: 'inherit' },
  );

  if (linkResult.error || linkResult.status !== 0) {
    const errMsg = redactSecrets(linkResult.error?.message || '', secretValues);
    console.error(
      `❌ Vercel 프로젝트 연결에 실패했습니다.${errMsg ? ` (${errMsg})` : ''} \`npx.cmd vercel link\` 후 다시 실행해 주세요.`,
    );
    process.exit(linkResult.status ?? 1);
  }
}

function fetchExistingVercelEnvs(secretValues) {
  const listResult = runCommand(
    'npx',
    ['--yes', 'vercel', 'env', 'list', '--json'],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  if (listResult.error || listResult.status !== 0) {
    const errMsg = redactSecrets(
      listResult.stderr || listResult.error?.message || '알 수 없는 오류',
      secretValues,
    );
    console.error(`❌ Vercel 환경변수 목록 조회 실패: ${errMsg}`);
    process.exit(listResult.status ?? 1);
  }

  let parsed;
  try {
    parsed = JSON.parse(listResult.stdout || '{}');
  } catch {
    console.error('❌ Vercel 환경변수 JSON 응답을 파싱할 수 없습니다.');
    process.exit(1);
  }

  const rawEnvs = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.envs)
      ? parsed.envs
      : [];

  // Keep only non-secret metadata (key, target, type, gitBranch). Discard values immediately.
  const existingByKey = new Map();
  for (const item of rawEnvs) {
    const key = item.key || item.name;
    if (!key) continue;

    const rawTargets = Array.isArray(item.target)
      ? item.target
      : Array.isArray(item.environments)
        ? item.environments
        : typeof item.target === 'string'
          ? [item.target]
          : [];

    const entry = {
      key,
      target: rawTargets.map((t) => String(t).toLowerCase()),
      type: item.type || '',
      gitBranch: item.gitBranch ?? null,
    };

    const list = existingByKey.get(key) || [];
    list.push(entry);
    existingByKey.set(key, list);
  }

  return existingByKey;
}

async function main() {
  console.log('🚀 로컬 .env.local → Vercel Development 환경변수 안전 업로드를 시작합니다...');

  if (!fs.existsSync(ENV_FILE_PATH)) {
    console.error('❌ 프로젝트 루트에 .env.local 파일이 없습니다.');
    process.exit(1);
  }

  const localEnv = await parseEnvFile(ENV_FILE_PATH);
  const entries = Object.entries(localEnv);
  if (entries.length === 0) {
    console.log('ℹ️  .env.local에 업로드할 키가 없습니다.');
    return;
  }

  const secretValues = entries.map(([, v]) => v).filter(Boolean);

  ensureVercelAuthAndLink(secretValues);
  console.log('🔍 기존 Vercel 환경변수 구성 확인 중 (비밀 값은 출력하지 않습니다)...');
  const existingByKey = fetchExistingVercelEnvs(secretValues);

  const added = [];
  const updated = [];
  const skippedShared = [];
  const skippedEmpty = [];
  const skippedSystem = [];
  const skippedInvalid = [];
  const failed = [];

  for (const [key, value] of entries) {
    if (!VALID_KEY_RE.test(key)) {
      skippedInvalid.push(key);
      console.log(`⏭️  건너뜀 (유효하지 않은 키 이름): ${key}`);
      continue;
    }

    if (isReservedVercelKey(key)) {
      skippedSystem.push(key);
      console.log(`⏭️  건너뜀 (Vercel 시스템 예약 키): ${key}`);
      continue;
    }

    if (value === '') {
      skippedEmpty.push(key);
      console.log(`⏭️  건너뜀 (빈 값): ${key}`);
      continue;
    }

    const existingForKey = (existingByKey.get(key) || []).filter((e) => !e.gitBranch);
    const devEntries = existingForKey.filter((e) => e.target.includes('development'));

    // Protect any key where the Development entry is shared with Production, Preview, or another target.
    const sharedEntry = devEntries.find((e) => e.target.some((t) => t !== 'development'));
    if (sharedEntry) {
      skippedShared.push({ key, targets: sharedEntry.target });
      console.log(
        `🛡️  건너뜀 (운영 공유 키 보호: ${sharedEntry.target.join(', ')}): ${key}`,
      );
      continue;
    }

    const devOnlyEntry = devEntries.find(
      (e) => e.target.length === 1 && e.target[0] === 'development',
    );
    const hasSeparateOtherEnv = existingForKey.some((e) =>
      e.target.some((t) => t !== 'development'),
    );

    // NEXT_PUBLIC_* / VITE_* public client keys must use `--type config`.
    // Server keys in Development also use `--type config` so `vercel env pull` can decrypt them across PCs.
    const isPublic = isPublicClientKey(key);
    const typeArgs = isPublic ? ['--type', 'config'] : ['--type', 'config'];
    const typeLabel = isPublic ? 'config' : 'development';

    if (devOnlyEntry) {
      const updateResult = runCommand(
        'npx',
        [
          '--yes',
          'vercel',
          'env',
          'update',
          key,
          '--environment',
          'development',
          ...typeArgs,
          '--yes',
        ],
        { input: value, stdio: ['pipe', 'pipe', 'pipe'] },
      );

      if (updateResult.error || updateResult.status !== 0) {
        const reason = redactSecrets(
          updateResult.stderr || updateResult.stdout || updateResult.error?.message || '오류',
          secretValues,
        );
        failed.push({ key, reason });
        console.error(`❌ 업데이트 실패: ${key} (${reason})`);
      } else {
        updated.push(key);
        console.log(`🔄 업데이트 완료 (development / ${typeLabel}): ${key}`);
      }
    } else {
      const addResult = runCommand(
        'npx',
        [
          '--yes',
          'vercel',
          'env',
          'add',
          key,
          '--environment',
          'development',
          ...typeArgs,
          '--yes',
        ],
        { input: value, stdio: ['pipe', 'pipe', 'pipe'] },
      );

      if (addResult.error || addResult.status !== 0) {
        const reason = redactSecrets(
          addResult.stderr || addResult.stdout || addResult.error?.message || '오류',
          secretValues,
        );
        failed.push({ key, reason });
        console.error(`❌ 추가 실패: ${key} (${reason})`);
      } else {
        added.push(key);
        const note = hasSeparateOtherEnv ? ' — 기존 Production/Preview 유지' : '';
        console.log(`✅ 추가 완료 (development / ${typeLabel}${note}): ${key}`);
      }
    }
  }

  console.log('\n📋 Vercel Development 업로드 요약 (비밀 값은 출력하지 않음)');
  console.log(`- 추가됨 (${added.length}): ${added.length ? added.join(', ') : '없음'}`);
  console.log(`- 업데이트됨 (${updated.length}): ${updated.length ? updated.join(', ') : '없음'}`);
  console.log(
    `- Production/Preview 공유로 보호 건너뜀 (${skippedShared.length}): ${
      skippedShared.length
        ? skippedShared.map((item) => `${item.key} [${item.targets.join(', ')}]`).join(', ')
        : '없음'
    }`,
  );
  if (skippedEmpty.length > 0) {
    console.log(`- 빈 값으로 건너뜀 (${skippedEmpty.length}): ${skippedEmpty.join(', ')}`);
  }
  if (skippedSystem.length > 0) {
    console.log(`- Vercel 시스템 키 건너뜀 (${skippedSystem.length}): ${skippedSystem.join(', ')}`);
  }
  if (skippedInvalid.length > 0) {
    console.log(`- 유효하지 않은 키 건너뜀 (${skippedInvalid.length}): ${skippedInvalid.join(', ')}`);
  }
  if (failed.length > 0) {
    console.error(`- 실패 (${failed.length}): ${failed.map((f) => f.key).join(', ')}`);
    process.exit(1);
  }

  console.log('\n✅ Vercel Development 환경변수 업로드가 완료되었습니다!');
}

main().catch((err) => {
  console.error(`❌ 예기치 않은 오류: ${err?.message || '알 수 없는 오류'}`);
  process.exit(1);
});
