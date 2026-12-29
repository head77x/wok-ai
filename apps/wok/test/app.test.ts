import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpMemory } from "vibe-prefab/components/http-memory/index.js";
import { UiMemory } from "vibe-prefab/components/ui-memory/index.js";
import type { ComponentClass, Payload } from "vibe-prefab/framework/component.js";
import { use } from "vibe-prefab/framework/program.js";
import { Probe, type Received } from "vibe-prefab/framework/testing.js";
import { interfaces } from "vibe-prefab/interfaces/index.js";
import { checkComponent, type ComponentManifest } from "vibe-prefab/schema.js";
import { WokCalendar } from "../components/wok-calendar/index.js";
import wokCalendarManifest from "../components/wok-calendar/component.json" with { type: "json" };
import { WokShell } from "../components/wok-shell/index.js";
import wokShellManifest from "../components/wok-shell/component.json" with { type: "json" };
import { DatabaseMemory } from "vibe-prefab/components/database-memory/index.js";
import { StorageMemory } from "vibe-prefab/components/storage-memory/index.js";
import { AuthSession } from "vibe-prefab/components/auth-session/index.js";
import { AuthOtp } from "vibe-prefab/components/auth-otp/index.js";
import { EmailMemory } from "vibe-prefab/components/email-memory/index.js";
import { TextSearch } from "vibe-prefab/components/text-search/index.js";
import { WokApi } from "../components/wok-api/index.js";
import { TABLES } from "../server-things.js";
import { createWokUiProgram } from "../things.js";

const UI = { thing: "ui", component: "ui" };

test("wok-shell matches its manifest", () => {
  assert.deepEqual(checkComponent(WokShell as ComponentClass, wokShellManifest as ComponentManifest, interfaces), []);
});

test("wok-calendar matches its manifest", () => {
  assert.deepEqual(checkComponent(WokCalendar as ComponentClass, wokCalendarManifest as ComponentManifest, interfaces), []);
});

