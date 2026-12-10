# REQ-0001: 의존성 취약점 해소

- 상태: 완료
- 목표: pnpm audit의 moderate 이상 권고가 0건이 되고 타입 검사·단위 테스트·빌드·e2e가 변경 전과 같은 결과로 통과한다

## 완료 조건

- [x] `pnpm audit --audit-level moderate` 0건(하네스 security의 node-dependencies 통과).
- [x] `pnpm types`, web build 통과. 단위 테스트·lint·testid:check·e2e는 변경 전 기준선과 같은 결과(새 실패 0).
- [x] Docker 이미지(node 22.20)에서 API 기동과 가입·로그인·로그아웃 확인.

## 결정

- 사용자 승인(하네스 REQ-0011 후속): 메이저 업그레이드 허용. passport 0.5→0.7, express-jwt 6→8, jwks-rsa 2→3, @graphql-tools/* 7·8→9·11, uuid 8→11, nodemon 2→3, axios 0.28→1, http-proxy-middleware 0.19→3, @faker-js/faker 6→10, vitest 3→5, husky 7→9, cross-env 7→10, concurrently 9→10, start-server-and-test 1→3, patch-package 7→8, graphql-tools 8→10, npm 9→12.
- express는 4.22.3(4.x 최신) 유지. 5 전환은 라우팅 전반 변경이 필요하고 취약점 해결에는 4.x로 충분하다.
- ESM 전용 패키지 선택: CommonJS(ts-node)로 도는 API를 고려해 uuid는 CJS를 지원하는 11.x, http-proxy-middleware는 3.x(4.x는 ESM 전용). faker 10은 ESM 전용이지만 Node 22.12+의 require(esm)로 로드됨을 호스트(Node 26)와 Docker(Node 22.20)에서 확인.
- prisma는 6 유지(7도 취약한 effect를 고정). package.json `pnpm.overrides`: effect ^3.22.1, deepmerge-ts ^8.0.2, njwt의 uuid ^11.1.1, nodemon의 minimatch ^11.0.8, @babel/runtime ^7.26.10. `pnpm up -r`로 `*` 범위의 타입 패키지가 express 5용으로 풀려 @types/express-serve-static-core 4.19.6·@types/serve-static 1.15.7을 override로 고정(보안 무관).

## 현재 상태·다음 시작점

완료. 커밋·푸시는 하네스 REQ-0011 후속 일괄 작업에서 수행. Auth0·Okta·Cognito·Google 로그인 모드(외부 계정 필요)는 확인하지 않았다.

## 세션 이력

[sessions/](sessions/)에서 시각·도구별 기록을 확인한다. 최신: [2026-12-10_162048_UTC_claude_276258e4.md](sessions/2026-12-10_162048_UTC_claude_276258e4.md)
