import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import util from 'node:util';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const DEFAULT_VERCEL_PROJECT = process.env.VERCEL_PROJECT || 'untold';
const isWin = process.platform === 'win32';

function runCommand(cmd, args, options = {}) {
  const cwd = options.cwd ?? rootDir;
  const baseOptions = {
    cwd,
    encoding: 'utf8',
    stdio: options.stdio ?? 'inherit',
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

function captureCommand(cmd, args, options = {}) {
  const result = runCommand(cmd, args, {
    ...options,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return {
    status: result.status,
    error: result.error,
    stdout: (result.stdout || '').trim(),
    stderr: (result.stderr || '').trim(),
  };
}

function ensureSuccess(result, label) {
  if (result.error) {
    console.error(`❌ ${label} 실행 실패: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`❌ ${label} 실패 (exit code: ${result.status})`);
    process.exit(result.status ?? 1);
  }
}

function main() {
  console.log('🔄 프로젝트 동기화를 시작합니다...');

  // 1. git pull --ff-only (로컬 변경사항이 있으면 건너뛰고 안내)
  console.log('\n1/3 📥 Git 상태 확인 및 git pull --ff-only...');
  const statusCheck = captureCommand('git', ['status', '--porcelain']);
  if (statusCheck.error || statusCheck.status !== 0) {
    console.error('❌ git status 확인에 실패했습니다.');
    process.exit(statusCheck.status ?? 1);
  }

  let pulled = false;
  let changedFiles = [];

  if (statusCheck.stdout.length > 0) {
    console.log('⚠️  커밋되지 않은 로컬 변경사항이 있어 `git pull --ff-only`를 건너뜁니다.');
    console.log('👉 최신 코드를 받으려면 로컬 변경사항을 먼저 커밋하거나 `git stash` 후 다시 실행해 주세요.');
  } else {
    const beforeHead = captureCommand('git', ['rev-parse', 'HEAD']).stdout;
    ensureSuccess(runCommand('git', ['pull', '--ff-only']), 'git pull --ff-only');
    const afterHead = captureCommand('git', ['rev-parse', 'HEAD']).stdout;
    pulled = true;

    if (beforeHead && afterHead && beforeHead !== afterHead) {
      const diffOut = captureCommand('git', ['diff', '--name-only', beforeHead, afterHead]).stdout;
      changedFiles = diffOut ? diffOut.split(/\r?\n/).filter(Boolean) : [];
    }
  }

  // 2. package-lock.json 변경 또는 node_modules 미설치 시 npm install
  console.log('\n2/3 📦 의존성 변경 여부 확인 중...');
  const rootNeedsInstall =
    !fs.existsSync(path.join(rootDir, 'node_modules')) ||
    changedFiles.includes('package-lock.json') ||
    changedFiles.includes('package.json');

  if (rootNeedsInstall) {
    console.log('📦 package-lock.json 변경 또는 node_modules 미설치 감지 — npm install 실행 중...');
    ensureSuccess(runCommand('npm', ['install']), '루트 npm install');
  } else {
    console.log('⏭️  package-lock.json 변경 없음 및 node_modules 존재 — npm install 건너뜀');
  }

  const nextjsDir = path.join(rootDir, 'nextjs-project');
  if (fs.existsSync(path.join(nextjsDir, 'package.json'))) {
    const nextNeedsInstall =
      !fs.existsSync(path.join(nextjsDir, 'node_modules')) ||
      changedFiles.includes('nextjs-project/package-lock.json') ||
      changedFiles.includes('nextjs-project/package.json');

    if (nextNeedsInstall) {
      console.log('📦 nextjs-project 의존성 변경 또는 node_modules 미설치 감지 — npm install 실행 중...');
      ensureSuccess(
        runCommand('npm', ['install'], { cwd: nextjsDir }),
        'nextjs-project npm install',
      );
    }
  }

  // 3. Vercel 로그인/연결 확인 후 vercel env pull .env.local --yes
  console.log('\n3/3 🔐 Vercel 로그인/연결 확인 및 Development 환경변수 가져오기 (.env.local)...');
  const whoami = captureCommand('npx', ['--yes', 'vercel', 'whoami']);
  if (whoami.error || whoami.status !== 0 || !whoami.stdout) {
    console.error(
      '❌ Vercel CLI에 로그인되어 있지 않습니다. 먼저 `npx.cmd vercel login`으로 로그인한 뒤 다시 실행해 주세요.',
    );
    process.exit(whoami.status ?? 1);
  }
  console.log(`✅ Vercel 로그인 확인됨 (${whoami.stdout.split(/\r?\n/).pop()})`);

  const vercelProjectJson = path.join(rootDir, '.vercel', 'project.json');
  if (!fs.existsSync(vercelProjectJson)) {
    console.log(
      `🔗 Vercel 프로젝트가 아직 연결되지 않았습니다. (${DEFAULT_VERCEL_PROJECT}) 연결 시도 중...`,
    );
    const linkResult = runCommand('npx', [
      '--yes',
      'vercel',
      'link',
      '--yes',
      '--project',
      DEFAULT_VERCEL_PROJECT,
    ]);
    if (linkResult.error || linkResult.status !== 0) {
      console.error(
        '❌ Vercel 프로젝트 연결에 실패했습니다. `npx.cmd vercel link`로 프로젝트를 연결한 뒤 다시 실행해 주세요.',
      );
      process.exit(linkResult.status ?? 1);
    }
  } else {
    console.log('✅ Vercel 프로젝트 연결 확인됨 (.vercel/project.json)');
  }

  ensureSuccess(
    runCommand('npx', [
      '--yes',
      'vercel',
      'env',
      'pull',
      '.env.local',
      '--environment',
      'development',
      '--yes',
    ]),
    'vercel env pull .env.local --yes',
  );

  try {
    const linkFile = path.join(rootDir, '.vercel', 'project.json');
    const envPath = path.join(rootDir, '.env.local');
    if (fs.existsSync(linkFile) && fs.existsSync(envPath)) {
      const info = JSON.parse(fs.readFileSync(linkFile, 'utf8'));
      if (info?.projectId) {
        const cleaned = fs
          .readFileSync(envPath, 'utf8')
          .replace(/^\uFEFF/, '')
          .replace(/\r\n/g, '\n')
          .replace(/\r/g, '\n');
        const parsed = typeof util.parseEnv === 'function' ? util.parseEnv(cleaned) : {};
        const keyHashes = {};
        for (const [rk, rv] of Object.entries(parsed)) {
          const k = rk.trim();
          const v = String(rv ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '');
          if (
            !k ||
            !v ||
            !/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ||
            k === 'VERCEL' ||
            k.startsWith('VERCEL_') ||
            k.startsWith('NOW_') ||
            k === 'NX_DAEMON' ||
            k.startsWith('TURBO_')
          ) {
            continue;
          }
          keyHashes[k] = createHash('sha256').update(`${k}\0${v}`, 'utf8').digest('hex');
        }
        fs.writeFileSync(
          path.join(rootDir, '.vercel', '.env-sync-cache.json'),
          `${JSON.stringify(
            {
              version: 1,
              projectBinding: `${info.orgId || ''}:${info.projectId}`,
              envFile: '.env.local',
              updatedAt: new Date().toISOString(),
              keyHashes,
            },
            null,
            2,
          )}\n`,
          { encoding: 'utf8', mode: 0o600 },
        );
      }
    }
  } catch {
    // non-fatal
  }

  if (!pulled) {
    console.log('\n⚠️  환경변수(.env.local)는 동기화되었지만, 로컬 변경사항 때문에 git pull은 건너뛰었습니다.');
  } else {
    console.log('\n✅ 코드 및 환경변수(.env.local) 동기화가 모두 완료되었습니다!');
  }
}

main();
