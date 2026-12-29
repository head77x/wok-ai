import type { DatabaseItem } from "vibe-prefab/interfaces/database.js";
import { gsiSearch, gsiUser, pk, sk, TENANT } from "./keys.js";

export const DEMO_PASSWORD = "wok1234";

export type SeedUser = {
  id: string;
  email: string;
  name: string;
  title: string;
  deptId: string;
  role: "admin" | "manager" | "member";
  presence: "online" | "busy" | "away" | "offline";
  phone: string;
};

export const SEED_USERS: SeedUser[] = [
  { id: "u-jimin", email: "jimin@hanbit.wok", name: "한지민", title: "워크스페이스 관리자", deptId: "d-root", role: "admin", presence: "online", phone: "010-1000-1001" },
  { id: "u-seojun", email: "seojun@hanbit.wok", name: "박서준", title: "제품 리드", deptId: "d-product", role: "manager", presence: "online", phone: "010-1000-1002" },
  { id: "u-haneul", email: "haneul@hanbit.wok", name: "이하늘", title: "프로덕트 디자이너", deptId: "d-design", role: "member", presence: "busy", phone: "010-1000-1003" },
  { id: "u-yujin", email: "yujin@hanbit.wok", name: "최유진", title: "백엔드 엔지니어", deptId: "d-eng", role: "member", presence: "online", phone: "010-1000-1004" },
  { id: "u-minho", email: "minho@hanbit.wok", name: "정민호", title: "피플 파트너", deptId: "d-people", role: "manager", presence: "away", phone: "010-1000-1005" },
  { id: "u-soyeon", email: "soyeon@hanbit.wok", name: "윤소연", title: "세일즈 매니저", deptId: "d-sales", role: "member", presence: "offline", phone: "010-1000-1006" },
];

const T = pk.tenant();

function item(partial: DatabaseItem): DatabaseItem {
  return { tenant: TENANT, ...partial };
}

