import assert from "node:assert/strict";
import { test } from "node:test";
import { AuthSession } from "vibe-prefab/components/auth-session/index.js";
import { DatabaseMemory } from "vibe-prefab/components/database-memory/index.js";
import { HttpLambda } from "vibe-prefab/components/http-lambda/index.js";
import { StorageMemory } from "vibe-prefab/components/storage-memory/index.js";
import type { ComponentClass } from "vibe-prefab/framework/component.js";
import { use } from "vibe-prefab/framework/program.js";
import { Probe, type Received } from "vibe-prefab/framework/testing.js";
import { interfaces } from "vibe-prefab/interfaces/index.js";
import { checkComponent, type ComponentManifest } from "vibe-prefab/schema.js";
import { WokApi } from "../components/wok-api/index.js";
import wokApiManifest from "../components/wok-api/component.json" with { type: "json" };
import { createWokServerProgram, TABLES } from "../server-things.js";

async function startMemory() {
  const errors: unknown[] = [];
  const answers: Received[] = [];
  const program = createWokServerProgram({ kind: "memory", program: { onError: (error) => errors.push(error) } });
  program.addThing({ id: "answers", components: [{ key: "probe", type: Probe, props: { received: answers } }] });
  program.tick(0);
  await program.whenIdle();
  let n = 0;
  const request = async (method: string, path: string, body?: unknown, token?: string) => {
    const name = `r${n++}`;
    program.send({ thing: "http", component: "http" }, "request", {
      method,
      url: `http://wok.local${path}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: body === undefined ? "" : JSON.stringify(body),
      reply: { to: { thing: "answers", component: "probe" }, action: name },
    });
    await program.whenIdle();
    const payload = answers.find((item) => item.action === name)?.payload as { status?: number; body?: string; error?: string };
    const parsed = payload?.body ? JSON.parse(payload.body) : {};
    return { status: payload?.status ?? 0, data: parsed, error: payload?.error, errors };
  };
  return { program, request, errors };
}

test("wok-api matches its manifest", () => {
  assert.deepEqual(checkComponent(WokApi as ComponentClass, wokApiManifest as ComponentManifest, interfaces), []);
});

test("health, login, bootstrap, and messenger persist in memory", async () => {
  const { request, errors } = await startMemory();
  const health = await request("GET", "/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const denied = await request("GET", "/api/bootstrap");
  assert.equal(denied.status, 401);

  const bad = await request("POST", "/api/auth/login", { email: "jimin@hanbit.wok", password: "nope" });
  assert.equal(bad.status, 401);

  const login = await request("POST", "/api/auth/login", { email: "jimin@hanbit.wok", password: "wok1234" });
  assert.equal(login.status, 200);
  assert.ok(login.data.token);
  assert.equal(login.data.user.name, "한지민");
  const token = login.data.token as string;

  const boot = await request("GET", "/api/bootstrap", undefined, token);
  assert.equal(boot.status, 200);
  assert.ok(boot.data.channels.length >= 4);
  assert.ok(boot.data.members.length >= 6);
  assert.equal(boot.data.members[0].passwordHash, undefined);

  const sent = await request("POST", "/api/channels/c-general/messages", { text: "테스트 메시지 @박서준" }, token);
  assert.equal(sent.status, 200);
  const listed = await request("GET", "/api/channels/c-general/messages", undefined, token);
  assert.ok(listed.data.messages.some((message: { text: string }) => message.text.includes("테스트 메시지")));

  const search = await request("GET", "/api/search?q=타운홀", undefined, token);
  assert.equal(search.status, 200);
  assert.ok(search.data.results.length >= 1);
  assert.deepEqual(errors, []);
});

test("docs, tasks, drive, approval, and auth-session checks", async () => {
  const { request } = await startMemory();
  const login = await request("POST", "/api/auth/login", { email: "jimin@hanbit.wok", password: "wok1234" });
  const token = login.data.token as string;

  const docs = await request("GET", "/api/docs", undefined, token);
  assert.ok(docs.data.docs.length >= 2);
  const doc = await request("GET", `/api/docs/${docs.data.docs[0].id}`, undefined, token);
  assert.ok(doc.data.doc.tree);

  const task = await request("POST", "/api/tasks", { title: "API 테스트 할 일" }, token);
  assert.equal(task.data.task.title, "API 테스트 할 일");

  const folder = await request("POST", "/api/drive/folders", { name: "테스트 폴더", parentId: "n-root" }, token);
  assert.equal(folder.data.node.type, "folder");
  const file = await request("POST", "/api/drive/files", { name: "노트.txt", parentId: "n-root", text: "드라이브 본문" }, token);
  const download = await request("GET", `/api/drive/${file.data.node.id}/download`, undefined, token);
  assert.equal(download.data.text, "드라이브 본문");

  const approval = await request("POST", "/api/approvals", { template: "휴가 신청", title: "테스트 휴가", body: "하루" }, token);
  const approved = await request("POST", `/api/approvals/${approval.data.approval.id}/approve`, { comment: "ok" }, token);
  assert.equal(approved.data.approval.status, "approved");
});

test("auth-session hashes passwords and checks tenant JWTs", async () => {
  const answers: Received[] = [];
  const { Program } = await import("vibe-prefab/framework/program.js");
  const program = new Program();
  program.addThing({ id: "answers", components: [{ key: "probe", type: Probe, props: { received: answers } }] });
  program.addThing({ id: "auth", components: [use("auth-session", AuthSession, { secret: "test-secret", issuer: "wok-ai" })] });
  program.tick(0);
  const ask = async (action: string, payload: Record<string, unknown>) => {
    const name = `a${answers.length}`;
    program.send({ thing: "auth", component: "auth-session" }, action, { ...payload, reply: { to: { thing: "answers", component: "probe" }, action: name } });
    await program.whenIdle();
    return answers.find((item) => item.action === name)?.payload as Record<string, unknown>;
  };
  const hashed = await ask("hashPassword", { password: "wok1234" });
  const verified = await ask("verifyPassword", { password: "wok1234", hash: hashed.hash });
  assert.equal(verified.ok, true);
  const signed = await ask("sign", { claims: { sub: "u-jimin", tenant: "hanbit", roles: ["admin"] } });
  const checked = await ask("check", { token: signed.token, tenant: "hanbit", role: "admin" });
  assert.equal(checked.allowed, true);
  const other = await ask("check", { token: signed.token, tenant: "other" });
  assert.equal(other.allowed, false);
});

test("database-memory and storage-memory round-trip", async () => {
  const answers: Received[] = [];
  const { Program } = await import("vibe-prefab/framework/program.js");
  const program = new Program();
  program.addThing({ id: "answers", components: [{ key: "probe", type: Probe, props: { received: answers } }] });
  program.addThing({ id: "store", components: [use("database", DatabaseMemory, { tables: TABLES })] });
  program.addThing({ id: "files", components: [use("storage", StorageMemory)] });
  program.tick(0);
  await program.whenIdle();
  program.send({ thing: "store", component: "database" }, "put", {
    table: "main",
    item: { PK: "TENANT#hanbit", SK: "META", name: "한빛테크" },
    reply: { to: { thing: "answers", component: "probe" }, action: "put" },
  });
  program.send({ thing: "files", component: "storage" }, "write", {
    key: "file-n-spec",
    text: "스펙",
    reply: { to: { thing: "answers", component: "probe" }, action: "write" },
  });
  await program.whenIdle();
  program.send({ thing: "store", component: "database" }, "get", {
    table: "main",
    key: { PK: "TENANT#hanbit", SK: "META" },
    reply: { to: { thing: "answers", component: "probe" }, action: "get" },
  });
  program.send({ thing: "files", component: "storage" }, "read", {
    keys: ["file-n-spec"],
    reply: { to: { thing: "answers", component: "probe" }, action: "read" },
  });
  await program.whenIdle();
  const got = answers.find((item) => item.action === "get")?.payload as { item?: { name?: string } };
  const read = answers.find((item) => item.action === "read")?.payload as { entries?: Array<{ key: string; text: string }> };
  assert.equal(got.item?.name, "한빛테크");
  assert.equal(read.entries?.find((entry) => entry.key === "file-n-spec")?.text, "스펙");
});

test("calendar CRUD, RSVP, recurrence, calendars, and personal privacy", async () => {
  const { request, errors } = await startMemory();
  const login = await request("POST", "/api/auth/login", { email: "jimin@hanbit.wok", password: "wok1234" });
  const token = login.data.token as string;
  const other = await request("POST", "/api/auth/login", { email: "seojun@hanbit.wok", password: "wok1234" });
  const otherToken = other.data.token as string;

  const listed = await request("GET", "/api/events", undefined, token);
  assert.equal(listed.status, 200);
  assert.ok(listed.data.events.some((event: { title: string }) => event.title === "제품 싱크"));
  assert.ok(listed.data.events.some((event: { title: string }) => event.title === "집중 업무"));
  assert.equal(listed.data.events.some((event: { title: string }) => event.title === "서준 개인 면담 준비"), false);

  const otherListed = await request("GET", "/api/events", undefined, otherToken);
  assert.ok(otherListed.data.events.some((event: { title: string }) => event.title === "서준 개인 면담 준비"));
  assert.equal(otherListed.data.events.some((event: { title: string }) => event.title === "집중 업무"), false);

  const created = await request("POST", "/api/events", {
    title: "캘린더 패리티 점검",
    start: "2026-12-29T13:00:00+09:00",
    end: "2026-12-29T14:00:00+09:00",
    allDay: false,
    calendar: "team",
    calendarId: "team",
    color: "#0ea5e9",
    recurrence: "weekly",
    recurrenceUntil: "2027-03-31",
    reminder: 10,
    location: "3층 회의실",
    videoLink: "https://meet.wok.ai/parity",
    attendees: ["u-jimin", "u-seojun"],
    busy: "busy",
    visibility: "default",
    description: "시작·종료·반복을 저장합니다.",
  }, token);
  assert.equal(created.status, 200);
  assert.equal(created.data.event.title, "캘린더 패리티 점검");
  assert.equal(created.data.event.start, "2026-12-29T13:00:00+09:00");
  assert.equal(created.data.event.end, "2026-12-29T14:00:00+09:00");
  assert.equal(created.data.event.allDay, false);
  assert.equal(created.data.event.recurrence, "weekly");
  assert.equal(created.data.event.location, "3층 회의실");
  assert.equal(created.data.event.GSI2PK, "SEARCH");
  const eventId = created.data.event.id as string;

  const patched = await request("PATCH", `/api/events/${eventId}`, {
    title: "캘린더 패리티 점검 수정",
    start: "2026-12-29T15:00:00+09:00",
    end: "2026-12-29T16:30:00+09:00",
    allDay: false,
    location: "온라인",
    description: "수정된 설명",
    recurrence: "weekdays",
  }, token);
  assert.equal(patched.status, 200);
  assert.equal(patched.data.event.title, "캘린더 패리티 점검 수정");
  assert.equal(patched.data.event.start, "2026-12-29T15:00:00+09:00");
  assert.equal(patched.data.event.location, "온라인");
  assert.equal(patched.data.event.recurrence, "weekdays");
  assert.match(String(patched.data.event.searchBody), /수정된 설명/);

  const forbidden = await request("PATCH", `/api/events/${eventId}`, { title: "가로채기" }, otherToken);
  assert.equal(forbidden.status, 403);

  for (const status of ["accepted", "tentative", "declined"] as const) {
    const rsvp = await request("POST", `/api/events/${eventId}/rsvp`, { status }, otherToken);
    assert.equal(rsvp.status, 200);
    assert.equal(rsvp.data.event.rsvp["u-seojun"], status);
  }

  const calendars = await request("GET", "/api/calendars", undefined, token);
  assert.ok(calendars.data.calendars.length >= 4);
  const added = await request("POST", "/api/calendars", { name: "채용", color: "#8b5cf6" }, token);
  assert.equal(added.status, 200);
  assert.equal(added.data.calendar.name, "채용");
  const hidden = await request("PATCH", `/api/calendars/${added.data.calendar.id}`, { visible: false }, token);
  assert.equal(hidden.data.calendar.visible, false);

  const search = await request("GET", "/api/search?q=패리티", undefined, token);
  assert.ok(search.data.results.some((hit: { title: string }) => String(hit.title).includes("패리티")));

  const removed = await request("DELETE", `/api/events/${eventId}`, undefined, token);
  assert.equal(removed.status, 200);
  const after = await request("GET", "/api/events", undefined, token);
  assert.equal(after.data.events.some((event: { id: string }) => event.id === eventId), false);

  const steal = await request("DELETE", "/api/events/ev-seojun-private", undefined, token);
  assert.equal(steal.status, 403);
  assert.deepEqual(errors, []);
});

test("onboarding creates an isolated tenant and login returns to it", async () => {
  const { request, errors } = await startMemory();
  const missing = await request("POST", "/api/auth/onboard", { usageType: "business", email: "new@acme.wok" });
  assert.equal(missing.status, 400);

  const created = await request("POST", "/api/auth/onboard", {
    usageType: "business",
    firstName: "민수",
    lastName: "김",
    title: "대표 / 임원",
    email: "minsu@acme.wok",
    password: "secret1",
    orgName: "에이콘랩",
    countryCode: "+82",
    phone: "010-2000-3000",
    orgSize: "1–10명",
    industry: "AI / 딥테크",
    region: "대한민국",
    storageMode: "hosted",
  });
  assert.equal(created.status, 201);
  assert.ok(created.data.token);
  assert.equal(created.data.user.email, "minsu@acme.wok");
  assert.equal(created.data.user.role, "admin");
  assert.equal(created.data.workspace.orgName, "에이콘랩");
  assert.equal(created.data.workspace.plan, "free");
  const token = created.data.token as string;

  const boot = await request("GET", "/api/bootstrap", undefined, token);
  assert.equal(boot.status, 200);
  assert.equal(boot.data.workspace.orgName, "에이콘랩");
  assert.ok(boot.data.channels.some((channel: { name: string }) => channel.name === "일반"));
  assert.ok(boot.data.channels.some((channel: { name: string }) => channel.name === "공지"));
  assert.ok(boot.data.docs.some((doc: { title: string }) => String(doc.title).includes("에이콘랩 워크스페이스 시작 가이드")));
  assert.ok(boot.data.calendars.some((calendar: { name: string }) => calendar.name === "내 캘린더"));
  assert.ok(boot.data.tasks.some((task: { title: string }) => String(task.title).includes("온보딩 체크리스트")));
  assert.equal(boot.data.members.length, 1);
  assert.equal(boot.data.channels.some((channel: { id: string }) => channel.id === "c-general"), false);

  const dup = await request("POST", "/api/auth/onboard", {
    usageType: "personal",
    firstName: "민수",
    lastName: "김",
    email: "minsu@acme.wok",
    password: "secret1",
    orgName: "다른팀",
    region: "대한민국",
  });
  assert.equal(dup.status, 409);
  assert.match(String(dup.data.error), /이미 등록된 이메일/);

  const again = await request("POST", "/api/auth/login", { email: "minsu@acme.wok", password: "secret1" });
  assert.equal(again.status, 200);
  const againBoot = await request("GET", "/api/bootstrap", undefined, again.data.token);
  assert.equal(againBoot.data.workspace.orgName, "에이콘랩");
  assert.equal(againBoot.data.docs.some((doc: { title: string }) => doc.title === "Wok.AI 시작하기"), false);

  const demo = await request("POST", "/api/auth/login", { email: "jimin@hanbit.wok", password: "wok1234" });
  assert.equal(demo.status, 200);
  const demoBoot = await request("GET", "/api/bootstrap", undefined, demo.data.token);
  assert.equal(demoBoot.data.workspace.orgName ?? demoBoot.data.workspace.name, "한빛테크");
  assert.ok(demoBoot.data.channels.some((channel: { id: string }) => channel.id === "c-general"));
  assert.equal(demoBoot.data.docs.some((doc: { title: string }) => String(doc.title).includes("에이콘랩")), false);
  assert.equal(demoBoot.data.members.some((member: { email: string }) => member.email === "minsu@acme.wok"), false);

  const personal = await request("POST", "/api/auth/onboard", {
    usageType: "personal",
    firstName: "하늘",
    lastName: "이",
    title: "프리랜서 / 개인",
    email: "haneul.personal@wok.local",
    password: "personal",
    orgName: "하늘 개인팀",
    orgSize: "1명 (개인)",
    industry: "콘텐츠 / 미디어",
    region: "대한민국",
    storageMode: "byos",
  });
  assert.equal(personal.status, 201);
  const personalBoot = await request("GET", "/api/bootstrap", undefined, personal.data.token);
  assert.equal(personalBoot.data.workspace.orgName, "하늘 개인팀");
  assert.equal(personalBoot.data.workspace.storageMode, "byos");
  assert.equal(personalBoot.data.channels.some((channel: { name: string }) => channel.name === "일반"), true);
  assert.deepEqual(errors, []);
});

test("http-lambda handle answers health without AWS", async () => {
  const answers: Received[] = [];
  const program = createWokServerProgram({
    kind: "lambda",
    http: use("http-lambda", HttpLambda, { onRequest: { thing: "api", component: "wok-api", action: "onRequest" } }),
    database: use("database", DatabaseMemory, { tables: TABLES }),
    storage: use("storage", StorageMemory),
  });
  program.addThing({ id: "answers", components: [{ key: "probe", type: Probe, props: { received: answers } }] });
  program.tick(0);
  await program.whenIdle();
  program.send({ thing: "lambda", component: "http-lambda" }, "handle", {
    event: { rawPath: "/api/health", requestContext: { http: { method: "GET", path: "/api/health" } } },
    reply: { to: { thing: "answers", component: "probe" }, action: "lambda" },
  });
  await program.whenIdle();
  const payload = answers.find((item) => item.action === "lambda")?.payload as { statusCode?: number; body?: string };
  assert.equal(payload.statusCode, 200);
  assert.match(payload.body ?? "", /Wok.AI/);
});
