import { Avatar } from "vibe-prefab/components/avatar/index.js";
import { Button } from "vibe-prefab/components/button/index.js";
import { ButtonGroup } from "vibe-prefab/components/button-group/index.js";
import { Calendar } from "vibe-prefab/components/calendar/index.js";
import { CheckBox } from "vibe-prefab/components/check-box/index.js";
import { ComboBox } from "vibe-prefab/components/combo-box/index.js";
import { Control } from "vibe-prefab/components/control/index.js";
import { DatePicker } from "vibe-prefab/components/date-picker/index.js";
import { DocxCodec } from "vibe-prefab/components/docx-codec/index.js";
import { DocumentTree } from "vibe-prefab/components/document-tree/index.js";
import { Edit } from "vibe-prefab/components/edit/index.js";
import { FileDownload } from "vibe-prefab/components/file-download/index.js";
import { FindDialog } from "vibe-prefab/components/find-dialog/index.js";
import { Form } from "vibe-prefab/components/form/index.js";
import { Grid } from "vibe-prefab/components/grid/index.js";
import { HttpFetch } from "vibe-prefab/components/http-fetch/index.js";
import { KanbanBoard } from "vibe-prefab/components/kanban-board/index.js";
import { Label } from "vibe-prefab/components/label/index.js";
import { ListBox } from "vibe-prefab/components/list-box/index.js";
import { Memo } from "vibe-prefab/components/memo/index.js";
import { Menu } from "vibe-prefab/components/menu/index.js";
import { MessageDialog } from "vibe-prefab/components/message-dialog/index.js";
import { Modal } from "vibe-prefab/components/modal/index.js";
import { OoxmlPackageCodec } from "vibe-prefab/components/ooxml-package/index.js";
import { Panel } from "vibe-prefab/components/panel/index.js";
import { RestClient } from "vibe-prefab/components/rest-client/index.js";
import { RichTextEditor } from "vibe-prefab/components/rich-text-editor/index.js";
import { ScheduleView } from "vibe-prefab/components/schedule-view/index.js";
import { Splitter } from "vibe-prefab/components/splitter/index.js";
import { StatusBar } from "vibe-prefab/components/status-bar/index.js";
import { Tabs } from "vibe-prefab/components/tabs/index.js";
import { TextSearch } from "vibe-prefab/components/text-search/index.js";
import { Toast } from "vibe-prefab/components/toast/index.js";
import { TreeView } from "vibe-prefab/components/tree-view/index.js";
import { ZipCodec } from "vibe-prefab/components/zip-codec/index.js";
import { type ComponentSpec, Program, type ProgramOptions, use } from "vibe-prefab/framework/program.js";
import { WokShell } from "./components/wok-shell/index.js";

export const SHELL = { thing: "shell", component: "wok-shell" } as const;
export const API = { thing: "net", component: "api" } as const;

const NAV = [
  { name: "messenger", caption: "메신저", icon: "💬" },
  { name: "docs", caption: "문서", icon: "📄" },
  { name: "wiki", caption: "위키", icon: "📚" },
  { name: "base", caption: "베이스", icon: "▦" },
  { name: "calendar", caption: "캘린더", icon: "📅" },
  { name: "tasks", caption: "할 일", icon: "✅" },
  { name: "drive", caption: "드라이브", icon: "📁" },
  { name: "approval", caption: "승인", icon: "📝" },
  { name: "contacts", caption: "조직도", icon: "👥" },
  { name: "mail", caption: "메일", icon: "✉️" },
  { name: "minutes", caption: "회의록", icon: "🗒️" },
  { name: "okr", caption: "OKR", icon: "🎯" },
  { name: "forms", caption: "설문", icon: "📋" },
  { name: "workplace", caption: "워크플레이스", icon: "🏠" },
];

