# 인수인계

## 2026-12-27 Codex — REQ-0008 웹과 모바일 API 및 DB 공유

- 작업·세션: [REQ-0008](tasks/REQ-0008/README.md), [세션](tasks/REQ-0008/sessions/2026-12-27_045037_UTC_codex_7021e068.md)
- 목표: 웹과 모바일 API 및 DB 공유, feat/loan 2499471
- 진행 상태: 구현 완료. PR #16 기준 브랜치 병합 9619d45. Android 단말에서 업무 흐름 검증이 남았다.
- 결정 사항: 웹 Docker가 단일 API와 DB를 관리한다. 기존 모바일 볼륨 재사용. pnpm 버전 충돌은 웹 폴더에서 Corepack 실행으로 해결.
- 완료한 변경: docker-compose.yml 기동 시 migrate deploy, DB 로컬 바인딩, docker-compose.external.yml 및 .env.example·README.md 수정. 로컬 .env에 기존 팜 볼륨 지정.
- 미커밋 파일: 로컬 검사 결과 verification.json만 제외하고 인수인계 기록을 커밋한다.
- 검증 명령·결과: python ../../scripts/harness.py verify . 새 DB 19건 자동 적용 및 기존 DB 최신 상태 확인. 보안 검사 실패(Git 이력 비밀값, Node 의존성, JS/TS 분석), 셸 미지원.
- 미검증 항목·제약: 웹 docker:up과 모바일 farm:db:start·farm:api·farm:db:stop 성공. 웹 HTTP 200, checkAuth 401. API와 모바일 E2E에서 DB 이름과 PostgreSQL 시작 시각 일치, 읽기 전용 계정 조회 성공. 컨테이너 종료. Android E2E 미실행.
- 시도했지만 안 된 것: 기존 웹 DB는 미초기화 상태였고 모바일 DB와 포트가 겹쳤다.
- 남은 작업: Android 단말 업무 흐름 확인.
- 다음 시작점: 웹 docker:up 후 모바일 단말 검증.

## 2026-12-24 Claude — REQ-0006 자동이체

