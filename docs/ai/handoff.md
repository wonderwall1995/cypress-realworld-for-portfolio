# 인수인계

## 2026-12-31 Claude — REQ-0011 리그레션 테스트 구조

- 작업·세션: [REQ-0011](tasks/REQ-0011/README.md), [세션](tasks/REQ-0011/sessions/2026-12-30_191221_UTC_claude_b9524060.md).
- 목표: 과거 실행 번호의 Fixture를 골라 리그레션을 돌린다.
- 작업 폴더·브랜치·기준 커밋: worktree, `feat/regression`, main `dcd9935`.
- 진행 상태: 구현 완료, main 대상 PR.
- 결정 사항: DEC-0002.
- 완료한 변경: `tests/regression/`, `pnpm test:regression`, 문서. 버전 서버 0.102 → 0.104, Web 0.106 → 0.108.
- 미커밋 파일·사용자 기존 변경: `docs/ai/verification.json`이 있으면 커밋하지 않는다.
- 검증 명령·결과: 임시 DB에서 `pnpm test:run` 12건, `pnpm test:regression` 4벌 통과. 앱을 일부러 망가뜨리면 실패.
- 미검증 항목·제약: EC2의 실제 기록, 구간을 채우는 자리의 실제 실행.
- 시도했지만 안 된 것: 없음.
- 남은 작업: PR 병합(사용자). 서버는 병합 뒤 DB 백업, `pnpm server:up`.
- 다음 시작점: EC2 업데이트 뒤 실제 기록으로 `pnpm test:regression`.

## 2026-12-31 Claude — REQ-0010 테스트 데이터·레코드 스키마 분리

- 작업·세션: [REQ-0010](tasks/REQ-0010/README.md), [세션](tasks/REQ-0010/sessions/2026-12-30_141206_UTC_claude_2174a43c.md).
- 목표: testdata·testrecord 분리, 테스트 시작 기록, 실행별 총괄 성공·실패 조회.
- 진행 상태: PR #20 병합. `pnpm test` 기록을 없애는 후속 PR 진행. 처음 기준 main 74325f8bd0a054b21c1b72d5e1190097d7fadd42.
- 결정 사항: DEC-0001.
- 완료한 변경: apps/api 마이그레이션 3개·기록·조회, tests 기록기, playwright.config.ts, docs/fixture-prisma-guide.md 3.19절.
- 미커밋 파일·사용자 기존 변경: docs/ai/verification.json(자동 생성)은 커밋하지 않는다.
- 검증 명령·결과: API 단위 275 통과·기존 9 실패, tsc·eslint 통과, 임시 DB E2E(pnpm test 2건, test:run 12건) 통과. harness verify는 기존 보안 발견으로 실패.
- 미검증 항목·제약: 배포 서버·기존 개발 DB 마이그레이션, Ctrl+C·강제 종료, 60초 타이머 실서버, firefox·mobile-chrome, feat/loan 병합.
- 시도했지만 안 된 것: 성공 전용 표는 만들지 않았다(뷰로 충분). 개별 실행(`pnpm test`) 테이블은 만들었다가 없앴다.
- 남은 작업: 마이그레이션 적용 DB는 testschema를 쓰는 예전 코드와 맞지 않으므로 함께 올린다. App REQ-0008은 이 PR 뒤에 병합한다.
- 다음 시작점: 후속 PR 병합 뒤 서버에서 DB 백업, `pnpm server:up`(migrate 포함).

## 2026-12-17 Codex — REQ-0002 README 불필요한 서술 삭제

- 작업·세션: [REQ-0002](tasks/REQ-0002/README.md), [Codex 세션](tasks/REQ-0002/sessions/2026-12-17_053703_UTC_codex_9b6e8d4a.md).
- 목표·기준: README 지정 섹션과 본문 삭제 후 커밋·푸시. main `6f5e872d38c640bb3aadfee977523fb4564a6578`, 시작 시 clean. 아래 과거 미커밋 설명은 이전 시점 기록이다.
- 완료 변경: README.md의 문제 프레임, 설계, 아쉬운 점, 회고 (KPT) 삭제와 작업 기록. 제품 코드 변경 없음.
- 검증: git diff --check exit 0, README diff 직접 검토, 전체 프로젝트 README 42개 대상 헤더 잔존 0. security: failed; failures=secrets-git-history, javascript-typescript-sast; known_gaps=shell-sast.
- 미검증: 문서 삭제 작업이므로 verify·빌드·앱 실행·브라우저 렌더링은 재실행하지 않음. 과거 verification은 이번 변경 검증이 아님.
- 실패·제약: 기존 보안 발견·분석 미지원은 별도이며 통과로 보지 않는다. 무관한 코드·이력 변경 없음.
- 현재 상태·다음 시작점: README 커밋 `1b754624fe42d19d22de7a671c18315d1c6105f3` 완료. 기록 커밋 후 함께 origin/main 푸시 진행. 해시·원격 확인은 본 세션 후속 기록과 하네스 REQ-0015에서 확인한다.


- 갱신 시각·작성 도구: 2026-12-11, Claude Code
- 목표: 의존성 취약점 해소 — [REQ-0001](tasks/REQ-0001/README.md), 최신 세션 [기록](tasks/REQ-0001/sessions/2026-12-10_162048_UTC_claude_276258e4.md)
- 작업 폴더·브랜치·기준 커밋: 저장소 루트, `main`, `92cb55c`
- 진행 상태: 완료(커밋 전)
- 결정 사항: 메이저 업그레이드 허용(passport 0.7, express-jwt 8, faker 10, http-proxy-middleware 3 등), express 4.x·prisma 6 유지 + overrides
- 완료한 변경: package.json 4개, `pnpm-lock.yaml`, `apps/api/src/{auth,helpers}.ts`, `apps/api/src/__tests__/logout.test.ts`(신규), `apps/web/src/setupProxy.js`, `packages/shared/src/transactionUtils.ts`와 테스트
- 미커밋 파일·사용자 기존 변경: 위 파일과 `docs/ai/`. 기존 사용자 변경 없음
- 검증 명령·결과: pnpm audit 0건, types·build 통과, 단위 테스트·lint·testid·e2e(chromium) 기준선과 같은 결과(새 실패 0), Docker 이미지에서 인증 흐름 확인
- 미검증 항목·제약: 외부 인증 모드(Auth0·Okta·Cognito·Google), firefox·mobile-chrome e2e, docker compose 개발 환경
- 시도했지만 안 된 것: passport 0.7 로그아웃 크래시를 e2e로 발견해 수정(세션 기록 참조)
- 남은 작업: 기존 실패(API race 테스트 9, e2e 005·007, prettier 16파일, testid:check) 정리, 프로젝트 맥락(`context.md`) 작성
- 다음 시작점: `git status --short`, 현재 브랜치·커밋 및 diff 확인