const MORE_MODULES = [
  { name: "wiki", caption: "위키" },
  { name: "base", caption: "베이스" },
  { name: "drive", caption: "드라이브" },
  { name: "approval", caption: "승인" },
  { name: "contacts", caption: "조직도" },
  { name: "mail", caption: "메일" },
  { name: "minutes", caption: "회의록" },
  { name: "okr", caption: "OKR" },
  { name: "forms", caption: "설문" },
  { name: "workplace", caption: "워크플레이스" },
];

type UiOptions = {
  ui: ComponentSpec;
  http?: ComponentSpec;
  picker?: ComponentSpec | null;
  apiBase?: string;
  program?: ProgramOptions;
};

function control(id: string, props: Record<string, unknown>, key: string, widget: ComponentSpec["type"], widgetProps: Record<string, unknown> = {}) {
  return {
    id,
    components: [use("control", Control, props), use(key, widget, widgetProps)],
  };
}

/** Browser (or headless) Wok.AI workspace. Platform pieces: ui, http, optional file-pick. */
export function createWokUiProgram(options: UiOptions): Program {
  const program = new Program(options.program);
  const click = { ...SHELL, action: "onUi" };
  program.addThing({ id: "ui", components: [options.ui] });
  program.addThing({
    id: "net",
    components: [
      options.http ?? use("http", HttpFetch),
      use("api", RestClient, { baseURL: options.apiBase ?? "http://127.0.0.1:8787/api/", timeout: 20000 }),
    ],
  });
  program.addThing({ id: "search", components: [use("text-search", TextSearch, { textFields: ["title", "body"], tagField: "kind" })] });
  program.addThing({ id: "toast", components: [use("toast", Toast, { duration: 3200 })] });
  program.addThing({ id: "dialog", components: [use("message-dialog", MessageDialog, { title: "Wok.AI" })] });
  program.addThing({ id: "find", components: [use("find-dialog", FindDialog, { onFind: { ...SHELL, action: "onFind" } })] });
  program.addThing({ id: "download", components: [use("file-download", FileDownload)] });
  program.addThing({ id: "zip", components: [use("zip-codec", ZipCodec)] });
  program.addThing({ id: "ooxml", components: [use("ooxml-package", OoxmlPackageCodec)] });
  program.addThing({ id: "docx", components: [use("docx-codec", DocxCodec)] });
  if (options.picker) program.addThing({ id: "picker", components: [options.picker] });

  program.addThing(control("app", { align: "client", width: 1280, height: 800, className: "overflow-hidden" }, "form", Form, { caption: "Wok.AI", borderStyle: "none", closable: false, onKeyDown: { ...SHELL, action: "onKey" } }));
  program.addThing(control("menu", { parent: "app", align: "top", height: 44, visible: false, className: "px-3" }, "menu", Menu, {
    items: [
      { name: "search", caption: "검색", shortcut: "Ctrl+K" },
      { name: "theme", caption: "테마 전환" },
      { name: "logout", caption: "로그아웃" },
    ],
    onClick: { ...SHELL, action: "onMenu" },
  }));

  program.addThing(control("mobile-header", { parent: "app", align: "top", height: 52, visible: false, className: "flex items-center" }, "panel", Panel, { layout: "absolute", padding: 6 }));
  program.addThing(control("mobile-back", { parent: "mobile-header", align: "left", width: 52, className: "min-h-[44px]" }, "button", Button, { caption: "뒤로", variant: "ghost", onClick: { ...SHELL, action: "onMobileBack" } }));
  program.addThing(control("mobile-list", { parent: "mobile-header", align: "left", width: 52, className: "min-h-[44px]" }, "button", Button, { caption: "목록", variant: "ghost", onClick: { ...SHELL, action: "onMobileList" } }));
  program.addThing(control("mobile-search", { parent: "mobile-header", align: "right", width: 52, className: "min-h-[44px]" }, "button", Button, { caption: "검색", variant: "ghost", onClick: { ...SHELL, action: "onMobileSearch" } }));
  program.addThing(control("mobile-theme", { parent: "mobile-header", align: "right", width: 52, className: "min-h-[44px]" }, "button", Button, { caption: "테마", variant: "ghost", onClick: { ...SHELL, action: "onMobileTheme" } }));
  program.addThing(control("mobile-me", { parent: "mobile-header", align: "right", width: 44, className: "min-h-[44px]" }, "avatar", Avatar, { name: "한지민", size: 32, presence: "online", onClick: { ...SHELL, action: "onMe" } }));
  program.addThing(control("mobile-title", { parent: "mobile-header", align: "client" }, "label", Label, { caption: "메신저", alignment: "center" }));

  program.addThing(control("login", { parent: "app", align: "client", className: "flex items-center justify-center" }, "panel", Panel, { layout: "absolute" }));
  program.addThing(control("login-card", { parent: "login", align: "center", width: 420, height: 460, className: "max-w-[420px]" }, "panel", Panel, { layout: "stack", padding: 32, gap: 12, frame: "none" }));
  program.addThing(control("login-brand", { parent: "login-card", height: 44, width: 356, className: "w-full" }, "label", Label, { caption: "Wok.AI", alignment: "center" }));
  program.addThing(control("login-sub", { parent: "login-card", height: 28, width: 356, className: "w-full" }, "label", Label, { caption: "한빛테크 워크스페이스에 로그인", alignment: "center" }));
  program.addThing(control("login-email", { parent: "login-card", height: 64, width: 356, className: "min-h-[44px] w-full" }, "edit", Edit, { kind: "email", text: "jimin@hanbit.wok", placeholder: "이메일", label: "이메일" }));
  program.addThing(control("login-password", { parent: "login-card", height: 64, width: 356, className: "min-h-[44px] w-full" }, "edit", Edit, { kind: "password", text: "wok1234", placeholder: "비밀번호", label: "비밀번호", onSubmit: { ...SHELL, action: "onLogin" } }));
  program.addThing(control("login-go", { parent: "login-card", height: 44, width: 356, className: "min-h-[44px] w-full" }, "button", Button, { caption: "로그인", kind: "default", variant: "primary", onClick: { ...SHELL, action: "onLogin" } }));
  program.addThing(control("login-hint", { parent: "login-card", height: 40, width: 356, className: "w-full" }, "label", Label, { caption: "데모 계정  jimin@hanbit.wok  /  wok1234", alignment: "center", wordWrap: true }));

  program.addThing(control("rail", { parent: "app", align: "left", width: 64, visible: false, className: "overflow-y-auto" }, "panel", Panel, { layout: "absolute", padding: 6 }));
  program.addThing(control("rail-brand", { parent: "rail", align: "top", height: 36 }, "label", Label, { caption: "Wok", alignment: "center" }));
  program.addThing(control("me", { parent: "rail", align: "bottom", height: 48 }, "avatar", Avatar, { name: "한지민", size: 32, presence: "online", onClick: { ...SHELL, action: "onMe" } }));
  program.addThing(control("rail-theme", { parent: "rail", align: "bottom", height: 36, hint: "테마 전환" }, "button", Button, { caption: "◐", variant: "ghost", flat: true, onClick: { ...SHELL, action: "onMobileTheme" } }));
  program.addThing(control("nav", { parent: "rail", align: "client" }, "button-group", ButtonGroup, {
    orientation: "vertical",
    showCaptions: false,
    buttons: NAV.map((item) => ({ ...item, hint: item.caption })),
    onClick: { ...SHELL, action: "onNav" },
  }));

  program.addThing(control("sidebar", { parent: "app", align: "left", width: 248, visible: false, className: "overflow-hidden" }, "panel", Panel, { layout: "absolute", padding: 12 }));
  program.addThing(control("side-title", { parent: "sidebar", align: "top", height: 32 }, "label", Label, { caption: "메신저" }));
  program.addThing(control("side-search", { parent: "sidebar", align: "top", height: 40, className: "min-h-[40px]" }, "edit", Edit, { kind: "search", placeholder: "검색  ⌘K", onSubmit: { ...SHELL, action: "onSideSearch" } }));
  program.addThing(control("side-new", { parent: "sidebar", align: "bottom", height: 40, className: "min-h-[40px]" }, "button", Button, { caption: "새로 만들기", variant: "secondary", onClick: { ...SHELL, action: "onCreate" } }));
  program.addThing(control("side-list", { parent: "sidebar", align: "client" }, "list-box", ListBox, { onClick: { ...SHELL, action: "onSide" } }));
  program.addThing(control("side-tree", { parent: "sidebar", align: "client", visible: false }, "tree-view", TreeView, { onChange: { ...SHELL, action: "onTree" } }));
  program.addThing(control("split", { parent: "app", align: "left", width: 6, visible: false }, "splitter", Splitter, { target: "sidebar", minSize: 180 }));

  program.addThing(control("workspace", { parent: "app", align: "client", visible: false }, "panel", Panel, { layout: "cards", activeCard: 0 }));

  addMessenger(program, click);
  addDocs(program);
  addWiki(program);
  addBase(program);
  addCalendar(program);
  addTasks(program);
  addDrive(program);
  addApproval(program);
  addContacts(program);
  addSuite(program, "mail", "메일", "받은편지함 목록입니다. 보내기와 스레드는 이어서 확장합니다.");
  addSuite(program, "minutes", "회의록", "회의록 초안과 목록입니다.");
  addSuite(program, "okr", "OKR", "목표와 핵심 결과 진행률입니다.");
  addSuite(program, "forms", "설문", "설문 양식과 응답 수입니다.");
  addSuite(program, "workplace", "워크플레이스", "공지와 바로가기입니다.");

  program.addThing(control("mobile-tabs", { parent: "app", align: "bottom", height: 64, visible: false }, "button-group", ButtonGroup, {
    buttons: [
      { name: "messenger", caption: "메신저", icon: "💬" },
      { name: "docs", caption: "문서", icon: "📄" },
      { name: "calendar", caption: "캘린더", icon: "📅" },
      { name: "tasks", caption: "할 일", icon: "✅" },
      { name: "more", caption: "더보기", icon: "⋯" },
    ],
    onClick: { ...SHELL, action: "onMobileTab" },
  }));

  program.addThing(control("status", { parent: "app", align: "bottom", height: 28, visible: false }, "status-bar", StatusBar, { simpleText: "Wok.AI · 한빛테크" }));

  program.addThing({
    id: "search-modal",
    components: [
      use("control", Control, { width: 560, height: 420, className: "max-w-[94vw]" }),
      use("modal", Modal, { title: "통합 검색", mode: "dialog" }),
    ],
  });
  program.addThing(control("search-edit", { parent: "search-modal", left: 16, top: 16, width: 520, height: 40, className: "min-h-[44px]" }, "edit", Edit, { kind: "search", placeholder: "메시지, 문서, 위키, 베이스, 할 일, 일정, 파일, 승인, 구성원", onSubmit: { ...SHELL, action: "onGlobalSearch" }, onChange: { ...SHELL, action: "onGlobalSearch" } }));
  program.addThing(control("search-list", { parent: "search-modal", left: 16, top: 68, width: 520, height: 320 }, "list-box", ListBox, { onClick: { ...SHELL, action: "onSearchHit" } }));

  program.addThing({
    id: "more-modal",
    components: [
      use("control", Control, { width: 360, height: 480, className: "max-w-[94vw]" }),
      use("modal", Modal, { title: "더보기", mode: "drawer", side: "right" }),
    ],
  });
  program.addThing(control("more-list", { parent: "more-modal", left: 12, top: 12, width: 336, height: 400 }, "list-box", ListBox, {
    items: MORE_MODULES.map((item) => item.caption),
    onClick: { ...SHELL, action: "onMorePick" },
  }));

  program.addThing({
    id: "record-modal",
    components: [use("control", Control, { width: 480, height: 420, className: "max-w-[94vw]" }), use("modal", Modal, { title: "레코드", mode: "dialog" })],
  });
  program.addThing(control("record-name", { parent: "record-modal", left: 16, top: 16, width: 440, height: 40 }, "edit", Edit, { label: "이름" }));
  program.addThing(control("record-stage", { parent: "record-modal", left: 16, top: 64, width: 440, height: 40 }, "combo-box", ComboBox, { items: ["리드", "미팅", "제안", "계약"] }));
  program.addThing(control("record-amount", { parent: "record-modal", left: 16, top: 112, width: 440, height: 40 }, "edit", Edit, { kind: "number", label: "예상 금액" }));
  program.addThing(control("record-close", { parent: "record-modal", left: 16, top: 160, width: 440, height: 40 }, "date-picker", DatePicker, { kind: "date" }));
  program.addThing(control("record-hot", { parent: "record-modal", left: 16, top: 208, width: 200, height: 32 }, "check-box", CheckBox, { caption: "우선 고객" }));
  program.addThing(control("record-url", { parent: "record-modal", left: 16, top: 248, width: 440, height: 40 }, "edit", Edit, { kind: "url", label: "링크" }));
  program.addThing(control("record-save", { parent: "record-modal", left: 16, top: 304, width: 120, height: 40 }, "button", Button, { caption: "저장", variant: "primary", onClick: { ...SHELL, action: "onSaveRecord" } }));

  program.addThing({
    id: "event-modal",
    components: [use("control", Control, { width: 460, height: 360, className: "max-w-[94vw]" }), use("modal", Modal, { title: "일정", mode: "dialog" })],
  });
  program.addThing(control("event-title", { parent: "event-modal", left: 16, top: 16, width: 420, height: 40 }, "edit", Edit, { label: "제목" }));
  program.addThing(control("event-start", { parent: "event-modal", left: 16, top: 64, width: 420, height: 40 }, "date-picker", DatePicker, { kind: "datetime" }));
  program.addThing(control("event-end", { parent: "event-modal", left: 16, top: 112, width: 420, height: 40 }, "date-picker", DatePicker, { kind: "datetime" }));
  program.addThing(control("event-allday", { parent: "event-modal", left: 16, top: 160, width: 200, height: 32 }, "check-box", CheckBox, { caption: "종일" }));
  program.addThing(control("event-save", { parent: "event-modal", left: 16, top: 204, width: 120, height: 40 }, "button", Button, { caption: "저장", variant: "primary", onClick: { ...SHELL, action: "onSaveEvent" } }));
  program.addThing(control("event-rsvp", { parent: "event-modal", left: 148, top: 204, width: 120, height: 40 }, "button", Button, { caption: "참석", variant: "secondary", onClick: { ...SHELL, action: "onRsvp" } }));

  program.addThing({
    id: "approval-modal",
    components: [use("control", Control, { width: 480, height: 380, className: "max-w-[94vw]" }), use("modal", Modal, { title: "결재", mode: "drawer" })],
  });
  program.addThing(control("approval-body", { parent: "approval-modal", left: 16, top: 16, width: 440, height: 160 }, "memo", Memo, { readOnly: true }));
  program.addThing(control("approval-comment", { parent: "approval-modal", left: 16, top: 188, width: 440, height: 72 }, "memo", Memo, { placeholder: "의견" }));
  program.addThing(control("approval-ok", { parent: "approval-modal", left: 16, top: 272, width: 100, height: 40 }, "button", Button, { caption: "승인", variant: "primary", onClick: { ...SHELL, action: "onApprove" } }));
  program.addThing(control("approval-no", { parent: "approval-modal", left: 128, top: 272, width: 100, height: 40 }, "button", Button, { caption: "반려", variant: "danger", onClick: { ...SHELL, action: "onReject" } }));

  program.addThing({
    id: "shell",
    components: [
      use("wok-shell", WokShell, {
        picker: options.picker ? { thing: "picker", component: "file-pick" } : null,
      }),
    ],
  });
  return program;
}

