import { type Address, Component } from "vibe-prefab/framework/component.js";
import { asRecord, asString } from "../../keys.js";

type Member = { id: string; name: string; title?: string; email?: string; presence?: string; deptId?: string; role?: string; phone?: string };
type Channel = { id: string; name: string; type?: string; topic?: string };
type Message = { id: string; channelId: string; authorId: string; text: string; threadId?: string; reactions?: Record<string, string[]>; pinned?: boolean; urgent?: boolean; createdAt?: string };
type Doc = { id: string; title: string; tree?: unknown };
type Task = { id: string; title: string; status: string; assigneeId?: string; due?: string; priority?: string; parentId?: string; listId?: string };
type EventItem = { id: string; title: string; start: string; end: string; allDay?: boolean };
type DriveNode = { id: string; parentId: string; name: string; type: string; starred?: boolean; trashed?: boolean };
type Approval = { id: string; title: string; template: string; status: string; body?: string; trail?: unknown[] };
type RecordItem = { id: string; tableId?: string; values: Record<string, unknown> };
type WikiPage = { id: string; parentId: string; title: string; docId: string };

const MODULES = ["messenger", "docs", "wiki", "base", "calendar", "tasks", "drive", "approval", "contacts", "mail", "minutes", "okr", "forms", "workplace"] as const;
type ModuleId = (typeof MODULES)[number];

const SIDE_TITLES: Record<ModuleId, string> = {
  messenger: "메신저",
  docs: "문서",
  wiki: "위키",
  base: "베이스",
  calendar: "캘린더",
  tasks: "할 일",
  drive: "드라이브",
  approval: "승인",
  contacts: "조직도",
  mail: "메일",
  minutes: "회의록",
  okr: "OKR",
  forms: "설문",
  workplace: "워크플레이스",
};

/**
 * Wok.AI workspace shell: login, navigation, module screens, and Cmd/Ctrl+K search.
 *
 * @platform any
 * @tags wok, ui
 */
export class WokShell extends Component {
  api: Address = { thing: "net", component: "api" };
  toast: Address = { thing: "toast", component: "toast" };
  dialog: Address = { thing: "dialog", component: "message-dialog" };
  download: Address = { thing: "download", component: "file-download" };
  picker: Address | null = null;
  zip: Address = { thing: "zip", component: "zip-codec" };
  ooxml: Address = { thing: "ooxml", component: "ooxml-package" };
  docx: Address = { thing: "docx", component: "docx-codec" };
  document: Address = { thing: "doc-editor", component: "document" };
  editor: Address = { thing: "doc-editor", component: "rich-text-editor" };
  calendar: Address = { thing: "calendar", component: "wok-calendar" };

  token = "";
  module: ModuleId = "messenger";
  dark = false;
  breakpoint: "sm" | "md" | "lg" = "lg";

  #user: Member | null = null;
  #members: Member[] = [];
  #channels: Channel[] = [];
  #messages: Message[] = [];
  #docs: Doc[] = [];
  #spaces: Array<{ id: string; name: string }> = [];
  #pages: WikiPage[] = [];
  #records: RecordItem[] = [];
  #events: EventItem[] = [];
  #tasks: Task[] = [];
  #drive: DriveNode[] = [];
  #approvals: Approval[] = [];
  #departments: Array<{ id: string; name: string; parentId: string }> = [];
  #mail: Array<{ id: string; subject: string; from: string }> = [];
  #minutes: Array<{ id: string; title: string }> = [];
  #okr: Array<{ id: string; objective: string; progress?: number }> = [];
  #forms: Array<{ id: string; title: string; responses?: number }> = [];
  #notices: Array<{ id: string; title: string }> = [];
  #channelId = "c-general";
  #messageId = "";
  #docId = "";
  #recordId = "";
  #taskId = "";
  #driveId = "n-root";
  #approvalId = "";
  #searchHits: Array<{ kind: string; id: string; title: string }> = [];
  #pendingDocx: "import" | "export" | "" = "";
  #compact = false;
  #mobilePane: "list" | "detail" = "detail";
  #viewportTick = 0;
  #loggedIn = false;
  #usageType: "" | "business" | "personal" = "";
  #jobTitle = "대표 / 임원";
  #orgSize = "1–10명";
  #industry = "IT / 소프트웨어";
  #region = "대한민국";
  #countryCode = "+82";
  #storageMode: "hosted" | "byos" = "hosted";
  #marketingOptIn = false;
  #workspaceName = "한빛테크";
  #planBadge = "무료";
  #onboardDraft: Record<string, string> = {};

  start(): void {
    this.#showOnboard();
    this.#askViewport();
  }

