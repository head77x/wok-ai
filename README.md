# Wok.AI

**Wok.AI** is a free, open-source, Korean-first collaboration suite in the spirit of Lark. It is built with [Vibe Prefab](https://github.com/head77x/vibe-prefab) and is ready to run locally or deploy to **AWS Lambda + DynamoDB + S3**.

Wok.AI는 메신저, 문서, 위키, 베이스, 캘린더, 할 일, 드라이브, 승인, 조직도를 한 워크스페이스에서 다루는 한국어 우선 오픈소스 협업 도구입니다.

- License: [Apache-2.0](LICENSE)
- Feature checklist: [docs/lark-feature-matrix.md](docs/lark-feature-matrix.md)
- Demo tenant: **한빛테크**
- Demo: **데모 워크스페이스 둘러보기** (`jimin@hanbit.wok`)
- Sign in: enter an email, then the 6-digit code. New emails create a workspace after a short setup. Wok.AI is free to use; hosted ECM capacity may need a Pro plan, and BYOS keeps ECM free.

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

브라우저에서 http://127.0.0.1:8787 을 엽니다. 이메일을 입력하면 6자리 인증 코드가 발송되고, 기존 계정은 바로 로그인되며 새 이메일은 짧은 워크스페이스 설정으로 이어집니다. 데모는 **데모 워크스페이스 둘러보기**로 엽니다. 로컬에서는 인증 메일이 `email-memory`에 기록됩니다. Wok.AI는 무료로 시작하며, 클라우드 ECM 용량에 따라 Pro 유료 요금제가 필요할 수 있습니다. ECM도 고객 본인 스토리지(BYOS)를 쓰면 무료입니다. `Cmd/Ctrl+K` 로 통합 검색을 엽니다. 데스크톱은 아이콘 레일·사이드바·본문의 3열 워크스페이스이고, 768px 미만에서는 상단 헤더·단일 화면·하단 탭(메신저, 문서, 캘린더, 할 일, 더보기)으로 바뀝니다.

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

Lambda uses `http-lambda`, `database-dynamodb`, `storage-s3` (presigned URLs), `email-ses`, `auth-otp`, and `auth-session`. OTP rows live in the same DynamoDB table (`PK`/`SK`, TTL attribute `ttl`).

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
| Auth | `auth-otp` + `auth-session` (email OTP + HMAC-SHA256 JWT) | same |
| Email | `email-memory` | `email-ses` |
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
