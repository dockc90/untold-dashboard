import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

function captureGit(args) {
  const result = runCommand('git', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.status !== 0) {
    return null;
  }
  return (result.stdout || '').trim();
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

  const beforeHead = captureGit(['rev-parse', 'HEAD']);

  console.log('\n1/3 📥 git pull --ff-only 실행 중...');
  ensureSuccess(runCommand('git', ['pull', '--ff-only']), 'git pull --ff-only');

  const afterHead = captureGit(['rev-parse', 'HEAD']);
  const changedFiles =
    beforeHead && afterHead && beforeHead !== afterHead
      ? (captureGit(['diff', '--name-only', beforeHead, afterHead]) || '')
          .split(/\r?\n/)
          .filter(Boolean)
      : [];

  console.log('\n2/3 📦 의존성 변경 여부 확인 중...');
  const rootNeedsInstall =
    !fs.existsSync(path.join(rootDir, 'node_modules')) ||
    changedFiles.includes('package.json') ||
    changedFiles.includes('package-lock.json');

  if (rootNeedsInstall) {
    console.log('📦 루트 패키지 변경 감지 (또는 node_modules 없음) — npm install 실행 중...');
    ensureSuccess(runCommand('npm', ['install']), '루트 npm install');
  } else {
    console.log('⏭️  루트 패키지 변경 없음 — npm install 건너뜀');
  }

  const nextjsDir = path.join(rootDir, 'nextjs-project');
  if (fs.existsSync(path.join(nextjsDir, 'package.json'))) {
    const nextNeedsInstall =
      !fs.existsSync(path.join(nextjsDir, 'node_modules')) ||
      changedFiles.includes('nextjs-project/package.json') ||
      changedFiles.includes('nextjs-project/package-lock.json');

    if (nextNeedsInstall) {
      console.log('📦 nextjs-project 패키지 변경 감지 — npm install 실행 중...');
      ensureSuccess(
        runCommand('npm', ['install'], { cwd: nextjsDir }),
        'nextjs-project npm install',
      );
    }
  }

  console.log('\n3/3 🔐 Vercel Development 환경변수 가져오기 (.env.local)...');
  const vercelProjectJson = path.join(rootDir, '.vercel', 'project.json');
  if (!fs.existsSync(vercelProjectJson)) {
    console.log(`🔗 Vercel 프로젝트가 아직 연결되지 않았습니다. (${DEFAULT_VERCEL_PROJECT}) 연결 시도 중...`);
    const linkResult = runCommand('npx', [
      '--yes',
      'vercel',
      'link',
      '--yes',
      '--project',
      DEFAULT_VERCEL_PROJECT,
    ]);
    if (linkResult.status !== 0) {
      console.error(
        '❌ Vercel 프로젝트 연결에 실패했습니다. 먼저 `npx.cmd vercel login`으로 로그인한 뒤 다시 실행해 주세요.',
      );
      process.exit(linkResult.status ?? 1);
    }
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
    'vercel env pull .env.local',
  );

  console.log('\n✅ 동기화가 모두 완료되었습니다!');
}

main();