function addMessenger(program: Program, click: { thing: string; component: string; action: string }): void {
  program.addThing(control("page-messenger", { parent: "workspace", align: "client", className: "p-3" }, "panel", Panel, { layout: "absolute", padding: 16 }));
  program.addThing(control("msg-title", { parent: "page-messenger", align: "top", height: 36 }, "label", Label, { caption: "일반" }));
  program.addThing(control("msg-send", { parent: "page-messenger", align: "bottom", height: 44, className: "min-h-[44px]" }, "button", Button, { caption: "보내기", variant: "primary", onClick: { ...SHELL, action: "onSendClick" } }));
  program.addThing(control("msg-actions", { parent: "page-messenger", align: "bottom", height: 40 }, "button-group", ButtonGroup, {
    wrap: true,
    buttons: [
      { name: "reply", caption: "답글" },
      { name: "react", caption: "👍 반응" },
      { name: "pin", caption: "고정" },
      { name: "urgent", caption: "긴급" },
      { name: "edit", caption: "수정" },
      { name: "delete", caption: "삭제" },
      { name: "task", caption: "할 일로" },
      { name: "attach", caption: "첨부" },
    ],
    onClick: { ...SHELL, action: "onMsgAction" },
  }));
  program.addThing(control("msg-input", { parent: "page-messenger", align: "bottom", height: 72, className: "min-h-[44px]" }, "memo", Memo, { placeholder: "메시지를 입력하고 보내기를 누르세요. @멘션을 사용할 수 있습니다." }));
  program.addThing(control("msg-thread", { parent: "page-messenger", align: "bottom", height: 64 }, "memo", Memo, { readOnly: true, placeholder: "스레드 답글이 여기에 표시됩니다." }));
  program.addThing(control("msg-list", { parent: "page-messenger", align: "client" }, "list-box", ListBox, { onClick: { ...SHELL, action: "onMessage" }, onDblClick: { ...SHELL, action: "onMessageMenu" } }));
  void click;
}