/** Demo workspace items. Password hashes are filled in by the API after auth-session.hashPassword. */
export function seedItems(passwordHashes: Record<string, string>): DatabaseItem[] {
  const items: DatabaseItem[] = [];

  items.push(item({
    PK: T, SK: sk.meta, kind: "tenant", name: "한빛테크", locale: "ko",
    ...gsiSearch("tenant", TENANT),
  }));
  items.push(item({
    PK: T, SK: sk.workspace, kind: "workspace",
    usageType: "business", orgName: "한빛테크", orgSize: "11–50명", industry: "IT / 소프트웨어",
    region: "대한민국", storageMode: "hosted", plan: "free", createdAt: "2026-12-01T00:00:00.000Z",
    name: "한빛테크",
    ...gsiSearch("workspace", TENANT),
  }));

  const depts = [
    { id: "d-root", name: "한빛테크", parentId: "" },
    { id: "d-product", name: "제품", parentId: "d-root" },
    { id: "d-design", name: "디자인", parentId: "d-root" },
    { id: "d-eng", name: "엔지니어링", parentId: "d-root" },
    { id: "d-people", name: "피플", parentId: "d-root" },
    { id: "d-sales", name: "세일즈", parentId: "d-root" },
  ];
  for (const dept of depts) {
    items.push(item({ PK: T, SK: sk.dept(dept.id), kind: "dept", ...dept, ...gsiSearch("dept", dept.id) }));
  }

  for (const user of SEED_USERS) {
    items.push(item({
      PK: T, SK: sk.user(user.id), kind: "user", ...user,
      passwordHash: passwordHashes[user.id] ?? "",
      ...gsiUser(user.id, "PROFILE", user.id),
      ...gsiSearch("user", user.id),
      searchTitle: user.name, searchBody: `${user.title} ${user.email} ${user.phone}`,
    }));
    items.push({
      PK: pk.global(), SK: sk.email(user.email), kind: "email-index",
      tenant: TENANT, userId: user.id, email: user.email,
    });
  }

  const channels = [
    { id: "c-general", name: "일반", type: "group", topic: "한빛테크 전체 공지와 잡담", memberIds: SEED_USERS.map((u) => u.id) },
    { id: "c-product", name: "제품", type: "group", topic: "로드맵, 스펙, 출시", memberIds: ["u-jimin", "u-seojun", "u-haneul", "u-yujin"] },
    { id: "c-design", name: "디자인", type: "group", topic: "Wok.AI 비주얼과 사용성", memberIds: ["u-jimin", "u-haneul", "u-seojun"] },
    { id: "c-eng", name: "엔지니어링", type: "group", topic: "배포, 장애, 코드 리뷰", memberIds: ["u-jimin", "u-yujin", "u-seojun"] },
    { id: "dm-jimin-seojun", name: "박서준", type: "dm", topic: "", memberIds: ["u-jimin", "u-seojun"] },
    { id: "dm-jimin-haneul", name: "이하늘", type: "dm", topic: "", memberIds: ["u-jimin", "u-haneul"] },
  ];
  for (const channel of channels) {
    items.push(item({
      PK: T, SK: sk.channel(channel.id), kind: "channel", ...channel,
      ...gsiSearch("channel", channel.id), searchTitle: channel.name, searchBody: channel.topic,
    }));
    for (const userId of channel.memberIds) {
      items.push(item({
        PK: pk.channel(channel.id), SK: sk.member(userId), kind: "member", channelId: channel.id, userId,
        ...gsiUser(userId, "CHANNEL", channel.id),
      }));
    }
  }

  const messages: Array<{ id: string; channelId: string; authorId: string; text: string; createdAt: string; threadId?: string; reactions?: Record<string, string[]>; pinned?: boolean; urgent?: boolean }> = [
    { id: "m1", channelId: "c-general", authorId: "u-jimin", text: "한빛테크 Wok.AI 워크스페이스에 오신 것을 환영합니다. 궁금한 점은 언제든 물어봐 주세요.", createdAt: "2026-12-21T09:00:00.000Z", pinned: true },
    { id: "m2", channelId: "c-general", authorId: "u-minho", text: "이번 주 금요일 오후 4시에 연말 타운홀이 있습니다. 캘린더 초대를 확인해 주세요.", createdAt: "2026-12-21T09:12:00.000Z", reactions: { "👍": ["u-jimin", "u-seojun"] } },
    { id: "m3", channelId: "c-product", authorId: "u-seojun", text: "@이하늘 베이스 CRM 칸반 시안 오늘 중으로 공유 부탁해요.", createdAt: "2026-12-22T01:20:00.000Z" },
    { id: "m4", channelId: "c-product", authorId: "u-haneul", text: "네, 오후 3시 전에 문서에 올려둘게요.", createdAt: "2026-12-22T01:24:00.000Z", threadId: "m3" },
    { id: "m5", channelId: "c-design", authorId: "u-haneul", text: "좌측 레일 아이콘 간격을 4px 줄인 시안을 드라이브에 올렸습니다.", createdAt: "2026-12-22T04:00:00.000Z" },
    { id: "m6", channelId: "c-eng", authorId: "u-yujin", text: "스테이징 Lambda 배포가 끝났습니다. /api/health 확인 부탁드려요.", createdAt: "2026-12-23T02:10:00.000Z", urgent: true },
    { id: "m7", channelId: "dm-jimin-seojun", authorId: "u-seojun", text: "지민 님, 내일 오전 제품 싱크 30분만 가능할까요?", createdAt: "2026-12-23T08:40:00.000Z" },
    { id: "m8", channelId: "dm-jimin-seojun", authorId: "u-jimin", text: "좋아요. 10시에 캘린더에 넣어둘게요.", createdAt: "2026-12-23T08:42:00.000Z" },
    { id: "m9", channelId: "c-general", authorId: "u-soyeon", text: "신규 고객 미팅 노트는 위키 '세일즈 플레이북'에 정리해 두었습니다.", createdAt: "2026-12-24T00:15:00.000Z" },
  ];
  for (const message of messages) {
    items.push(item({
      PK: pk.channel(message.channelId), SK: sk.message(message.createdAt, message.id), kind: "message",
      ...message, edited: false, deleted: false, attachments: [],
      reactions: message.reactions ?? {}, threadId: message.threadId ?? "", pinned: message.pinned ?? false, urgent: message.urgent ?? false,
      ...gsiSearch("message", message.id), searchTitle: message.text.slice(0, 40), searchBody: message.text,
    }));
  }

  const docs = [
    {
      id: "doc-welcome", title: "Wok.AI 시작하기", ownerId: "u-jimin", updatedAt: "2026-12-22T03:00:00.000Z",
      tree: docTree("Wok.AI 시작하기", [
        "한빛테크 팀은 메신저, 문서, 위키, 베이스, 캘린더, 할 일, 드라이브, 승인을 한곳에서 씁니다.",
        "왼쪽 레일에서 앱을 바꾸고, Cmd/Ctrl+K 로 메시지·문서·할 일·구성원을 한 번에 찾습니다.",
        "데모 계정은 jimin@hanbit.wok / wok1234 입니다.",
      ]),
    },
    {
      id: "doc-roadmap", title: "2027 1분기 제품 로드맵", ownerId: "u-seojun", updatedAt: "2026-12-23T06:00:00.000Z",
      tree: docTree("2027 1분기 제품 로드맵", [
        "1월: 메신저 스레드와 읽음 표시 안정화",
        "2월: 베이스 자동화와 승인 연동",
        "3월: 메일·회의록 Phase 2 착수",
      ]),
    },
  ];
  for (const doc of docs) {
    items.push(item({
      PK: T, SK: sk.doc(doc.id), kind: "doc", ...doc, wikiSpaceId: "", parentId: "",
      ...gsiSearch("doc", doc.id), searchTitle: doc.title, searchBody: doc.title,
    }));
    items.push(item({
      PK: pk.doc(doc.id), SK: sk.comment("cm1"), kind: "comment", id: "cm1", docId: doc.id,
      authorId: "u-haneul", text: "온보딩 문서가 清晰하고 좋아요. 한국어 예시가 더 있으면 좋겠습니다.".replace("清晰하고", "명확하고"),
      createdAt: "2026-12-22T05:00:00.000Z",
    }));
    items.push(item({
      PK: pk.doc(doc.id), SK: sk.version(doc.updatedAt, "v1"), kind: "version", id: "v1", docId: doc.id,
      title: doc.title, tree: doc.tree, createdAt: doc.updatedAt, authorId: doc.ownerId,
    }));
  }

  items.push(item({
    PK: T, SK: sk.wiki("wiki-handbook"), kind: "wiki", id: "wiki-handbook", name: "한빛 핸드북",
    description: "팀 운영 규칙과 플레이북", ...gsiSearch("wiki", "wiki-handbook"), searchTitle: "한빛 핸드북", searchBody: "팀 운영 규칙과 플레이북",
  }));
  const pages = [
    { id: "wp-home", spaceId: "wiki-handbook", parentId: "", title: "홈", docId: "doc-welcome" },
    { id: "wp-onboard", spaceId: "wiki-handbook", parentId: "wp-home", title: "온보딩", docId: "doc-welcome" },
    { id: "wp-sales", spaceId: "wiki-handbook", parentId: "wp-home", title: "세일즈 플레이북", docId: "doc-roadmap" },
  ];
  for (const page of pages) {
    items.push(item({
      PK: pk.wiki(page.spaceId), SK: sk.page(page.id), kind: "wiki-page", ...page,
      ...gsiSearch("wiki", page.id), searchTitle: page.title, searchBody: page.title,
    }));
  }

  items.push(item({
    PK: T, SK: sk.base("base-crm"), kind: "base", id: "base-crm", name: "고객 CRM",
    description: "파이프라인과 계정", ...gsiSearch("base", "base-crm"), searchTitle: "고객 CRM", searchBody: "파이프라인과 계정",
  }));
  items.push(item({
    PK: pk.base("base-crm"), SK: sk.table("tbl-accounts"), kind: "base-table", id: "tbl-accounts", baseId: "base-crm", name: "계정",
    fields: [
      { id: "f-name", name: "이름", type: "text" },
      { id: "f-stage", name: "단계", type: "singleSelect", options: ["리드", "미팅", "제안", "계약"] },
      { id: "f-amount", name: "예상 금액", type: "number" },
      { id: "f-owner", name: "담당", type: "person" },
      { id: "f-close", name: "마감", type: "date" },
      { id: "f-hot", name: "우선", type: "checkbox" },
      { id: "f-url", name: "링크", type: "url" },
      { id: "f-tags", name: "태그", type: "multiSelect", options: ["공공", "제조", "스타트업"] },
    ],
    view: "grid",
  }));
  const records = [
    { id: "rec-1", values: { "f-name": "세종클라우드", "f-stage": "제안", "f-amount": 48000000, "f-owner": "u-soyeon", "f-close": "2027-01-20", "f-hot": true, "f-url": "https://sejong.example", "f-tags": ["공공"] } },
    { id: "rec-2", values: { "f-name": "한강모빌리티", "f-stage": "미팅", "f-amount": 22000000, "f-owner": "u-seojun", "f-close": "2027-02-02", "f-hot": false, "f-url": "https://hangang.example", "f-tags": ["제조"] } },
    { id: "rec-3", values: { "f-name": "도담랩스", "f-stage": "리드", "f-amount": 9000000, "f-owner": "u-jimin", "f-close": "2027-01-08", "f-hot": true, "f-url": "https://dodam.example", "f-tags": ["스타트업"] } },
    { id: "rec-4", values: { "f-name": "푸른병원", "f-stage": "계약", "f-amount": 61000000, "f-owner": "u-soyeon", "f-close": "2026-12-30", "f-hot": false, "f-url": "https://pureun.example", "f-tags": ["공공"] } },
  ];
  for (const record of records) {
    items.push(item({
      PK: pk.table("tbl-accounts"), SK: sk.record(record.id), kind: "base-record", tableId: "tbl-accounts", ...record,
      ...gsiSearch("record", record.id), searchTitle: String(record.values["f-name"]), searchBody: JSON.stringify(record.values),
    }));
  }

  const calendars = [
    { id: "personal", name: "내 캘린더", color: "#3370ff", ownerId: "u-jimin", visible: true },
    { id: "team", name: "팀 일정", color: "#0ea5e9", ownerId: "u-jimin", visible: true },
    { id: "product", name: "제품·출시", color: "#10b981", ownerId: "u-seojun", visible: true },
    { id: "company", name: "회사 행사/공휴일", color: "#f59e0b", ownerId: "u-minho", visible: true },
  ];
  for (const calendar of calendars) {
    items.push(item({
      PK: T, SK: sk.calendar(calendar.id), kind: "calendar", ...calendar,
      ...gsiSearch("calendar", calendar.id), searchTitle: calendar.name, searchBody: calendar.name,
    }));
  }

  const events = [
    {
      id: "ev-townhall", title: "연말 타운홀", start: "2026-12-26T16:00:00+09:00", end: "2026-12-26T17:00:00+09:00",
      allDay: false, calendar: "company", calendarId: "company", color: "#f59e0b", recurrence: "",
      location: "한빛테크 라운지", videoLink: "https://meet.wok.ai/townhall", reminder: 30,
      description: "2026년을 돌아보고 2027년 계획을 공유합니다. 라운지와 온라인으로 함께합니다.",
      attendees: SEED_USERS.map((u) => u.id), rsvp: { "u-jimin": "accepted", "u-seojun": "accepted", "u-haneul": "tentative" } as Record<string, string>,
      ownerId: "u-minho", busy: "busy", visibility: "public",
    },
    {
      id: "ev-standup", title: "엔지니어링 스탠드업", start: "2026-12-29T09:30:00+09:00", end: "2026-12-29T09:45:00+09:00",
      allDay: false, calendar: "team", calendarId: "team", color: "#0ea5e9", recurrence: "weekdays",
      location: "온라인", videoLink: "https://meet.wok.ai/eng-standup", reminder: 10,
      description: "어제 한 일, 오늘 할 일, 막힌 점을 짧게 공유합니다.",
      attendees: ["u-jimin", "u-yujin", "u-seojun"], rsvp: { "u-jimin": "accepted", "u-yujin": "accepted" } as Record<string, string>,
      ownerId: "u-yujin", busy: "busy", visibility: "default",
    },
    {
      id: "ev-sync", title: "제품 싱크", start: "2026-12-29T10:00:00+09:00", end: "2026-12-29T10:30:00+09:00",
      allDay: false, calendar: "team", calendarId: "team", color: "#0ea5e9", recurrence: "weekly",
      location: "제품 회의실 A", videoLink: "https://meet.wok.ai/product-sync", reminder: 10,
      description: "로드맵, 스펙, 출시 일정을 맞춥니다.",
      attendees: ["u-jimin", "u-seojun", "u-haneul"], rsvp: { "u-jimin": "accepted", "u-seojun": "accepted" } as Record<string, string>,
      ownerId: "u-jimin", busy: "busy", visibility: "default",
    },
    {
      id: "ev-design", title: "디자인 리뷰", start: "2026-12-29T10:00:00+09:00", end: "2026-12-29T11:00:00+09:00",
      allDay: false, calendar: "product", calendarId: "product", color: "#10b981", recurrence: "",
      location: "디자인 스튜디오", videoLink: "https://meet.wok.ai/design-review", reminder: 10,
      description: "캘린더 모바일 레이아웃과 일정 카드 시안을 검토합니다.",
      attendees: ["u-jimin", "u-haneul", "u-seojun"], rsvp: { "u-haneul": "accepted", "u-jimin": "tentative" } as Record<string, string>,
      ownerId: "u-haneul", busy: "busy", visibility: "default",
    },
    {
      id: "ev-focus", title: "집중 업무", start: "2026-12-29", end: "2026-12-30",
      allDay: true, calendar: "personal", calendarId: "personal", color: "#3370ff", recurrence: "",
      location: "", videoLink: "", reminder: 0, description: "방해 금지. 캘린더 패리티 작업을 마무리합니다.",
      attendees: ["u-jimin"], rsvp: { "u-jimin": "accepted" } as Record<string, string>,
      ownerId: "u-jimin", busy: "busy", visibility: "private",
    },
    {
      id: "ev-seojun-private", title: "서준 개인 면담 준비", start: "2026-12-30T14:00:00+09:00", end: "2026-12-30T15:00:00+09:00",
      allDay: false, calendar: "personal", calendarId: "personal", color: "#3370ff", recurrence: "",
      location: "", videoLink: "", reminder: 10, description: "개인 일정",
      attendees: ["u-seojun"], rsvp: { "u-seojun": "accepted" } as Record<string, string>,
      ownerId: "u-seojun", busy: "busy", visibility: "private",
    },
    {
      id: "ev-sales", title: "세종클라우드 제안 미팅", start: "2026-12-30T11:00:00+09:00", end: "2026-12-30T12:00:00+09:00",
      allDay: false, calendar: "team", calendarId: "team", color: "#0ea5e9", recurrence: "",
      location: "고객사 회의실", videoLink: "https://meet.wok.ai/sejong", reminder: 30,
      description: "제안서 일정과 도입 범위를 확인합니다.",
      attendees: ["u-jimin", "u-soyeon"], rsvp: { "u-soyeon": "accepted", "u-jimin": "accepted" } as Record<string, string>,
      ownerId: "u-soyeon", busy: "busy", visibility: "default",
    },
    {
      id: "ev-nye", title: "신정 휴무", start: "2027-01-01", end: "2027-01-02",
      allDay: true, calendar: "company", calendarId: "company", color: "#f59e0b", recurrence: "yearly",
      location: "", videoLink: "", reminder: 1440, description: "회사 휴무일입니다.",
      attendees: SEED_USERS.map((u) => u.id), rsvp: {} as Record<string, string>,
      ownerId: "u-minho", busy: "free", visibility: "public",
    },
  ];
  for (const event of events) {
    items.push(item({
      PK: T, SK: sk.event(event.id), kind: "event", ...event,
      ...gsiSearch("event", event.id), searchTitle: event.title, searchBody: `${event.title} ${event.location} ${event.description}`,
    }));
  }

  const tasks = [
    { id: "t-rail", listId: "inbox", title: "레일 아이콘 간격 QA", status: "doing", assigneeId: "u-haneul", due: "2026-12-29", priority: "high", parentId: "", description: "라이트/다크 모두 확인" },
    { id: "t-seed", listId: "inbox", title: "한국어 데모 시드 점검", status: "todo", assigneeId: "u-yujin", due: "2026-12-30", priority: "medium", parentId: "", description: "메시지·문서·승인 데이터" },
    { id: "t-sam", listId: "ops", title: "SAM 배포 리허설", status: "todo", assigneeId: "u-jimin", due: "2026-12-31", priority: "high", parentId: "", description: "Lambda + DynamoDB + S3" },
    { id: "t-sam-sub", listId: "ops", title: "CloudFront 캐시 무효화 확인", status: "todo", assigneeId: "u-yujin", due: "2026-12-31", priority: "low", parentId: "t-sam", description: "" },
    { id: "t-done", listId: "inbox", title: "워크스페이스 이름 확정", status: "done", assigneeId: "u-seojun", due: "2026-12-20", priority: "medium", parentId: "", description: "한빛테크" },
  ];
  for (const task of tasks) {
    items.push(item({
      PK: T, SK: sk.task(task.id), kind: "task", ...task,
      ...gsiUser(task.assigneeId, "TASK", task.id),
      ...gsiSearch("task", task.id), searchTitle: task.title, searchBody: task.description,
    }));
  }

  const nodes = [
    { id: "n-root", parentId: "", name: "드라이브", type: "folder", mime: "", size: 0, starred: false, trashed: false, ownerId: "u-jimin", storageKey: "" },
    { id: "n-design", parentId: "n-root", name: "디자인", type: "folder", mime: "", size: 0, starred: true, trashed: false, ownerId: "u-haneul", storageKey: "" },
    { id: "n-spec", parentId: "n-design", name: "레일-스펙.txt", type: "file", mime: "text/plain", size: 48, starred: false, trashed: false, ownerId: "u-haneul", storageKey: "file-n-spec" },
    { id: "n-hr", parentId: "n-root", name: "피플", type: "folder", mime: "", size: 0, starred: false, trashed: false, ownerId: "u-minho", storageKey: "" },
    { id: "n-old", parentId: "n-root", name: "지난-행사.png", type: "file", mime: "image/png", size: 12, starred: false, trashed: true, ownerId: "u-jimin", storageKey: "file-n-old" },
  ];
  for (const node of nodes) {
    items.push(item({
      PK: pk.drive(), SK: sk.node(node.id), kind: "drive", ...node, shareToken: node.type === "file" ? `share-${node.id}` : "",
      ...gsiSearch("file", node.id), searchTitle: node.name, searchBody: node.name,
    }));
  }

  const approvals = [
    {
      id: "ap-leave", template: "휴가 신청", title: "연차 휴가 신청 (12/31)", requesterId: "u-haneul", status: "pending",
      body: "12월 31일 연차 1일을 신청합니다.", currentStep: 0,
      steps: [
        { role: "manager", userId: "u-seojun", status: "pending", comment: "" },
        { role: "people", userId: "u-minho", status: "waiting", comment: "" },
      ],
      trail: [{ at: "2026-12-24T01:00:00.000Z", userId: "u-haneul", action: "submit", comment: "연차 신청" }],
    },
    {
      id: "ap-expense", template: "지출 결의", title: "고객 미팅 식대", requesterId: "u-soyeon", status: "approved",
      body: "세종클라우드 미팅 식대 86,000원", currentStep: 1,
      steps: [
        { role: "manager", userId: "u-jimin", status: "approved", comment: "확인했습니다" },
      ],
      trail: [
        { at: "2026-12-20T02:00:00.000Z", userId: "u-soyeon", action: "submit", comment: "" },
        { at: "2026-12-20T04:00:00.000Z", userId: "u-jimin", action: "approve", comment: "확인했습니다" },
      ],
    },
    {
      id: "ap-buy", template: "구매 요청", title: "디자인 태블릿 구매", requesterId: "u-haneul", status: "pending",
      body: "프로덕트 디자인용 태블릿 1대", currentStep: 0,
      steps: [{ role: "manager", userId: "u-jimin", status: "pending", comment: "" }],
      trail: [{ at: "2026-12-23T07:00:00.000Z", userId: "u-haneul", action: "submit", comment: "" }],
    },
    {
      id: "ap-general", template: "일반 품의", title: "타운홀 케이터링 품의", requesterId: "u-minho", status: "rejected",
      body: "외부 케이터링 견적이 예산을 초과합니다.", currentStep: 0,
      steps: [{ role: "admin", userId: "u-jimin", status: "rejected", comment: "내부 케이터링으로 조정해 주세요" }],
      trail: [
        { at: "2026-12-18T01:00:00.000Z", userId: "u-minho", action: "submit", comment: "" },
        { at: "2026-12-18T06:00:00.000Z", userId: "u-jimin", action: "reject", comment: "내부 케이터링으로 조정해 주세요" },
      ],
    },
  ];
  for (const approval of approvals) {
    items.push(item({
      PK: T, SK: sk.approval(approval.id), kind: "approval", ...approval, createdAt: approval.trail[0]?.at ?? "",
      ...gsiSearch("approval", approval.id), searchTitle: approval.title, searchBody: `${approval.template} ${approval.body}`,
    }));
  }

  items.push(item({ PK: T, SK: sk.mail("mail-1"), kind: "mail", id: "mail-1", folder: "inbox", from: "partner@sejong.example", to: "jimin@hanbit.wok", subject: "제안서 검토 요청", body: "첨부한 제안서 일정을 확인 부탁드립니다.", unread: true, createdAt: "2026-12-24T02:00:00.000Z", ...gsiSearch("mail", "mail-1"), searchTitle: "제안서 검토 요청", searchBody: "제안서" }));
  items.push(item({ PK: T, SK: sk.mail("mail-2"), kind: "mail", id: "mail-2", folder: "inbox", from: "minho@hanbit.wok", to: "jimin@hanbit.wok", subject: "타운홀 진행 순서", body: "오프닝, 제품 데모, Q&A 순입니다.", unread: false, createdAt: "2026-12-23T09:00:00.000Z", ...gsiSearch("mail", "mail-2"), searchTitle: "타운홀 진행 순서", searchBody: "타운홀" }));
  items.push(item({ PK: T, SK: sk.minutes("min-1"), kind: "minutes", id: "min-1", title: "제품 위클리 회의록", body: "칸반 뷰를 이번 스프린트에 넣기로 했습니다.", createdAt: "2026-12-22T02:00:00.000Z", ...gsiSearch("minutes", "min-1"), searchTitle: "제품 위클리 회의록", searchBody: "칸반" }));
  items.push(item({ PK: T, SK: sk.okr("okr-1"), kind: "okr", id: "okr-1", objective: "Wok.AI Phase 1을 팀이 매일 쓰게 한다", progress: 62, ownerId: "u-seojun", keyResults: ["주간 활성 사용자 20명", "메신저 메시지 200건", "승인 처리 시간 1일 이내"], ...gsiSearch("okr", "okr-1"), searchTitle: "Wok.AI Phase 1을 팀이 매일 쓰게 한다", searchBody: "OKR" }));
  items.push(item({ PK: T, SK: sk.form("form-1"), kind: "form", id: "form-1", title: "타운홀 참석 조사", fields: ["이름", "참석 여부", "질문"], responses: 4, ...gsiSearch("form", "form-1"), searchTitle: "타운홀 참석 조사", searchBody: "설문" }));
  items.push(item({ PK: T, SK: sk.notice("nt-1"), kind: "notice", id: "nt-1", title: "연말 타운홀 안내", body: "12월 26일 오후 4시, 라운지와 온라인으로 진행합니다.", createdAt: "2026-12-21T00:00:00.000Z", ...gsiSearch("notice", "nt-1"), searchTitle: "연말 타운홀 안내", searchBody: "타운홀" }));

  return items;
}

