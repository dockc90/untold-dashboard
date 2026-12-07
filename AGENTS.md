# AGENTS.md

이 저장소에서 에이전트가 반복적인 PC 간 코드/환경변수 동기화 작업을 안전하고 일관되게 수행하기 위한 규칙입니다.

## 한글 단축어 규칙

사용자가 아래 표현으로 요청하면 해당 명령/절차를 즉시 실행합니다.

- **"동기화해줘"** / **"최신 코드랑 환경변수 동기화해줘"**
  → `npm.cmd run sync` 실행
- **"환경변수 올려줘"**
  → `npm.cmd run env:push` 실행
- **"다 올려줘"** / **"환경변수 올리고 커밋 푸시해줘"**
  → `npm.cmd run env:push` 실행 후 변경사항 커밋 & `git push` (`.env*` 파일은 절대 스테이징/커밋하지 않고 제외 유지)

## 안전 규칙

1. **비밀 값 출력 금지**: `.env`, `.env.local` 등의 환경변수 실제 값이나 시크릿을 터미널 출력, 채팅 응답, 커밋 메시지에 절대 노출하지 않습니다. 키 이름만 안내합니다.
2. **`.env*` 커밋 금지**: `.env.example`을 제외한 모든 `.env*` 파일은 `.gitignore` 상태를 유지하며 절대 커밋하지 않습니다.
3. **Production/Preview 보호**: `npm.cmd run env:push`는 Vercel `Development` 환경에만 업로드하며, `Production` 또는 `Preview`와 함께 묶인 공유 키는 덮어쓰지 않고 건너뛴 뒤 키 이름만 보고합니다.
4. **Windows PowerShell 호환**: Windows 환경에서는 실행 정책 충돌을 피하기 위해 항상 `npm.cmd` / `npx.cmd`를 사용합니다.
5. **최신 환경변수 덮어쓰기 주의**: 현재 PC의 `.env.local`이 최신 기준인 경우, `npm.cmd run sync`나 `vercel env pull`을 먼저 실행하지 말고 `npm.cmd run env:push`로 먼저 업로드해야 합니다.