function addDocs(program: Program): void {
  program.addThing(control("page-docs", { parent: "workspace", align: "client" }, "panel", Panel, { layout: "absolute", padding: 16 }));
  program.addThing(control("docs-title", { parent: "page-docs", align: "top", height: 32 }, "label", Label, { caption: "문서" }));
  program.addThing(control("docs-toolbar", { parent: "page-docs", align: "top", height: 40 }, "button-group", ButtonGroup, {
    wrap: true,
    buttons: [
      { name: "bold", caption: "굵게" },
      { name: "italic", caption: "기울임" },
      { name: "underline", caption: "밑줄" },
      { name: "h1", caption: "제목" },
      { name: "bullet", caption: "목록" },
      { name: "save", caption: "저장" },
      { name: "comment", caption: "댓글" },
      { name: "version", caption: "버전" },
      { name: "import", caption: "docx 가져오기" },
      { name: "export", caption: "docx 내보내기" },
      { name: "find", caption: "찾기" },
    ],
    onClick: { ...SHELL, action: "onDocAction" },
  }));
  program.addThing(control("docs-comments", { parent: "page-docs", align: "bottom", height: 80 }, "list-box", ListBox, {}));
  program.addThing({
    id: "doc-editor",
    components: [
      use("control", Control, { parent: "page-docs", align: "client" }),
      use("document", DocumentTree, {
        listeners: [{ component: "rich-text-editor" }, { thing: "shell", component: "wok-shell" }],
        root: { id: "root", type: "doc", children: [{ id: "p0", type: "block", props: { style: "paragraph" }, children: [{ id: "p0r", type: "run", props: { text: "" } }] }] },
      }),
      use("rich-text-editor", RichTextEditor, { placeholder: "문서를 입력하세요" }),
    ],
  });
}