test("login opens the Korean workspace and messenger shows seed channels", async () => {
  const errors: unknown[] = [];
  const answers: Received[] = [];
  const program = createWokUiProgram({
    ui: use("ui", UiMemory, { width: 1280, height: 800 }),
    http: use("http", HttpMemory, { onRequest: { thing: "api", component: "wok-api", action: "onRequest" } }),
    apiBase: "http://wok.local/api/",
    program: { onError: (error) => errors.push(error) },
  });
  program.addThing({ id: "store", components: [use("database", DatabaseMemory, { tables: TABLES })] });
  program.addThing({ id: "files", components: [use("storage", StorageMemory)] });
  program.addThing({
    id: "session",
    components: [use("auth-session", AuthSession, { secret: "wok-ai-dev-secret-change-me", issuer: "wok-ai", audience: "wok-ai-web" })],
  });
  program.addThing({ id: "mail", components: [use("email", EmailMemory, { from: "Wok.AI <noreply@oxcorp.ninja>" })] });
  program.addThing({
    id: "otp",
    components: [use("auth-otp", AuthOtp, {
      secret: "wok-ai-dev-secret-change-me",
      table: "main",
      partitionKey: "PK",
      sortKey: "SK",
      keyPrefix: "OTP#",
      sortValue: "CHALLENGE",
      database: { thing: "store", component: "database" },
      email: { thing: "mail", component: "email" },
    })],
  });
  program.addThing({ id: "search-server", components: [use("text-search", TextSearch)] });
  program.addThing({
    id: "api",
    components: [use("wok-api", WokApi, { server: { thing: "net", component: "http" }, table: "main", auth: { thing: "session", component: "auth-session" } })],
  });
  program.addThing({ id: "answers", components: [{ key: "probe", type: Probe, props: { received: answers } }] });
  program.tick(0.016);
  await program.whenIdle();

  let n = 0;
  const ask = async (action: string, payload: Payload) => {
    const name = `a${n++}`;
    program.send(UI, action, { ...payload, reply: { to: { thing: "answers", component: "probe" }, action: name } });
    await program.whenIdle();
    return answers.find((item) => item.action === name)?.payload as { element?: { text?: string; layout?: { visible?: boolean }; nodes?: unknown } };
  };

  const authVisible = await ask("inspect", { id: "auth" });
  assert.equal(authVisible.element?.layout?.visible, true);
  const authHeading = await ask("inspect", { id: "auth-title" });
  assert.match(authHeading.element?.text ?? "", /Wok.AI 시작하기/);

  program.send(UI, "dispatch", { id: "auth-demo", event: "click" });
  await program.whenIdle();
  await program.whenIdle();

  const workspace = await ask("inspect", { id: "workspace" });
  assert.equal(workspace.element?.layout?.visible, true);
  const title = await ask("inspect", { id: "msg-title" });
  assert.match(title.element?.text ?? "", /일반|메신저/);
  const side = await ask("inspect", { id: "side-list" });
  const sideText = JSON.stringify(side.element ?? {});
  assert.match(sideText, /일반/);

  program.send({ thing: "shell", component: "wok-shell" }, "onNav", { name: "docs" });
  await program.whenIdle();
  const docsTitle = await ask("inspect", { id: "side-title" });
  assert.equal(docsTitle.element?.text, "문서");

  program.send({ thing: "shell", component: "wok-shell" }, "onMenu", { name: "search" });
  await program.whenIdle();
  program.send({ thing: "shell", component: "wok-shell" }, "onGlobalSearch", { text: "타운홀" });
  await program.whenIdle();
  const hits = await ask("inspect", { id: "search-list" });
  assert.match(JSON.stringify(hits.element ?? {}), /타운홀|메시지|일정|공지/);

  program.send({ thing: "shell", component: "wok-shell" }, "onNav", { name: "tasks" });
  await program.whenIdle();
  program.send({ thing: "shell", component: "wok-shell" }, "onNav", { name: "calendar" });
  await program.whenIdle();
  await program.whenIdle();
  const calView = await ask("inspect", { id: "cal-view" });
  const calText = JSON.stringify(calView.element ?? {});
  assert.match(calText, /제품 싱크|연말 타운홀|디자인 리뷰|집중 업무/);
  assert.doesNotMatch(calText, /dayweekmonthagenda/);
  const heading = await ask("inspect", { id: "cal-heading" });
  assert.match(heading.element?.text ?? "", /2026|캘린더|월/);
  const views = await ask("inspect", { id: "cal-views" });
  assert.match(JSON.stringify(views.element ?? {}), /일정/);
  assert.match(JSON.stringify(views.element ?? {}), /3일/);
  program.send({ thing: "calendar", component: "wok-calendar" }, "onNewEvent", {});
  await program.whenIdle();
  const editor = await ask("inspect", { id: "event-editor" });
  assert.equal(editor.element?.layout?.visible, true);
  const titleField = await ask("inspect", { id: "event-title" });
  assert.match(JSON.stringify(titleField.element ?? {}), /제목/);
  program.send({ thing: "event-editor", component: "form" }, "close", {});
  await program.whenIdle();
  program.send({ thing: "shell", component: "wok-shell" }, "onNav", { name: "approval" });
  await program.whenIdle();
  program.send({ thing: "shell", component: "wok-shell" }, "onNav", { name: "contacts" });
  await program.whenIdle();
  program.send({ thing: "shell", component: "wok-shell" }, "onNav", { name: "base" });
  await program.whenIdle();
  program.send({ thing: "shell", component: "wok-shell" }, "onNav", { name: "drive" });
  await program.whenIdle();
  program.send({ thing: "shell", component: "wok-shell" }, "onNav", { name: "mail" });
  await program.whenIdle();

  assert.deepEqual(errors, []);
});
