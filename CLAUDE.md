# CLAUDE.md

이 저장소는 **Wok.AI** — 무료 오픈소스 한국어 Lark 대응 협업 스위트 — 를 [Vibe Prefab](https://github.com/head77x/vibe-prefab)(`vibe-prefab` 패키지)으로 만든다.
Component·Thing·Program 코드 규약의 원문은 `node_modules/vibe-prefab/ARCHITECTURE.md`이고, 이 문서와 다르면 그쪽을 따른다. 처음 작업할 때 읽는다.

## 먼저 읽을 것 (AI용)

Vibe Prefab의 목적은 AI가 같은 코드를 다시 쓰지 않고 검증된 Component를 골라 조합해 앱을 만들게 하는 것이다. 새 코드는 이 앱에만 있는 부분에만 쓴다.

1. `node_modules/vibe-prefab/llms.txt`: 무엇을 어떤 순서로 읽는지
2. `node_modules/vibe-prefab/docs/ai-guide.md`: 모델, 조립 순서, 완성된 작은 예제, 규칙, 흔한 실수
3. `node_modules/vibe-prefab/docs/components.md`: 모든 Component 한 줄 요약과 둘 위치(Thing·key), 태그별·인터페이스별 목록
4. 고른 Component만 `node_modules/vibe-prefab/docs/components/<name>.md`에서 properties·actions·회신을 확인한다.
   문서에 없는 Component·property·action 이름을 지어내지 않는다.
5. `vibe-prefab` 태그를 올릴 때는 `node_modules/vibe-prefab/docs/migration.md`: 버전마다 깨지는 것과 대신 쓸 것, 업그레이드 순서

## vibe-prefab 업그레이드

1. `package.json`에서 지금 태그(또는 `main`)를 확인하고, 새 버전의 `docs/migration.md`에서 지금 버전부터 목표 태그까지의 절을 오래된 것부터 모두 읽는다.
2. 태그를 올리고 `npm install`, `npm run typecheck`. 타입 오류는 migration.md의 "대신 쓸 것"으로 고친다.
3. Thing 구성(`apps/wok/things.ts`, `apps/wok/server-things.ts`)을 바꾸고, 앱이 저장해 둔 데이터의 모양이 바뀌었으면 불러올 때 한 번 변환한다.
4. 새 버전으로 필요 없어진 우회 코드를 걷어낸다.
5. `npm test`와 브라우저 스모크 테스트를 통과시키고, 이 앱의 문서(CLAUDE.md, README)도 새 API에 맞춘다.

프레임워크를 이 앱에 맞추지 않는다. 앱을 새 프레임워크에 맞춘다. 새 프레임워크로 안 되는 것이 있으면 vibe-prefab을 고친다(아래 프레임워크 우선 원칙).

## 저장소와 라이선스

- 이 저장소의 앱 코드는 Apache License 2.0이다(`LICENSE`, `NOTICE`).
- `vibe-prefab`은 Apache License 2.0이다. 앱을 배포할 때는 Vibe Prefab의 저작권·라이선스 고지(`node_modules/vibe-prefab/NOTICE`, `LICENSE`)가 함께 가야 한다.
  - `vibe-prefab/tools/single-html.mjs`로 만든 단일 HTML은 고지를 번들 끝에 자동으로 넣는다.
  - esbuild로 직접 브라우저 번들을 만들 때는 `legalComments: "eof"`를 쓴다(`"none"`은 고지를 지운다).
- `vibe-prefab`의 파일을 이 저장소로 복사해서 고치지 않는다. 범용 Component가 새로 필요하거나 고쳐야 하면
  vibe-prefab 저장소에 먼저 반영하고, 이 저장소 `package.json`의 `vibe-prefab` 참조를 올린다.

## 개발 방식: 탑다운 (Top-down)

모듈을 먼저 설계해 놓고 조합하는 상향식이 아니라,
**최종 애플리케이션에서 출발해 필요한 만큼만 모듈로 쪼개 나가는** 방식으로 개발한다.

1. **최종 앱을 먼저 정한다.** Wok.AI 워크스페이스(메신저, 문서, 위키, 베이스, 캘린더, 할 일, 드라이브, 승인, 조직도).
2. **분해 계획을 세운다.** 앱을 Thing과 Component로 나누고, 먼저 vibe-prefab 카탈로그에 쓸 수 있는 Component가 있는지 찾는다.
3. **Component로 구현한다.** 앱 전용 Component는 `apps/wok/components/<name>/`에 둔다.
   `component.json` + `index.ts`로 만들고, `component.json`은 손으로 쓰지 않고 `npm run manifest -- apps/wok/components/<name>`로 index.ts에서 생성한다.
4. **Thing과 Program으로 조립해 최종 앱을 검증한다.** 조립은 `apps/wok/things.ts`(브라우저)와 `apps/wok/server-things.ts`(Node)에 데이터로 적는다.
5. **반복한다.** 기존 Component를 최대한 재사용하고, 부족한 것만 추가한다.

## 코드 규약: Component · Thing · Program

1. 하나 이상의 함수가 모여 이루어진 것을 **Component**라고 부른다.
2. 하나 이상의 Component로 이루어진 것을 **Thing**이라고 부른다.
3. 하나 이상의 Thing으로 이루어진 것을 **Program**이라고 부른다.
4. Component는 변수 형태인 **properties**와, 내부에서 실행되는 **actions**로 이루어진다.
   - properties = public 필드이고, 모두 기본값을 가진다. actions = public 메서드이고, payload 객체 하나를 받는다.
   - 내부 상태와 헬퍼는 반드시 `#private`으로 둔다. public으로 둔 것은 전부 계약이고, `component.json`과 정확히 일치해야 한다.
5. Component의 생성과 소멸은 TypeScript의 메모리 관리에 맡긴다. 대신 예약 함수 `start()`, `update(dt)`, `destroy()`는 Program이 자동으로 호출한다.
6. Component 간 통신은 **다른 Component의 action을 호출하는 것만** 허용한다. **return은 없다.**
   - 값을 읽을 때는 **회신 호출**을 쓴다. `this.replyTo("onX", context)`를 담아 요청하면, 상대가 `this.reply(reply, 값)`으로 내 `onX`를 호출해 준다.
   - 의존 대상은 `Address` 형태의 property로 받는다.
   - 실패는 `{ error }` 회신으로 알린다.

## 모듈 재사용 규칙과 프레임워크 우선 원칙

1. **변형을 만들지 않는다.** 일부 인자가 맞지 않는다는 이유로 별도의 함수, 클래스, 래퍼, 인터페이스, 또는 "거의 같은" 새 Component를 추가하지 않는다.
2. **앱에서 우회 코드를 만들지 않는다.** 동작하지 않는 기능 대신 다른 컨트롤을 쓰거나, 프레임워크가 해야 할 일을 앱 Component가 대신하거나, 프레임워크 코드를 복사해 고쳐 쓰지 않는다.
3. **vibe-prefab에서 고친다.** 버그는 원인 Component를 고치고 그 버그를 잡는 테스트를 함께 넣는다.
4. **급하게 앱을 먼저 내야 해서 임시로 피해 가야 한다면** 사용자와 먼저 합의하고, 그 자리에 프레임워크 쪽 수정을 적어 두고, 태그가 나오면 바로 걷어낸다.

## 구조 메모

- **범용 Component**는 특정 앱의 개념을 모른다. 앱 이름이나 Wok.AI 고유 개념(메신저 채널, 결재 양식 등)이 들어가면 앱 전용 Component다.
- **Node 전용 Component**(`http-server`, `http-lambda`, `database-dynamodb`, `storage-s3`)는 브라우저 번들에 넣지 않는다. 서버 Things는 `apps/wok/server-things.ts`에 둔다.
- **호스트 엔트리**(`web/main.ts`, `server/dev.ts`, `server/lambda.ts`)는 플랫폼 Component를 고르고 Program을 만드는 일만 한다.
- **단일 HTML 빌드**: `vibe-prefab/tools/single-html.mjs`를 쓴다. 라이선스 고지는 번들 끝에 남긴다.
- **앱은 필요한 Component만 직접 import한다.**
- **예약 함수 이름과 겹치는 action을 만들지 않는다.** 속성 변경 action은 `update`가 아니라 `setProps`로 짓는다.

## 작업 규칙

- 변경 후에는 `npm run typecheck`, `npm test`, `npm run build`를 실행해 통과를 확인한다.

## 명령어

```bash
npm install                # vibe-prefab과 빌드 도구 설치
npm run dev                # 로컬 http-server + 메모리 DB/스토리지, 한국어 데모 시드
npm test                   # 빌드 후 헤드리스 UI·API 테스트
npm run typecheck          # 타입 검사
npm run build              # apps/wok/dist/wok.html (Tailwind CSS 포함) 및 Lambda 번들
npm run manifest -- apps/wok/components/<name>
```