function addWiki(program: Program): void {
  program.addThing(control("page-wiki", { parent: "workspace", align: "client" }, "panel", Panel, { layout: "absolute", padding: 16 }));
  program.addThing(control("wiki-title", { parent: "page-wiki", align: "top", height: 32 }, "label", Label, { caption: "위키" }));
  program.addThing(control("wiki-tree", { parent: "page-wiki", align: "client" }, "tree-view", TreeView, { onChange: { ...SHELL, action: "onWikiPage" } }));
}

function addBase(program: Program): void {
  program.addThing(control("page-base", { parent: "workspace", align: "client" }, "panel", Panel, { layout: "absolute", padding: 16 }));
  program.addThing(control("base-tabs", { parent: "page-base", align: "top", height: 40 }, "tabs", Tabs, { tabs: ["그리드", "칸반", "폼"], onChange: { ...SHELL, action: "onBaseTab" } }));
  program.addThing(control("base-tools", { parent: "page-base", align: "top", height: 40 }, "button-group", ButtonGroup, {
    wrap: true,
    buttons: [
      { name: "filter", caption: "필터" },
      { name: "sort", caption: "정렬" },
      { name: "add", caption: "레코드 추가" },
    ],
    onClick: { ...SHELL, action: "onBaseAction" },
  }));
  program.addThing(control("base-grid", { parent: "page-base", align: "client" }, "grid", Grid, { columns: ["이름", "단계", "금액", "담당", "마감"], rowSelect: true, sortable: true, onSelectCell: { ...SHELL, action: "onBaseRow" }, onDblClick: { ...SHELL, action: "onBaseRow" } }));
  program.addThing(control("base-kanban", { parent: "page-base", align: "client", visible: false }, "kanban-board", KanbanBoard, { onSelect: { ...SHELL, action: "onBaseCard" }, onMove: { ...SHELL, action: "onBaseMove" } }));
  program.addThing(control("base-form", { parent: "page-base", align: "client", visible: false }, "panel", Panel, { layout: "stack", padding: 8, gap: 8 }));
  program.addThing(control("base-form-help", { parent: "base-form", height: 48 }, "label", Label, { caption: "폼 보기: 레코드를 고른 뒤 모달에서 필드를 편집합니다.", wordWrap: true }));
}