export function seedFiles(): Array<{ key: string; text: string }> {
  return [
    { key: "file-n-spec", text: "레일 아이콘 간격 8px, 선택 시 강조색 #3370ff" },
    { key: "file-n-old", text: "trashed-placeholder" },
  ];
}

export type StarterWorkspace = {
  tenant: string;
  usageType: "business" | "personal";
  orgName: string;
  orgSize: string;
  industry: string;
  region: string;
  storageMode: "hosted" | "byos";
  marketingOptIn: boolean;
  createdAt: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    name: string;
    title: string;
    phone: string;
    passwordHash?: string;
  };
};

/** Clean starter items for a newly onboarded tenant. */
export function starterItems(workspace: StarterWorkspace): DatabaseItem[] {
  const tenant = workspace.tenant;
  const T = pk.tenant(tenant);
  const user = workspace.user;
  const orgName = workspace.orgName;
  const generalId = `${tenant}-general`;
  const noticeId = `${tenant}-notice`;
  const docId = `${tenant}-welcome`;
  const createdAt = workspace.createdAt;
  const item = (partial: DatabaseItem): DatabaseItem => ({ tenant, ...partial });
  const items: DatabaseItem[] = [];

  items.push(item({
    PK: T, SK: sk.meta, kind: "tenant", name: orgName, locale: "ko",
    ...gsiSearch("tenant", tenant),
  }));
  items.push(item({
    PK: T, SK: sk.workspace, kind: "workspace",
    usageType: workspace.usageType, orgName, orgSize: workspace.orgSize, industry: workspace.industry,
    region: workspace.region, storageMode: workspace.storageMode, plan: "free",
    marketingOptIn: workspace.marketingOptIn, createdAt, name: orgName,
    ...gsiSearch("workspace", tenant),
  }));
  items.push(item({
    PK: T, SK: sk.dept("d-root"), kind: "dept", id: "d-root", name: orgName, parentId: "",
    ...gsiSearch("dept", `${tenant}-d-root`),
  }));
  items.push(item({
    PK: T, SK: sk.user(user.id), kind: "user",
    id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
    name: user.name, title: user.title, phone: user.phone, deptId: "d-root",
    role: "admin", presence: "online", passwordHash: user.passwordHash ?? "",
    ...gsiUser(user.id, "PROFILE", user.id),
    ...gsiSearch("user", user.id),
    searchTitle: user.name, searchBody: `${user.title} ${user.email} ${user.phone}`,
  }));
  items.push({
    PK: pk.global(), SK: sk.email(user.email), kind: "email-index",
    tenant, userId: user.id, email: user.email,
  });

  const channels = [
    { id: generalId, name: "일반", type: "group", topic: `${orgName} 전체 대화` },
    { id: noticeId, name: "공지", type: "group", topic: `${orgName} 공지` },
  ];
  for (const channel of channels) {
    items.push(item({
      PK: T, SK: sk.channel(channel.id), kind: "channel", ...channel, memberIds: [user.id],
      ...gsiSearch("channel", channel.id), searchTitle: channel.name, searchBody: channel.topic,
    }));
    items.push(item({
      PK: pk.channel(channel.id), SK: sk.member(user.id), kind: "member", channelId: channel.id, userId: user.id,
      ...gsiUser(user.id, "CHANNEL", channel.id),
    }));
  }

  const welcome = `${orgName} 워크스페이스에 오신 것을 환영합니다. #일반에서 대화를 시작하고, 문서와 캘린더, 할 일로 바로 협업을 이어가세요.`;
  items.push(item({
    PK: pk.channel(generalId), SK: sk.message(createdAt, `${tenant}-welcome-msg`), kind: "message",
    id: `${tenant}-welcome-msg`, channelId: generalId, authorId: user.id, text: welcome,
    threadId: "", createdAt, edited: false, deleted: false, reactions: {}, pinned: true, urgent: false, attachments: [],
    ...gsiSearch("message", `${tenant}-welcome-msg`), searchTitle: welcome.slice(0, 40), searchBody: welcome,
  }));
  items.push(item({
    PK: pk.channel(noticeId), SK: sk.message(createdAt, `${tenant}-notice-msg`), kind: "message",
    id: `${tenant}-notice-msg`, channelId: noticeId, authorId: user.id,
    text: `${orgName} 공지 채널입니다. 중요한 소식은 여기에 남겨 주세요.`,
    threadId: "", createdAt, edited: false, deleted: false, reactions: {}, pinned: true, urgent: false, attachments: [],
    ...gsiSearch("message", `${tenant}-notice-msg`), searchTitle: `${orgName} 공지`, searchBody: `${orgName} 공지 채널`,
  }));

  const docTitle = `${orgName} 워크스페이스 시작 가이드`;
  const tree = docTree(docTitle, [
    `${orgName} 워크스페이스가 준비되었습니다.`,
    "메신저, 문서, 캘린더, 할 일, 드라이브를 한곳에서 사용할 수 있습니다.",
    "Wok.AI는 무료로 시작할 수 있습니다. ECM 용량이 커지면 Pro 전환이 필요할 수 있고, 본인 스토리지(BYOS)를 연결하면 ECM도 무료입니다.",
  ]);
  items.push(item({
    PK: T, SK: sk.doc(docId), kind: "doc", id: docId, title: docTitle, ownerId: user.id, updatedAt: createdAt,
    tree, wikiSpaceId: "", parentId: "",
    ...gsiSearch("doc", docId), searchTitle: docTitle, searchBody: docTitle,
  }));

  const calendars = [
    { id: "personal", name: "내 캘린더", color: "#3370ff" },
    { id: "team", name: "팀 일정", color: "#0ea5e9" },
    { id: "company", name: "회사 행사/공휴일", color: "#f59e0b" },
  ];
  for (const calendar of calendars) {
    items.push(item({
      PK: T, SK: sk.calendar(calendar.id), kind: "calendar", ...calendar, ownerId: user.id, visible: true,
      ...gsiSearch("calendar", `${tenant}-${calendar.id}`), searchTitle: calendar.name, searchBody: calendar.name,
    }));
  }

  const taskId = `${tenant}-onboard-task`;
  items.push(item({
    PK: T, SK: sk.task(taskId), kind: "task", id: taskId, listId: "inbox",
    title: "온보딩 체크리스트: 워크스페이스 둘러보기", status: "todo", assigneeId: user.id,
    due: "", priority: "medium", parentId: "",
    description: "메신저 환영 메시지를 확인하고, 시작 가이드 문서를 열어 보세요.",
    ...gsiUser(user.id, "TASK", taskId),
    ...gsiSearch("task", taskId), searchTitle: "온보딩 체크리스트: 워크스페이스 둘러보기",
    searchBody: "메신저 환영 메시지와 시작 가이드",
  }));

  items.push(item({
    PK: pk.drive(tenant), SK: sk.node("n-root"), kind: "drive", id: "n-root", parentId: "", name: "드라이브",
    type: "folder", mime: "", size: 0, starred: false, trashed: false, ownerId: user.id, storageKey: "", shareToken: "",
    ...gsiSearch("file", `${tenant}-n-root`), searchTitle: "드라이브", searchBody: "드라이브",
  }));

  return items;
}

function docTree(title: string, paragraphs: string[]): DatabaseItem {
  return {
    id: "root",
    type: "doc",
    children: [
      { id: "h1", type: "block", props: { style: "heading", level: 1 }, children: [{ id: "h1r", type: "run", props: { text: title } }] },
      ...paragraphs.map((text, i) => ({
        id: `p${i}`,
        type: "block",
        props: { style: "paragraph" },
        children: [{ id: `p${i}r`, type: "run", props: { text } }],
      })),
    ],
  };
}