- 작업·세션: [REQ-0006](tasks/REQ-0006/README.md), [Claude 세션](tasks/REQ-0006/sessions/2026-12-24_104733_UTC_claude_31c71446.md).
- 목표: 매월 정한 날의 자동이체(회원 이체, 대출 상환)를 PR #16에 추가한다.
- 작업 폴더·브랜치·기준 커밋: 저장소 루트, `feat/loan`, 기준 `00f8c51`, 기능 커밋 `1e3be41`.
- 진행 상태: 완료. PR [#16](https://github.com/wonderwall1995/cypress-realworld-for-portfolio/pull/16) 열림, main 병합 안 함.
- 결정 사항: 서버의 1분 타이머로 실행하고 날짜는 한국 날짜다. 실패는 기록하고 다음 달에 다시 시도한다. 011~013은 임시 번호. 버전은 서버 0.103, 웹 0.107로 올렸다.
- 완료한 변경: DB·API·화면·E2E·문서. 개발 DB(`rwa-farm-postgres`)에 적용과 재시작.
- 미커밋 파일·사용자 기존 변경: 기존 사용자 변경 없음. `docs/ai/verification.json`은 커밋하지 않음.
- 검증 명령·결과: chromium E2E 14건 통과, API 단위 291 통과·7 실패(변경 전에도 실패하던 시험), types·build 통과. harness verify는 기존 항목과 parse5 권고로 실패.
- 미검증 항목·제약: firefox·mobile-chrome, `pnpm test:run`, 브라우저 안 시연, 배포 서버.
- 시도했지만 안 된 것: 013의 첫 실행 실패(날짜 목록이 하단 막대에 가림)는 화면을 고쳐 해결했다.
- 남은 작업: QA 툴의 PR 감지 확인과 011~013의 최종 번호(사용자), parse5 권고와 기존 단위 시험 실패 정리(별도 작업).
- 다음 시작점: App 저장소의 새 REQ(사용자). App이 맞출 API는 `docs/LLMS-api-architect.md`, 이름표는 `loan`, `loan-repayment`, `loan-history`, `auto-transfer`. 이 저장소는 PR #16. main으로 전환하면 `pnpm prisma:generate`를 다시 실행한다.

## 2026-12-24 Claude — REQ-0005 대출 이자, 상환 내역, 상품·은행 DB 이전

- 작업·세션: [REQ-0005](tasks/REQ-0005/README.md), [Claude 세션](tasks/REQ-0005/sessions/2026-12-24_103441_UTC_claude_b1647153.md).
- 목표: 이자와 상환 내역을 만들고 상품·은행을 DB로 옮겨 PR #16에 추가한다.
- 작업 폴더·브랜치·기준 커밋: 저장소 루트, `feat/loan`, 기준 `8c9917b`, 기능 커밋 `26df2e7`.
- 진행 상태: 완료. PR [#16](https://github.com/wonderwall1995/cypress-realworld-for-portfolio/pull/16) 열림, main 병합 안 함.
- 결정 사항: 이자는 기간을 고르면 확정되고 이자부터 갚는다. 상품·은행·상환 내역은 DB에 있다. 011과 012는 임시 번호. 버전 상향 없음.
- 완료한 변경: DB·API·화면·E2E·문서. 개발 DB(`rwa-farm-postgres`)에 대출 마이그레이션 3개 적용과 재시작.
- 미커밋 파일·사용자 기존 변경: 기존 사용자 변경 없음. `docs/ai/verification.json`은 커밋하지 않음.
- 검증 명령·결과: chromium E2E 13건 통과, API 단위 278 통과·9 실패(변경 전에도 실패), types·build 통과. harness verify는 기존 항목과 parse5 권고로 실패.
- 미검증 항목·제약: firefox·mobile-chrome, `pnpm test:run`, 브라우저 안 시연, 배포 서버.
- 시도했지만 안 된 것: 없음.
- 남은 작업: QA 툴의 PR 감지 확인과 011·012의 최종 번호(사용자), parse5 권고와 기존 단위 시험 실패 정리(별도 작업).
- 다음 시작점: PR #16. main으로 전환하면 `pnpm prisma:generate`를 다시 실행한다.

## 2026-12-24 Claude — REQ-0004 대출 계좌와 상환

- 작업·세션: [REQ-0004](tasks/REQ-0004/README.md), [Claude 세션](tasks/REQ-0004/sessions/2026-12-24_101118_UTC_claude_ea1143f7.md).
- 목표: 대출 계좌, 은행 선택, 나눠 상환을 PR #16에 추가한다.
- 작업 폴더·브랜치·기준 커밋: 저장소 루트, `feat/loan`, 기준 `4dd8229`, 기능 커밋 `7f66d50`.
- 진행 상태: 완료. PR [#16](https://github.com/wonderwall1995/cypress-realworld-for-portfolio/pull/16) 열림, main 병합 안 함.
- 결정 사항: 대출 계좌는 `loans` 행이고 잔액 합계에 넣지 않는다. 이자 없음. 011은 임시 번호. 버전 상향 없음.
- 완료한 변경: DB·API·화면·E2E·문서. 목록은 세션 기록 참조.
- 미커밋 파일·사용자 기존 변경: 기존 사용자 변경 없음. `docs/ai/verification.json`은 커밋하지 않음.
- 검증 명령·결과: chromium E2E 12건 통과, API 단위 278 통과·9 실패(변경 전에도 실패), types·build 통과. harness verify는 기존 항목과 parse5 권고로 실패.
- 미검증 항목·제약: firefox·mobile-chrome, `pnpm test:run`, 브라우저 안 시연, 배포 서버.
- 시도했지만 안 된 것: 없음.
- 남은 작업: QA 툴의 PR 감지 확인과 011의 최종 번호(사용자), parse5 권고와 기존 단위 시험 실패 정리(별도 작업).
- 다음 시작점: PR #16. main으로 전환하면 `pnpm prisma:generate`를 다시 실행한다.

## 2026-12-24 Claude — REQ-0003 대출 기능과 PR

- 작업·세션: [REQ-0003](tasks/REQ-0003/README.md), [Claude 세션](tasks/REQ-0003/sessions/2026-12-24_092017_UTC_claude_4fe8476f.md).
- 목표: 대출 상품 3개를 추가하고, 다른 QA 툴의 감지 대상으로 쓸 PR을 병합 없이 연다.
- 작업 폴더·브랜치·기준 커밋: 저장소 루트, `feat/loan`, 기준 main `49b3802`, 기능 커밋 `24fe094`.
- 진행 상태: 완료. PR [#16](https://github.com/wonderwall1995/cypress-realworld-for-portfolio/pull/16) 열림, main 병합 안 함.
- 결정 사항: 상품은 코드 상수, DB는 `loans` 테이블 하나. 상환·심사 없음. 버전 상향 없음.
- 완료한 변경: DB·API·화면·E2E·문서. 목록은 세션 기록 참조.
- 미커밋 파일·사용자 기존 변경: 기존 사용자 변경 없음. verify가 만든 `docs/ai/verification.json`은 커밋하지 않음.
- 검증 명령·결과: chromium E2E 11건 통과, API 단위 275 통과·9 실패(변경 전에도 실패), types·build 통과. harness verify는 기존 항목과 parse5 새 권고로 실패.
- 미검증 항목·제약: firefox·mobile-chrome, `pnpm test:run`, 브라우저 안 시연, 배포 서버.
- 시도했지만 안 된 것: 없음.
- 남은 작업: QA 툴의 PR 감지 확인(사용자), parse5 권고와 기존 단위 시험 실패 정리(별도 작업).
- 다음 시작점: PR #16. main으로 전환하면 `pnpm prisma:generate`를 다시 실행한다.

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