function addCalendar(program: Program): void {
  program.addThing(control("page-calendar", { parent: "workspace", align: "client" }, "panel", Panel, { layout: "absolute", padding: 16 }));
  program.addThing(control("cal-tools", { parent: "page-calendar", align: "top", height: 40 }, "button-group", ButtonGroup, {
    wrap: true,
    buttons: [
      { name: "day", caption: "일" },
      { name: "week", caption: "주" },
      { name: "month", caption: "월" },
      { name: "agenda", caption: "안건" },
      { name: "today", caption: "오늘" },
      { name: "new", caption: "새 일정" },
    ],
    onClick: { ...SHELL, action: "onCalAction" },
  }));
  program.addThing(control("cal-month", { parent: "page-calendar", align: "left", width: 280, height: 220 }, "calendar", Calendar, { firstDayOfWeek: 1, dayNames: ["일", "월", "화", "수", "목", "금", "토"], monthNames: ["1월", "2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월"], onChange: { ...SHELL, action: "onCalDate" } }));
  program.addThing(control("cal-view", { parent: "page-calendar", align: "client" }, "schedule-view", ScheduleView, { view: "week", firstDayOfWeek: 1, hourStart: 8, hourEnd: 20, onSelectSlot: { ...SHELL, action: "onCalSlot" }, onSelectEvent: { ...SHELL, action: "onCalEvent" } }));
}