  update(): void {
    this.#viewportTick += 1;
    if (this.#viewportTick % 20 === 0) this.#askViewport();
  }

  onViewport(payload: { breakpoint?: string; width?: number; height?: number }): void {
    const next = payload.breakpoint === "sm" || payload.breakpoint === "md" || payload.breakpoint === "lg" ? payload.breakpoint : (payload.width ?? 1280) < 768 ? "sm" : "lg";
    this.breakpoint = next;
    this.#compact = next === "sm";
    this.send(this.calendar, "setCompact", { compact: this.#compact, width: payload.width, height: payload.height });
    if (this.#loggedIn) this.#applyChrome();
  }

  onLogin(): void {
    this.send({ thing: "login-email", component: "edit" }, "getText", { reply: this.replyTo("onEmail") });
  }

  onShowLogin(): void {
    this.#showLogin(true);
  }

  onShowOnboard(): void {
    this.#showOnboard();
  }

  onDemo(): void {
    this.#api("POST", "auth/login", { email: "jimin@hanbit.wok", password: "wok1234" }, "login");
  }

  onPickBusiness(): void {
    this.#setUsage("business");
  }

  onPickPersonal(): void {
    this.#setUsage("personal");
  }

  onOnboardStart(): void {
    if (!this.#usageType) {
      this.#toast("사용 용도를 선택하세요.");
      return;
    }
    this.#prepareStep2();
    this.send({ thing: "onboard-card", component: "panel" }, "setActiveCard", { index: 1 });
  }

  onOnboardBack(): void {
    this.send({ thing: "onboard-card", component: "panel" }, "setActiveCard", { index: 0 });
  }

  onJobPick(payload: { text?: string }): void {
    this.#jobTitle = payload.text || this.#jobTitle;
  }

  onSizePick(payload: { text?: string }): void {
    this.#orgSize = payload.text || this.#orgSize;
  }

  onIndustryPick(payload: { text?: string }): void {
    this.#industry = payload.text || this.#industry;
  }

  onRegionPick(payload: { text?: string }): void {
    this.#region = payload.text || this.#region;
  }

  onCountryPick(payload: { text?: string }): void {
    this.#countryCode = payload.text || this.#countryCode;
  }

  onStoragePick(payload: { itemIndex?: number }): void {
    this.#storageMode = (payload.itemIndex ?? 0) === 1 ? "byos" : "hosted";
  }

  onMarketing(payload: { checked?: boolean }): void {
    this.#marketingOptIn = Boolean(payload.checked);
  }

  onOnboardSubmit(): void {
    this.send({ thing: "onboard-first", component: "edit" }, "getText", { reply: this.replyTo("onOnboardFirst") });
  }

  onOnboardFirst(payload: { text?: string }): void {
    this.#onboardDraft.firstName = (payload.text ?? "").trim();
    this.send({ thing: "onboard-last", component: "edit" }, "getText", { reply: this.replyTo("onOnboardLast") });
  }

  onOnboardLast(payload: { text?: string }): void {
    this.#onboardDraft.lastName = (payload.text ?? "").trim();
    this.send({ thing: "onboard-email", component: "edit" }, "getText", { reply: this.replyTo("onOnboardEmail") });
  }

  onOnboardEmail(payload: { text?: string }): void {
    this.#onboardDraft.email = (payload.text ?? "").trim();
    this.send({ thing: "onboard-password", component: "edit" }, "getText", { reply: this.replyTo("onOnboardPassword") });
  }

  onOnboardPassword(payload: { text?: string }): void {
    this.#onboardDraft.password = payload.text ?? "";
    this.send({ thing: "onboard-org", component: "edit" }, "getText", { reply: this.replyTo("onOnboardOrg") });
  }

  onOnboardOrg(payload: { text?: string }): void {
    this.#onboardDraft.orgName = (payload.text ?? "").trim();
    this.send({ thing: "onboard-phone", component: "edit" }, "getText", { reply: this.replyTo("onOnboardPhone") });
  }

  onOnboardPhone(payload: { text?: string }): void {
    const firstName = this.#onboardDraft.firstName ?? "";
    const lastName = this.#onboardDraft.lastName ?? "";
    const email = this.#onboardDraft.email ?? "";
    const password = this.#onboardDraft.password ?? "";
    const orgName = this.#onboardDraft.orgName ?? "";
    if (!this.#usageType || !firstName || !lastName || !email || !password || !orgName) {
      this.#toast("필수 항목을 모두 입력하세요.");
      return;
    }
    if (password.length < 6) {
      this.#toast("비밀번호는 6자 이상이어야 합니다.");
      return;
    }
    this.#api("POST", "auth/onboard", {
      usageType: this.#usageType,
      firstName,
      lastName,
      title: this.#jobTitle,
      email,
      password,
      orgName,
      countryCode: this.#countryCode,
      phone: (payload.text ?? "").trim(),
      orgSize: this.#orgSize,
      industry: this.#industry,
      region: this.#region,
      storageMode: this.#storageMode,
      marketingOptIn: this.#marketingOptIn,
    }, "login");
  }

  onLogout(): void {
    this.#logout();
  }

  onEmail(payload: { text?: string }): void {
    this.send({ thing: "login-password", component: "edit" }, "getText", { reply: this.replyTo("onPassword", { email: payload.text ?? "" }) });
  }

  onPassword(payload: { text?: string; context?: { email: string } }): void {
    this.#api("POST", "auth/login", { email: payload.context?.email ?? "", password: payload.text ?? "" }, "login");
  }

  onNav(payload: { name?: string }): void {
    const name = payload.name as ModuleId;
    if (MODULES.includes(name)) this.#open(name);
  }

  onMenu(payload: { name?: string }): void {
    if (payload.name === "search") this.#openSearch();
    if (payload.name === "theme") this.#toggleTheme();
    if (payload.name === "logout") this.#logout();
  }

  onMobileSearch(): void {
    this.#openSearch();
  }

  onMobileTheme(): void {
    this.#toggleTheme();
  }

  onMobileBack(): void {
    this.#mobilePane = "list";
    this.#applyChrome();
  }

  onMobileList(): void {
    this.#mobilePane = this.#mobilePane === "list" ? "detail" : "list";
    this.#applyChrome();
  }

  onMobileTab(payload: { name?: string }): void {
    if (payload.name === "more") {
      this.send({ thing: "more-modal", component: "modal" }, "open", { title: "더보기" });
      return;
    }
    const name = payload.name as ModuleId;
    if (MODULES.includes(name)) {
      this.#mobilePane = name === "messenger" || name === "docs" ? "list" : "detail";
      this.#open(name);
    }
  }

  onMorePick(payload: { itemIndex?: number }): void {
    const captions = ["위키", "베이스", "드라이브", "승인", "조직도", "메일", "회의록", "OKR", "설문", "워크플레이스", "로그아웃"];
    const ids: ModuleId[] = ["wiki", "base", "drive", "approval", "contacts", "mail", "minutes", "okr", "forms", "workplace"];
    const index = payload.itemIndex ?? captions.indexOf("");
    this.send({ thing: "more-modal", component: "modal" }, "close", {});
    if (index === captions.length - 1) {
      this.#logout();
      return;
    }
    const module = ids[index];
    if (module) {
      this.#mobilePane = "detail";
      this.#open(module);
    }
  }

  onSendClick(): void {
    this.onMsgAction({ name: "send" });
  }

  onKey(payload: { key?: string; ctrl?: boolean }): void {
    if ((payload.ctrl && (payload.key === "k" || payload.key === "K")) || payload.key === "Meta+k") this.#openSearch();
  }

  onMe(): void {
    this.#toast(`${this.#user?.name ?? ""} · ${this.#user?.title ?? ""}`);
  }

  onSide(payload: { itemIndex?: number; item?: string }): void {
    const index = payload.itemIndex ?? -1;
    if (this.module === "messenger") {
      const channel = this.#channels[index];
      if (channel) {
        this.#loadChannel(channel.id);
        this.#mobilePane = "detail";
        this.#applyChrome();
      }
    } else if (this.module === "docs") {
      const doc = this.#docs[index];
      if (doc) {
        this.#loadDoc(doc.id);
        this.#mobilePane = "detail";
        this.#applyChrome();
      }
    } else if (this.module === "approval") {
      const approval = this.#approvals[index];
      if (approval) this.#showApproval(approval);
    } else if (this.module === "contacts") {
      const member = this.#members[index];
      if (member) this.#showMember(member);
    }
  }

  onSideSearch(payload: { text?: string }): void {
    this.#runSearch(payload.text ?? "");
  }

  onTree(payload: { path?: string; text?: string }): void {
    if (this.module === "wiki") this.onWikiPage(payload);
    if (this.module === "drive") this.onDriveTree(payload);
    if (this.module === "contacts") this.onOrg(payload);
  }

  onCreate(): void {
    if (this.module === "messenger") this.#api("POST", "channels", { name: "새 채널", type: "group", memberIds: this.#members.map((m) => m.id) }, "channel-created");
    else if (this.module === "docs") this.#api("POST", "docs", { title: "제목 없는 문서" }, "doc-created");
    else if (this.module === "tasks") this.#api("POST", "tasks", { title: "새 할 일" }, "task-created");
    else if (this.module === "calendar") this.send(this.calendar, "openNew", {});
    else if (this.module === "drive") this.#api("POST", "drive/folders", { name: "새 폴더", parentId: this.#driveId }, "drive-changed");
    else if (this.module === "approval") this.#api("POST", "approvals", { template: "일반 품의", title: "새 품의", body: "" }, "approval-changed");
    else if (this.module === "base") this.#api("POST", "tables/tbl-accounts/records", { values: { "f-name": "새 계정", "f-stage": "리드" } }, "base-changed");
  }

  onMessage(payload: { itemIndex?: number }): void {
    const message = this.#visibleMessages()[payload.itemIndex ?? -1];
    if (!message) return;
    this.#messageId = message.id;
    const replies = this.#messages.filter((item) => item.threadId === message.id);
    this.send({ thing: "msg-thread", component: "memo" }, "setText", {
      text: replies.length ? replies.map((item) => `${this.#nameOf(item.authorId)}: ${item.text}`).join("\n") : "이 메시지에 대한 답글이 없습니다.",
    });
  }

  onMessageMenu(): void {
    this.onMsgAction({ name: "reply" });
  }

  onMsgAction(payload: { name?: string }): void {
    const name = payload.name ?? "";
    if (name === "send") {
      this.send({ thing: "msg-input", component: "memo" }, "getText", { reply: this.replyTo("onSendText") });
      return;
    }
    if (name === "reply") {
      this.send({ thing: "msg-input", component: "memo" }, "getText", { reply: this.replyTo("onReplyText") });
      return;
    }
    if (!this.#messageId) {
      this.#toast("메시지를 먼저 선택하세요.");
      return;
    }
    const body = { channelId: this.#channelId };
    if (name === "react") this.#api("POST", `messages/${this.#messageId}/reactions`, { ...body, emoji: "👍" }, "messages-reload");
    if (name === "pin") this.#api("POST", `messages/${this.#messageId}/pin`, body, "messages-reload");
    if (name === "urgent") this.#api("POST", `messages/${this.#messageId}/urgent`, body, "messages-reload");
    if (name === "delete") this.#api("DELETE", `messages/${this.#messageId}?channelId=${this.#channelId}`, body, "messages-reload");
    if (name === "task") this.#api("POST", `messages/${this.#messageId}/task`, body, "task-created");
    if (name === "edit") {
      this.send({ thing: "msg-input", component: "memo" }, "getText", { reply: this.replyTo("onEditText") });
    }
    if (name === "attach") this.#attach();
  }

  onSendText(payload: { text?: string }): void {
    const text = (payload.text ?? "").trim();
    if (!text) return;
    this.#api("POST", `channels/${this.#channelId}/messages`, { text }, "messages-reload");
    this.send({ thing: "msg-input", component: "memo" }, "clear", {});
  }

  onReplyText(payload: { text?: string }): void {
    const text = (payload.text ?? "").trim();
    if (!text || !this.#messageId) return;
    this.#api("POST", `channels/${this.#channelId}/messages`, { text, threadId: this.#messageId }, "messages-reload");
    this.send({ thing: "msg-input", component: "memo" }, "clear", {});
  }

  onEditText(payload: { text?: string }): void {
    const text = (payload.text ?? "").trim();
    if (!text) return;
    this.#api("PATCH", `messages/${this.#messageId}`, { channelId: this.#channelId, text }, "messages-reload");
  }

  onDocAction(payload: { name?: string }): void {
    const name = payload.name ?? "";
    if (name === "bold" || name === "italic" || name === "underline") this.send(this.editor, "toggleFormat", { mark: name });
    if (name === "h1" || name === "bullet") {
      this.send(this.editor, "getSelection", { reply: this.replyTo("onDocSelection", { style: name === "h1" ? "heading" : "bullet" }) });
    }
    if (name === "save") this.send(this.document, "get", { reply: this.replyTo("onDocSnapshot", { save: true }) });
    if (name === "comment") this.send({ thing: "dialog", component: "message-dialog" }, "show", { message: "댓글을 입력하세요", input: "", buttons: ["등록", "취소"], reply: this.replyTo("onComment") });
    if (name === "version") this.#api("POST", `docs/${this.#docId}/versions`, {}, "doc-loaded");
    if (name === "find") this.send({ thing: "find", component: "find-dialog" }, "execute", {});
    if (name === "export") {
      this.#pendingDocx = "export";
      this.send(this.document, "get", { reply: this.replyTo("onDocSnapshot", { export: true }) });
    }
    if (name === "import") this.#importDocx();
  }

  onDocSelection(payload: { nodes?: string[]; context?: { style: string } }): void {
    const ids = payload.nodes ?? [];
    const style = payload.context?.style ?? "paragraph";
    this.send(this.document, "apply", { ops: ids.map((id) => ({ op: "update", id, props: style === "heading" ? { style: "heading", level: 1 } : { style: "bullet" } })) });
  }

  onDocSnapshot(payload: { node?: unknown; context?: { save?: boolean; export?: boolean } }): void {
    if (payload.context?.save && this.#docId) {
      const title = this.#docs.find((doc) => doc.id === this.#docId)?.title ?? "문서";
      this.#api("PUT", `docs/${this.#docId}`, { title, tree: payload.node }, "doc-saved");
    }
    if (payload.context?.export) {
      this.send(this.docx, "encode", { tree: payload.node, reply: this.replyTo("onDocxEncoded") });
    }
  }

  onDocxEncoded(payload: { package?: unknown; error?: string }): void {
    if (payload.error) {
      this.#toast(payload.error);
      return;
    }
    this.send(this.ooxml, "write", { package: payload.package, reply: this.replyTo("onOoxmlWritten") });
  }

  onOoxmlWritten(payload: { files?: unknown; error?: string }): void {
    if (payload.error) {
      this.#toast(payload.error);
      return;
    }
    this.send(this.zip, "pack", { entries: payload.files, reply: this.replyTo("onZipPacked") });
  }

  onZipPacked(payload: { bytes?: unknown; error?: string }): void {
    if (payload.error) {
      this.#toast(payload.error);
      return;
    }
    const title = this.#docs.find((doc) => doc.id === this.#docId)?.title ?? "문서";
    this.send(this.download, "downloadBytes", { name: `${title}.docx`, bytes: payload.bytes, type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  }

  onComment(payload: { button?: string; value?: string }): void {
    if (payload.button === "등록" && payload.value && this.#docId) this.#api("POST", `docs/${this.#docId}/comments`, { text: payload.value }, "doc-loaded");
  }

  onFind(payload: { findText?: string }): void {
    this.#toast(`찾기: ${payload.findText ?? ""}`);
  }

  onWikiPage(payload: { text?: string }): void {
    const page = this.#pages.find((item) => item.title === payload.text);
    if (page?.docId) {
      this.#open("docs");
      this.#loadDoc(page.docId);
    }
  }

  onBaseTab(payload: { tabIndex?: number }): void {
    const index = payload.tabIndex ?? 0;
    this.send({ thing: "base-grid", component: "control" }, "setVisible", { visible: index === 0 });
    this.send({ thing: "base-kanban", component: "control" }, "setVisible", { visible: index === 1 });
    this.send({ thing: "base-form", component: "control" }, "setVisible", { visible: index === 2 });
  }

  onBaseAction(payload: { name?: string }): void {
    if (payload.name === "add") this.onCreate();
    if (payload.name === "sort") this.send({ thing: "base-grid", component: "grid" }, "sortBy", { col: 0 });
    if (payload.name === "filter") this.#renderBase(this.#records.filter((record) => String(record.values["f-stage"] ?? "") !== "계약"));
  }

  onBaseRow(payload: { row?: number }): void {
    const record = this.#records[payload.row ?? -1];
    if (record) this.#openRecord(record);
  }

  onBaseCard(payload: { card?: string }): void {
    const record = this.#records.find((item) => item.id === payload.card);
    if (record) this.#openRecord(record);
  }

  onBaseMove(payload: { card?: string; to?: string }): void {
    const record = this.#records.find((item) => item.id === payload.card);
    if (!record || !payload.to) return;
    this.#api("PATCH", `records/${record.id}?tableId=tbl-accounts`, { tableId: "tbl-accounts", values: { ...record.values, "f-stage": payload.to } }, "base-changed");
  }

  onSaveRecord(): void {
    this.send({ thing: "record-name", component: "edit" }, "getText", { reply: this.replyTo("onRecordName") });
  }

  onRecordName(payload: { text?: string }): void {
    this.send({ thing: "record-amount", component: "edit" }, "getText", { reply: this.replyTo("onRecordAmount", { name: payload.text ?? "" }) });
  }

  onRecordAmount(payload: { text?: string; context?: { name: string } }): void {
    const record = this.#records.find((item) => item.id === this.#recordId);
    if (!record) return;
    this.#api("PATCH", `records/${record.id}?tableId=tbl-accounts`, {
      tableId: "tbl-accounts",
      values: { ...record.values, "f-name": payload.context?.name ?? "", "f-amount": Number(payload.text ?? 0) },
    }, "base-changed");
    this.send({ thing: "record-modal", component: "modal" }, "close", {});
  }


  onTaskTab(payload: { tabIndex?: number }): void {
    const board = (payload.tabIndex ?? 0) === 1;
    this.send({ thing: "task-grid", component: "control" }, "setVisible", { visible: !board });
    this.send({ thing: "task-kanban", component: "control" }, "setVisible", { visible: board });
  }

  onTaskRow(payload: { row?: number }): void {
    const task = this.#tasks[payload.row ?? -1];
    if (task) this.#taskId = task.id;
  }

  onTaskCard(payload: { card?: string }): void {
    this.#taskId = payload.card ?? "";
  }

  onTaskMove(payload: { card?: string; to?: string }): void {
    if (!payload.card || !payload.to) return;
    const status = payload.to === "todo" ? "todo" : payload.to === "doing" ? "doing" : "done";
    this.#api("PATCH", `tasks/${payload.card}`, { status }, "tasks-reload");
  }

  onDriveAction(payload: { name?: string }): void {
    const name = payload.name ?? "";
    if (name === "folder") this.onCreate();
    if (name === "upload") this.#uploadDrive();
    if (name === "download") this.#api("GET", `drive/${this.#driveId}/download`, undefined, "drive-download");
    if (name === "star") this.#api("POST", `drive/${this.#driveId}/star`, {}, "drive-changed");
    if (name === "trash") this.#api("POST", `drive/${this.#driveId}/trash`, {}, "drive-changed");
    if (name === "restore") this.#api("POST", `drive/${this.#driveId}/restore`, {}, "drive-changed");
    if (name === "share") {
      const node = this.#drive.find((item) => item.id === this.#driveId);
      this.#toast(node ? `공유 링크: /share/${node.id}` : "파일을 선택하세요.");
    }
  }

  onDriveTree(payload: { text?: string }): void {
    const node = this.#drive.find((item) => item.name === payload.text);
    if (node) this.#driveId = node.id;
  }

  onDriveRow(payload: { row?: number }): void {
    const visible = this.#drive.filter((node) => node.parentId === this.#driveId || node.id === this.#driveId);
    const node = visible[payload.row ?? -1] ?? this.#drive[payload.row ?? -1];
    if (node) this.#driveId = node.id;
  }

  onApprovalNew(payload: { name?: string }): void {
    const templates: Record<string, string> = { leave: "휴가 신청", expense: "지출 결의", buy: "구매 요청", general: "일반 품의" };
    const template = templates[payload.name ?? ""] ?? "일반 품의";
    this.#api("POST", "approvals", { template, title: `${template} 초안`, body: `${template} 내용을 입력했습니다.` }, "approval-changed");
  }

  onApprovalPick(payload: { itemIndex?: number }): void {
    const approval = this.#approvals[payload.itemIndex ?? -1];
    if (approval) this.#showApproval(approval);
  }

  onApprove(): void {
    this.#actApproval("approve");
  }

  onReject(): void {
    this.#actApproval("reject");
  }

  onOrg(payload: { text?: string }): void {
    const dept = this.#departments.find((item) => item.name === payload.text);
    const members = dept ? this.#members.filter((member) => member.deptId === dept.id || dept.id === "d-root") : this.#members;
    this.send({ thing: "org-list", component: "list-box" }, "setItems", { items: members.map((member) => `${member.name} · ${member.title ?? ""}`) });
  }

  onMember(payload: { itemIndex?: number }): void {
    const member = this.#members[payload.itemIndex ?? -1];
    if (member) this.#showMember(member);
  }

  onGlobalSearch(payload: { text?: string }): void {
    this.#runSearch(payload.text ?? "");
  }

  onSearchHit(payload: { itemIndex?: number }): void {
    const hit = this.#searchHits[payload.itemIndex ?? -1];
    this.send({ thing: "search-modal", component: "modal" }, "close", {});
    if (!hit) return;
    if (hit.kind === "message" || hit.kind === "channel") this.#open("messenger");
    else if (hit.kind === "doc") {
      this.#open("docs");
      this.#loadDoc(hit.id);
    } else if (hit.kind === "wiki") this.#open("wiki");
    else if (hit.kind === "record" || hit.kind === "base") this.#open("base");
    else if (hit.kind === "task") this.#open("tasks");
    else if (hit.kind === "event") this.#open("calendar");
    else if (hit.kind === "file") this.#open("drive");
    else if (hit.kind === "approval") this.#open("approval");
    else if (hit.kind === "user") this.#open("contacts");
  }

  onChanged(): void {
    /* document-tree listener; the editor also listens. */
  }

  onApi(payload: { ok?: boolean; status?: number; data?: unknown; error?: string; context?: { kind: string } }): void {
    const kind = payload.context?.kind ?? "";
    const data = asRecord(payload.data);
    if (!payload.ok) {
      this.#toast(asString(data.error, payload.error ?? "요청에 실패했습니다."));
      return;
    }
    if (kind === "login") {
      this.token = asString(data.token);
      this.#user = asRecord(data.user) as Member;
      const workspace = asRecord(data.workspace);
      if (asString(workspace.orgName) || asString(workspace.name)) this.#setWorkspace(workspace);
      this.send(this.api, "setAuth", { auth: { kind: "bearer", token: this.token } });
      this.#api("GET", "bootstrap", undefined, "bootstrap");
      return;
    }
    if (kind === "bootstrap") {
      this.#applyBootstrap(data);
      this.#loggedIn = true;
      this.#showLogin(false);
      this.#mobilePane = this.#compact ? "list" : "detail";
      this.#open("messenger");
      this.#toast(`${this.#user?.name ?? ""}님, 환영합니다.`);
      return;
    }
    if (kind === "messages" || kind === "messages-reload") {
      if (kind === "messages-reload") {
        this.#api("GET", `channels/${this.#channelId}/messages`, undefined, "messages");
        return;
      }
      this.#messages = Array.isArray(data.messages) ? (data.messages as Message[]) : [];
      this.#renderMessages();
      this.#api("POST", `channels/${this.#channelId}/read`, {}, "noop");
      return;
    }
    if (kind === "doc-loaded") {
      const doc = asRecord(data.doc);
      this.#docId = asString(doc.id);
      if (doc.tree) this.send(this.document, "load", { tree: doc.tree });
      const comments = Array.isArray(data.comments) ? data.comments : [];
      this.send({ thing: "docs-comments", component: "list-box" }, "setItems", {
        items: comments.map((comment) => {
          const item = asRecord(comment);
          return `${this.#nameOf(asString(item.authorId))}: ${asString(item.text)}`;
        }),
      });
      return;
    }
    if (kind === "doc-saved") {
      this.#toast("문서를 저장했습니다.");
      return;
    }
    if (kind === "doc-created") {
      this.#api("GET", "docs", undefined, "docs-reload");
      return;
    }
    if (kind === "docs-reload") {
      this.#docs = Array.isArray(data.docs) ? (data.docs as Doc[]) : [];
      this.#fillSide();
      return;
    }
    if (kind === "channel-created") {
      this.#api("GET", "bootstrap", undefined, "bootstrap");
      return;
    }
    if (kind === "wiki-pages") {
      this.#pages = Array.isArray(data.pages) ? (data.pages as WikiPage[]) : [];
      this.#renderWiki();
      return;
    }
    if (kind === "base-records" || kind === "base-changed") {
      if (kind === "base-changed") {
        this.#api("GET", "tables/tbl-accounts/records", undefined, "base-records");
        return;
      }
      this.#records = Array.isArray(data.records) ? (data.records as RecordItem[]) : [];
      this.#renderBase(this.#records);
      return;
    }
    if (kind === "events-reload" || kind === "events") {
      this.#events = Array.isArray(data.events) ? (data.events as EventItem[]) : this.#events;
      this.send(this.calendar, "setEvents", { events: this.#events });
      return;
    }
    if (kind === "tasks-reload" || kind === "task-created") {
      this.#api("GET", "tasks", undefined, "tasks");
      return;
    }
    if (kind === "tasks") {
      this.#tasks = Array.isArray(data.tasks) ? (data.tasks as Task[]) : [];
      this.#renderTasks();
      return;
    }
    if (kind === "drive-changed") {
      this.#api("GET", "drive", undefined, "drive");
      return;
    }
    if (kind === "drive") {
      this.#drive = Array.isArray(data.nodes) ? (data.nodes as DriveNode[]) : [];
      this.#renderDrive();
      return;
    }
    if (kind === "drive-download") {
      const name = asString(data.name, "download.txt");
      if (data.url) this.#toast(`다운로드 URL이 준비되었습니다.`);
      else this.send(this.download, "save", { name, text: asString(data.text) });
      return;
    }
    if (kind === "approval-changed") {
      this.#api("GET", "approvals", undefined, "approvals");
      this.send({ thing: "approval-modal", component: "modal" }, "close", {});
      return;
    }
    if (kind === "approvals") {
      this.#approvals = Array.isArray(data.approvals) ? (data.approvals as Approval[]) : [];
      this.#fillSide();
      this.send({ thing: "approval-list", component: "list-box" }, "setItems", {
        items: this.#approvals.map((item) => `${item.template} · ${item.title} · ${statusKo(item.status)}`),
      });
      return;
    }
    if (kind === "search") {
      const results = Array.isArray(data.results) ? data.results : [];
      this.#searchHits = results.map((hit) => {
        const item = asRecord(hit);
        return { kind: asString(item.kind), id: asString(item.id).replace(/^.*#/, ""), title: asString(item.title) };
      });
      this.send({ thing: "search-list", component: "list-box" }, "setItems", {
        items: this.#searchHits.map((hit) => `[${kindKo(hit.kind)}] ${hit.title}`),
      });
    }
  }

  onPicked(payload: { cancelled?: boolean; name?: string; data?: string; error?: string }): void {
    if (payload.cancelled || payload.error) return;
    if (this.#pendingDocx === "import" && payload.data) {
      this.#pendingDocx = "";
      const base64 = payload.data.includes(",") ? payload.data.split(",")[1] ?? "" : payload.data;
      this.send(this.zip, "unpack", { bytes: base64, reply: this.replyTo("onZipUnpacked") });
      return;
    }
    this.#api("POST", "drive/files", { name: payload.name ?? "upload.txt", parentId: this.#driveId, text: payload.data ?? "", mime: "text/plain" }, "drive-changed");
  }

  onZipUnpacked(payload: { files?: unknown; error?: string }): void {
    if (payload.error) {
      this.#toast(payload.error);
      return;
    }
    this.send(this.ooxml, "read", { files: payload.files, reply: this.replyTo("onOoxmlRead") });
  }

  onOoxmlRead(payload: { package?: unknown; error?: string }): void {
    if (payload.error) {
      this.#toast(payload.error);
      return;
    }
    this.send(this.docx, "decode", { package: payload.package, reply: this.replyTo("onDocxDecoded") });
  }

  onDocxDecoded(payload: { tree?: unknown; error?: string }): void {
    if (payload.error) {
      this.#toast(payload.error);
      return;
    }
    this.send(this.document, "load", { tree: payload.tree });
    this.#toast("docx 문서를 가져왔습니다.");
  }

  #api(method: string, resource: string, body: unknown, kind: string): void {
    this.send(this.api, "execute", { method, resource, body, reply: this.replyTo("onApi", { kind }) });
  }

  #applyBootstrap(data: Record<string, unknown>): void {
    this.#setWorkspace(asRecord(data.workspace));
    this.#members = asList<Member>(data.members);
    this.#channels = asList<Channel>(data.channels);
    this.#channelId = this.#channels.find((channel) => channel.id === "c-general" || channel.name === "일반")?.id ?? this.#channels[0]?.id ?? "";
    this.#docs = asList<Doc>(data.docs);
    this.#docId = "";
    this.#spaces = asList(data.spaces);
    this.#events = asList<EventItem>(data.events);
    this.send(this.calendar, "setSession", { userId: this.#user?.id ?? "", members: this.#members });
    this.send(this.calendar, "setCalendars", { calendars: asList(data.calendars) });
    this.send(this.calendar, "setEvents", { events: this.#events });
    this.#tasks = asList<Task>(data.tasks);
    this.#drive = asList<DriveNode>(data.drive);
    this.#approvals = asList<Approval>(data.approvals);
    this.#departments = asList(data.departments);
    this.#mail = asList(data.mail);
    this.#minutes = asList(data.minutes);
    this.#okr = asList(data.okr);
    this.#forms = asList(data.forms);
    this.#notices = asList(data.notices);
    if (this.#user) {
      this.send({ thing: "me", component: "avatar" }, "setProps", { name: this.#user.name, presence: (this.#user.presence as "online") ?? "online" });
    }
    this.send(this.calendar, "setEvents", { events: this.#events });
    this.#renderTasks();
    this.#renderDrive();
    this.send({ thing: "approval-list", component: "list-box" }, "setItems", {
      items: this.#approvals.map((item) => `${item.template} · ${item.title} · ${statusKo(item.status)}`),
    });
    this.send({ thing: "org-list", component: "list-box" }, "setItems", { items: this.#members.map((member) => `${member.name} · ${member.title ?? ""}`) });
    this.send({ thing: "org-tree", component: "tree-view" }, "setItems", { items: this.#deptTree() });
    this.send({ thing: "mail-list", component: "list-box" }, "setItems", { items: this.#mail.map((item) => `${item.subject} · ${item.from}`) });
    this.send({ thing: "minutes-list", component: "list-box" }, "setItems", { items: this.#minutes.map((item) => item.title) });
    this.send({ thing: "okr-list", component: "list-box" }, "setItems", { items: this.#okr.map((item) => `${item.objective} (${item.progress ?? 0}%)`) });
    this.send({ thing: "forms-list", component: "list-box" }, "setItems", { items: this.#forms.map((item) => `${item.title} · 응답 ${item.responses ?? 0}`) });
    this.send({ thing: "workplace-list", component: "list-box" }, "setItems", { items: this.#notices.map((item) => item.title) });
    this.#api("GET", "tables/tbl-accounts/records", undefined, "base-records");
    const space = this.#spaces[0];
    if (space) this.#api("GET", `wiki/${space.id}/pages`, undefined, "wiki-pages");
  }

  #open(module: ModuleId): void {
    this.module = module;
    const index = MODULES.indexOf(module);
    this.send({ thing: "workspace", component: "panel" }, "setActiveCard", { index });
    this.send({ thing: "side-title", component: "label" }, "setCaption", { caption: SIDE_TITLES[module] });
    this.send({ thing: "mobile-title", component: "label" }, "setCaption", { caption: SIDE_TITLES[module] });
    this.#applyChrome();
    const tree = module === "wiki" || module === "drive" || module === "contacts";
    this.send({ thing: "side-list", component: "control" }, "setVisible", { visible: !tree });
    this.send({ thing: "side-tree", component: "control" }, "setVisible", { visible: tree });
    this.#fillSide();
    if (module === "messenger") this.#loadChannel(this.#channelId || this.#channels[0]?.id || "c-general");
    if (module === "docs" && this.#docs[0] && !this.#docId) this.#loadDoc(this.#docs[0].id);
    if (module === "wiki") this.#renderWiki();
    if (module === "base") this.#renderBase(this.#records);
    if (module === "calendar") this.send(this.calendar, "open", {});
    if (module === "tasks") this.#renderTasks();
    if (module === "drive") this.#renderDrive();
  }

  #fillSide(): void {
    if (this.module === "messenger") {
      this.send({ thing: "side-list", component: "list-box" }, "setItems", {
        items: this.#channels.map((channel) => `${channel.type === "dm" ? "DM" : "#"} ${channel.name}`),
      });
    } else if (this.module === "docs") {
      this.send({ thing: "side-list", component: "list-box" }, "setItems", { items: this.#docs.map((doc) => doc.title) });
    } else if (this.module === "approval") {
      this.send({ thing: "side-list", component: "list-box" }, "setItems", { items: this.#approvals.map((item) => item.title) });
    } else if (this.module === "tasks") {
      this.send({ thing: "side-list", component: "list-box" }, "setItems", { items: ["내 할 일", "받은 편지함", "운영"] });
    } else if (this.module === "wiki") {
      this.send({ thing: "side-tree", component: "tree-view" }, "setItems", { items: [{ text: this.#spaces[0]?.name ?? "위키", expanded: true, children: this.#pages.filter((page) => !page.parentId).map((page) => ({ text: page.title, expanded: true, children: this.#pages.filter((child) => child.parentId === page.id).map((child) => ({ text: child.title })) })) }] });
    } else if (this.module === "drive") {
      this.send({ thing: "side-tree", component: "tree-view" }, "setItems", { items: this.#driveTree("n-root") });
    } else if (this.module === "contacts") {
      this.send({ thing: "side-tree", component: "tree-view" }, "setItems", { items: this.#deptTree() });
    } else {
      this.send({ thing: "side-list", component: "list-box" }, "setItems", { items: [SIDE_TITLES[this.module]] });
    }
  }

  #loadChannel(channelId: string): void {
    this.#channelId = channelId;
    const channel = this.#channels.find((item) => item.id === channelId);
    this.send({ thing: "msg-title", component: "label" }, "setCaption", { caption: channel ? `${channel.type === "dm" ? "" : "# "}${channel.name}` : "메신저" });
    this.#api("GET", `channels/${channelId}/messages`, undefined, "messages");
  }

  #visibleMessages(): Message[] {
    return this.#messages.filter((message) => !message.threadId);
  }

  #renderMessages(): void {
    const visible = this.#visibleMessages();
    this.send({ thing: "msg-list", component: "list-box" }, "setItems", {
      items: visible.map((message) => {
        const flags = `${message.pinned ? "📌 " : ""}${message.urgent ? "🚨 " : ""}`;
        const reactions = Object.entries(message.reactions ?? {})
          .filter(([, users]) => users.length)
          .map(([emoji, users]) => `${emoji}${users.length}`)
          .join(" ");
        const time = (message.createdAt ?? "").slice(11, 16);
        return `${flags}${this.#nameOf(message.authorId)}${time ? `  ${time}` : ""}  ${message.text}${reactions ? `  ${reactions}` : ""}`;
      }),
      icons: visible.map((message) => this.#initials(message.authorId)),
    });
  }

  #loadDoc(docId: string): void {
    this.#docId = docId;
    const title = this.#docs.find((doc) => doc.id === docId)?.title ?? "문서";
    this.send({ thing: "docs-title", component: "label" }, "setCaption", { caption: title });
    this.#api("GET", `docs/${docId}`, undefined, "doc-loaded");
  }

  #renderWiki(): void {
    this.send({ thing: "wiki-tree", component: "tree-view" }, "setItems", {
      items: this.#pages.filter((page) => !page.parentId).map((page) => ({
        text: page.title,
        expanded: true,
        children: this.#pages.filter((child) => child.parentId === page.id).map((child) => ({ text: child.title })),
      })),
    });
    this.send({ thing: "wiki-title", component: "label" }, "setCaption", { caption: this.#spaces[0]?.name ?? "위키" });
  }

  #renderBase(records: RecordItem[]): void {
    this.send({ thing: "base-grid", component: "grid" }, "setRows", {
      rows: records.map((record) => [
        String(record.values["f-name"] ?? ""),
        String(record.values["f-stage"] ?? ""),
        String(record.values["f-amount"] ?? ""),
        this.#nameOf(String(record.values["f-owner"] ?? "")),
        String(record.values["f-close"] ?? ""),
      ]),
    });
    const stages = ["리드", "미팅", "제안", "계약"];
    this.send({ thing: "base-kanban", component: "kanban-board" }, "setColumns", {
      columns: stages.map((stage) => ({
        id: stage,
        title: stage,
        cards: records.filter((record) => record.values["f-stage"] === stage).map((record) => ({
          id: record.id,
          title: String(record.values["f-name"] ?? record.id),
          assignee: this.#nameOf(String(record.values["f-owner"] ?? "")),
          due: String(record.values["f-close"] ?? ""),
        })),
      })),
    });
  }

  #openRecord(record: RecordItem): void {
    this.#recordId = record.id;
    this.send({ thing: "record-name", component: "edit" }, "setText", { text: String(record.values["f-name"] ?? "") });
    this.send({ thing: "record-amount", component: "edit" }, "setText", { text: String(record.values["f-amount"] ?? "") });
    this.send({ thing: "record-stage", component: "combo-box" }, "setText", { text: String(record.values["f-stage"] ?? "") });
    this.send({ thing: "record-modal", component: "modal" }, "open", { title: String(record.values["f-name"] ?? "레코드") });
  }


  #renderTasks(): void {
    this.send({ thing: "task-grid", component: "grid" }, "setRows", {
      rows: this.#tasks.map((task) => [task.title, statusKo(task.status), this.#nameOf(task.assigneeId ?? ""), task.due ?? "", task.priority ?? ""]),
    });
    const cols = [
      { id: "todo", title: "할 일" },
      { id: "doing", title: "진행 중" },
      { id: "done", title: "완료" },
    ];
    this.send({ thing: "task-kanban", component: "kanban-board" }, "setColumns", {
      columns: cols.map((col) => ({
        ...col,
        cards: this.#tasks.filter((task) => task.status === col.id).map((task) => ({
          id: task.id,
          title: task.parentId ? `↳ ${task.title}` : task.title,
          assignee: this.#nameOf(task.assigneeId ?? ""),
          due: task.due,
          tags: task.priority ? [task.priority] : [],
        })),
      })),
    });
  }

  #renderDrive(): void {
    this.send({ thing: "drive-tree", component: "tree-view" }, "setItems", { items: this.#driveTree("n-root") });
    this.send({ thing: "drive-grid", component: "grid" }, "setRows", {
      rows: this.#drive.map((node) => [node.name, node.type === "folder" ? "폴더" : "파일", node.starred ? "★" : "", node.trashed ? "휴지통" : ""]),
    });
  }

  #driveTree(parentId: string): Array<{ text: string; expanded?: boolean; children?: unknown[] }> {
    return this.#drive.filter((node) => node.parentId === parentId && !node.trashed).map((node) => ({
      text: node.name,
      expanded: true,
      children: node.type === "folder" ? this.#driveTree(node.id) : undefined,
    }));
  }

  #deptTree(): Array<{ text: string; expanded?: boolean; children?: unknown[] }> {
    const walk = (parentId: string): Array<{ text: string; expanded?: boolean; children?: unknown[] }> =>
      this.#departments.filter((dept) => dept.parentId === parentId).map((dept) => ({ text: dept.name, expanded: true, children: walk(dept.id) }));
    const root = this.#departments.find((dept) => !dept.parentId);
    return root ? [{ text: root.name, expanded: true, children: walk(root.id) }] : walk("");
  }

  #showApproval(approval: Approval): void {
    this.#approvalId = approval.id;
    const trail = Array.isArray(approval.trail) ? approval.trail.map((entry) => JSON.stringify(entry)).join("\n") : "";
    this.send({ thing: "approval-body", component: "memo" }, "setText", { text: `${approval.template}\n${approval.title}\n상태: ${statusKo(approval.status)}\n\n${approval.body ?? ""}\n\n이력\n${trail}` });
    this.send({ thing: "approval-modal", component: "modal" }, "open", { title: approval.title });
  }

  #actApproval(action: "approve" | "reject"): void {
    this.send({ thing: "approval-comment", component: "memo" }, "getText", { reply: this.replyTo("onApprovalComment", { action }) });
  }

  onApprovalComment(payload: { text?: string; context?: { action: string } }): void {
    if (!this.#approvalId) return;
    this.#api("POST", `approvals/${this.#approvalId}/${payload.context?.action ?? "approve"}`, { comment: payload.text ?? "" }, "approval-changed");
  }

  #showMember(member: Member): void {
    this.send({ thing: "org-profile", component: "label" }, "setCaption", {
      caption: `${member.name} · ${member.title ?? ""} · ${member.email ?? ""} · ${member.phone ?? ""} · ${member.role ?? ""}`,
    });
    this.send({ thing: "org-avatar", component: "avatar" }, "setProps", { name: member.name, presence: (member.presence as "online") ?? "offline" });
  }

  #openSearch(): void {
    this.send({ thing: "search-modal", component: "modal" }, "open", { title: "통합 검색" });
    this.send({ thing: "search-edit", component: "edit" }, "setFocus", {});
  }

  #runSearch(query: string): void {
    this.#api("GET", `search?q=${encodeURIComponent(query)}`, undefined, "search");
  }

  #showLogin(login: boolean): void {
    this.#loggedIn = !login;
    this.send({ thing: "onboard", component: "control" }, "setVisible", { visible: false });
    this.send({ thing: "login", component: "control" }, "setVisible", { visible: login });
    if (login) {
      for (const id of ["menu", "rail", "sidebar", "split", "workspace", "status", "mobile-header", "mobile-tabs"]) {
        this.send({ thing: id, component: "control" }, "setVisible", { visible: false });
      }
      return;
    }
    this.#applyChrome();
  }

  #showOnboard(): void {
    this.#loggedIn = false;
    this.send({ thing: "login", component: "control" }, "setVisible", { visible: false });
    this.send({ thing: "onboard", component: "control" }, "setVisible", { visible: true });
    this.send({ thing: "onboard-card", component: "panel" }, "setActiveCard", { index: 0 });
    for (const id of ["menu", "rail", "sidebar", "split", "workspace", "status", "mobile-header", "mobile-tabs"]) {
      this.send({ thing: id, component: "control" }, "setVisible", { visible: false });
    }
  }

  #setUsage(usage: "business" | "personal"): void {
    this.#usageType = usage;
    this.send({ thing: "onboard-usage-biz", component: "button" }, "setDown", { down: usage === "business" });
    this.send({ thing: "onboard-usage-personal", component: "button" }, "setDown", { down: usage === "personal" });
    this.send({ thing: "onboard-usage-biz", component: "control" }, "setClassName", { className: usage === "business" ? "w-full onboard-choice is-selected" : "w-full onboard-choice" });
    this.send({ thing: "onboard-usage-personal", component: "control" }, "setClassName", { className: usage === "personal" ? "w-full onboard-choice is-selected" : "w-full onboard-choice" });
    this.send({ thing: "onboard-start", component: "control" }, "setEnabled", { enabled: true });
  }

  #prepareStep2(): void {
    const personal = this.#usageType === "personal";
    this.send({ thing: "onboard-step2-title", component: "label" }, "setCaption", { caption: personal ? "개인팀 생성" : "기업 생성" });
    this.send({ thing: "onboard-org-label", component: "label" }, "setCaption", { caption: personal ? "개인팀" : "기업" });
    this.send({ thing: "onboard-org", component: "edit" }, "setProps", { label: personal ? "개인팀 / 워크스페이스 이름" : "기업 이름", placeholder: personal ? "개인팀 / 워크스페이스 이름" : "기업 이름" });
    this.send({ thing: "onboard-size-label", component: "label" }, "setCaption", { caption: personal ? "팀 규모" : "기업 규모" });
    const sizes = personal ? ["1명 (개인)", "2–5명 (소규모 팀)"] : ["1–10명", "11–50명", "51–200명", "201–1,000명", "1,000명 이상"];
    this.#orgSize = sizes[0] ?? this.#orgSize;
    this.send({ thing: "onboard-size", component: "combo-box" }, "setItems", { items: sizes, itemIndex: 0 });
    if (personal) {
      this.#jobTitle = "프리랜서 / 개인";
      this.send({ thing: "onboard-job", component: "combo-box" }, "setText", { text: "프리랜서 / 개인" });
    }
  }

  #setWorkspace(workspace: Record<string, unknown>): void {
    const name = asString(workspace.orgName, asString(workspace.name, this.#workspaceName));
    const byos = asString(workspace.storageMode) === "byos";
    this.#workspaceName = name || this.#workspaceName;
    this.#planBadge = byos ? "BYOS 무료" : "무료";
    const caption = `${this.#workspaceName} · ${this.#planBadge}`;
    this.send({ thing: "side-workspace", component: "label" }, "setCaption", { caption });
    this.send({ thing: "status", component: "status-bar" }, "setText", { text: `Wok.AI · ${caption}` });
    this.send({ thing: "rail-brand", component: "label" }, "setCaption", { caption: this.#workspaceName.slice(0, 4) || "Wok" });
  }

  #applyChrome(): void {
    if (!this.#loggedIn) return;
    this.send({ thing: "onboard", component: "control" }, "setVisible", { visible: false });
    this.send({ thing: "login", component: "control" }, "setVisible", { visible: false });
    const compact = this.#compact;
    const listPane = compact && this.#mobilePane === "list" && (this.module === "messenger" || this.module === "docs" || this.module === "wiki" || this.module === "drive" || this.module === "contacts" || this.module === "approval");
    this.send({ thing: "menu", component: "control" }, "setVisible", { visible: !compact });
    this.send({ thing: "rail", component: "control" }, "setVisible", { visible: !compact });
    this.send({ thing: "split", component: "control" }, "setVisible", { visible: !compact });
    this.send({ thing: "status", component: "control" }, "setVisible", { visible: !compact });
    this.send({ thing: "mobile-header", component: "control" }, "setVisible", { visible: compact });
    this.send({ thing: "mobile-tabs", component: "control" }, "setVisible", { visible: compact });
    this.send({ thing: "mobile-back", component: "control" }, "setVisible", { visible: compact && !listPane && (this.module === "messenger" || this.module === "docs") });
    this.send({ thing: "mobile-list", component: "control" }, "setVisible", { visible: compact && !listPane });
    this.send({ thing: "msg-actions", component: "control" }, "setBounds", { height: compact ? 84 : 40 });
    this.send({ thing: "msg-thread", component: "control" }, "setVisible", { visible: !compact });
    this.send({ thing: "sidebar", component: "control" }, "setVisible", { visible: (!compact || listPane) && this.module !== "calendar" });
    this.send({ thing: "split", component: "control" }, "setVisible", { visible: !compact && this.module !== "calendar" });
    this.send({ thing: "workspace", component: "control" }, "setVisible", { visible: !compact || !listPane });
    this.send(this.calendar, "setCompact", { compact });
    if (compact && listPane) {
      this.send({ thing: "sidebar", component: "control" }, "setAlign", { align: "client" });
    } else {
      this.send({ thing: "sidebar", component: "control" }, "setAlign", { align: "left" });
      this.send({ thing: "sidebar", component: "control" }, "setBounds", { width: 248 });
    }
  }

  #askViewport(): void {
    this.send({ thing: "ui", component: "ui" }, "getViewport", { reply: this.replyTo("onViewport") });
  }

  #logout(): void {
    this.token = "";
    this.#user = null;
    this.#loggedIn = false;
    this.send(this.api, "setAuth", { auth: { kind: "none" } });
    this.#showOnboard();
  }

  #toggleTheme(): void {
    this.dark = !this.dark;
    this.send({ thing: "app", component: "control" }, "setClassName", { className: this.dark ? "overflow-hidden wok-dark" : "overflow-hidden" });
    const bg = this.dark ? "#17181c" : "#f5f6f7";
    const fg = this.dark ? "#f5f6f7" : "#1f2329";
    this.send({ thing: "app", component: "control" }, "setStyle", { style: { background: bg, color: fg } });
    this.#toast(this.dark ? "다크 테마" : "라이트 테마");
  }

  #attach(): void {
    if (!this.picker) {
      this.#toast("이 환경에서는 파일 선택을 쓸 수 없습니다.");
      return;
    }
    this.send(this.picker, "pick", { as: "text", reply: this.replyTo("onPicked") });
  }

  #uploadDrive(): void {
    if (!this.picker) {
      this.#api("POST", "drive/files", { name: "메모.txt", parentId: this.#driveId, text: "드라이브에 올린 메모" }, "drive-changed");
      return;
    }
    this.send(this.picker, "pick", { as: "text", reply: this.replyTo("onPicked") });
  }

  #importDocx(): void {
    if (!this.picker) {
      this.#toast("브라우저에서 docx 파일을 선택하세요.");
      return;
    }
    this.#pendingDocx = "import";
    this.send(this.picker, "pick", { accept: ".docx", as: "dataURL", reply: this.replyTo("onPicked") });
  }

  #nameOf(userId: string): string {
    return this.#members.find((member) => member.id === userId)?.name ?? userId;
  }

  #initials(userId: string): string {
    const name = this.#nameOf(userId);
    return name.slice(0, 1) || "·";
  }

  #toast(message: string): void {
    this.send(this.toast, "show", { message });
  }
}

function asList<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function statusKo(status: string): string {
  if (status === "pending") return "대기";
  if (status === "approved" || status === "done") return status === "done" ? "완료" : "승인";
  if (status === "rejected") return "반려";
  if (status === "doing") return "진행 중";
  if (status === "todo") return "할 일";
  return status;
}

function kindKo(kind: string): string {
  const map: Record<string, string> = {
    message: "메시지",
    doc: "문서",
    wiki: "위키",
    record: "베이스",
    base: "베이스",
    task: "할 일",
    event: "일정",
    file: "파일",
    approval: "승인",
    user: "구성원",
    channel: "채널",
  };
  return map[kind] ?? kind;
}

export default WokShell;
