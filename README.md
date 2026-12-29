# Wok.AI

**Wok.AI** is a free, open-source, Korean-first collaboration suite in the spirit of Lark. It is built with [Vibe Prefab](https://github.com/head77x/vibe-prefab) and is ready to run locally or deploy to **AWS Lambda + DynamoDB + S3**.

Wok.AI는 메신저, 문서, 위키, 베이스, 캘린더, 할 일, 드라이브, 승인, 조직도를 한 워크스페이스에서 다루는 한국어 우선 오픈소스 협업 도구입니다.

- License: [Apache-2.0](LICENSE)
- Feature checklist: [docs/lark-feature-matrix.md](docs/lark-feature-matrix.md)
- Demo tenant: **한빛테크**
- Demo login: `jimin@hanbit.wok` / `wok1234`
- First visit: choose **비즈니스/팀** or **개인 사용**, then create a free workspace. ECM storage may need a Pro plan when hosted capacity is exceeded; connecting your own storage (BYOS) keeps ECM free.

Lark and Feishu are trademarks of their owners. This project is independent.

## Run locally

Requires Node.js 22+.

```bash
npm install
npm run build
npm run dev
```

Open [http://127.0.0.1:8787](http://127.0.0.1:8787). The local server uses `http-server`, `database-memory`, and `storage-memory`, and loads Korean seed data on first boot.

로컬 실행:

```bash
npm install
npm run build
npm run dev
```

브라우저에서 http://127.0.0.1:8787 을 엽니다. 첫 화면에서 비즈니스/팀 또는 개인 사용을 고르고 무료 워크스페이스를 만들 수 있습니다. 데모는 `jimin@hanbit.wok` / `wok1234` 로 로그인합니다. Wok.AI는 무료로 시작하며, 클라우드 ECM 용량에 따라 Pro 유료 요금제가 필요할 수 있습니다. ECM도 고객 본인 스토리지(BYOS)를 쓰면 무료입니다. `Cmd/Ctrl+K` 로 통합 검색을 엽니다. 데스크톱은 아이콘 레일·사이드바·본문의 3열 워크스페이스이고, 768px 미만에서는 상단 헤더·단일 화면·하단 탭(메신저, 문서, 캘린더, 할 일, 더보기)으로 바뀝니다.

## Test and typecheck

```bash
npm run typecheck
npm test
npm run build
```

`npm test` builds the app, then runs headless UI Program tests (`ui-memory`) and backend API / database / storage / auth / Lambda-handler tests.

## Deploy to AWS

Requirements: AWS credentials, [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html), Node.js 22.

```bash
export AWS_REGION=ap-northeast-2
export STACK_NAME=wok-ai
export AUTH_SECRET='replace-with-a-long-random-secret'
./scripts/deploy-aws.sh
```

The stack creates:

- one DynamoDB table (`PK`, `SK`, `GSI1`, `GSI2`, TTL)
- an S3 bucket for Drive files (CORS enabled)
- an S3 + CloudFront site for the built frontend
- an API Gateway HTTP API v2 + Node.js 22 Lambda for `/api/*`

Lambda uses `http-lambda`, `database-dynamodb`, `storage-s3` (presigned URLs), and `auth-session`.

AWS 배포:

```bash
export AWS_REGION=ap-northeast-2
./scripts/deploy-aws.sh
```

배포가 끝나면 출력된 CloudFront URL을 엽니다. 첫 Lambda 호출 때 한빛테크 데모 데이터가 시드됩니다.

## Architecture

Wok.AI follows Vibe Prefab: **Things + Components + Program message queue**. Catalog components are imported, not copied.

| Layer | Local / tests | AWS |
|---|---|---|
| HTTP | `http-server` / `http-memory` | `http-lambda` |
| Database | `database-memory` | `database-dynamodb` |
| Files | `storage-memory` | `storage-s3` |
| Auth | `auth-session` (PBKDF2 + HMAC-SHA256 JWT) | same |
| UI | `ui-dom` in the browser, `ui-memory` in tests | CloudFront static HTML |

App-specific components live in `apps/wok/components/`. Browser Things are in `apps/wok/things.ts`. Server Things are in `apps/wok/server-things.ts`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local workspace server |
| `npm run build` | `apps/wok/dist/wok.html` and Lambda bundle |
| `npm test` | Headless tests |
| `npm run typecheck` | TypeScript |
| `npm run manifest -- apps/wok/components/<name>` | Generate `component.json` |

## Phase 2

See the feature matrix for Mail, Minutes, OKR, Forms, and Workplace depth, plus recommended Vibe Prefab additions (GSI queries, richer storage keys, realtime).