function addTasks(program: Program): void {
  program.addThing(control("page-tasks", { parent: "workspace", align: "client" }, "panel", Panel, { layout: "absolute", padding: 16 }));
  program.addThing(control("task-tabs", { parent: "page-tasks", align: "top", height: 40 }, "tabs", Tabs, { tabs: ["목록", "보드"], onChange: { ...SHELL, action: "onTaskTab" } }));
  program.addThing(control("task-grid", { parent: "page-tasks", align: "client" }, "grid", Grid, { columns: ["할 일", "상태", "담당", "마감", "우선순위"], rowSelect: true, onSelectCell: { ...SHELL, action: "onTaskRow" } }));
  program.addThing(control("task-kanban", { parent: "page-tasks", align: "client", visible: false }, "kanban-board", KanbanBoard, { onSelect: { ...SHELL, action: "onTaskCard" }, onMove: { ...SHELL, action: "onTaskMove" } }));
}

function addDrive(program: Program): void {
  program.addThing(control("page-drive", { parent: "workspace", align: "client" }, "panel", Panel, { layout: "absolute", padding: 16 }));
  program.addThing(control("drive-tools", { parent: "page-drive", align: "top", height: 40 }, "button-group", ButtonGroup, {
    wrap: true,
    buttons: [
      { name: "upload", caption: "업로드" },
      { name: "folder", caption: "새 폴더" },
      { name: "download", caption: "다운로드" },
      { name: "star", caption: "별표" },
      { name: "trash", caption: "휴지통" },
      { name: "restore", caption: "복원" },
      { name: "share", caption: "공유 링크" },
    ],
    onClick: { ...SHELL, action: "onDriveAction" },
  }));
  program.addThing(control("drive-tree", { parent: "page-drive", align: "top", height: 160 }, "tree-view", TreeView, { onChange: { ...SHELL, action: "onDriveTree" } }));
  program.addThing(control("drive-grid", { parent: "page-drive", align: "client" }, "grid", Grid, { columns: ["이름", "유형", "별표", "휴지통"], rowSelect: true, onSelectCell: { ...SHELL, action: "onDriveRow" } }));
}

function addApproval(program: Program): void {
  program.addThing(control("page-approval", { parent: "workspace", align: "client" }, "panel", Panel, { layout: "absolute", padding: 16 }));
  program.addThing(control("approval-tools", { parent: "page-approval", align: "top", height: 40 }, "button-group", ButtonGroup, {
    wrap: true,
    buttons: [
      { name: "leave", caption: "휴가 신청" },
      { name: "expense", caption: "지출 결의" },
      { name: "buy", caption: "구매 요청" },
      { name: "general", caption: "일반 품의" },
    ],
    onClick: { ...SHELL, action: "onApprovalNew" },
  }));
  program.addThing(control("approval-list", { parent: "page-approval", align: "client" }, "list-box", ListBox, { onClick: { ...SHELL, action: "onApprovalPick" } }));
}

function addContacts(program: Program): void {
  program.addThing(control("page-contacts", { parent: "workspace", align: "client" }, "panel", Panel, { layout: "absolute", padding: 16 }));
  program.addThing(control("org-tree", { parent: "page-contacts", align: "top", height: 180 }, "tree-view", TreeView, { onChange: { ...SHELL, action: "onOrg" } }));
  program.addThing(control("org-avatar", { parent: "page-contacts", align: "bottom", height: 48, width: 48 }, "avatar", Avatar, { name: "?", size: 40, presence: "offline" }));
  program.addThing(control("org-profile", { parent: "page-contacts", align: "bottom", height: 72 }, "label", Label, { caption: "구성원을 선택하세요.", wordWrap: true }));
  program.addThing(control("org-list", { parent: "page-contacts", align: "client" }, "list-box", ListBox, { onClick: { ...SHELL, action: "onMember" } }));
}

function addSuite(program: Program, id: string, title: string, help: string): void {
  program.addThing(control(`page-${id}`, { parent: "workspace", align: "client" }, "panel", Panel, { layout: "absolute", padding: 16 }));
  program.addThing(control(`${id}-title`, { parent: `page-${id}`, align: "top", height: 32 }, "label", Label, { caption: title }));
  program.addThing(control(`${id}-help`, { parent: `page-${id}`, align: "top", height: 40 }, "label", Label, { caption: help, wordWrap: true }));
  program.addThing(control(`${id}-list`, { parent: `page-${id}`, align: "client" }, "list-box", ListBox, {}));
}
