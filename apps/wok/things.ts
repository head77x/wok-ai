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
import { RadioGroup } from "vibe-prefab/components/radio-group/index.js";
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
import { WokCalendar } from "./components/wok-calendar/index.js";
import { WokShell } from "./components/wok-shell/index.js";

export const SHELL = { thing: "shell", component: "wok-shell" } as const;
export const CAL = { thing: "calendar", component: "wok-calendar" } as const;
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

  addOnboarding(program);
  program.addThing(control("login", { parent: "app", align: "client", visible: false, className: "flex items-center justify-center" }, "panel", Panel, { layout: "absolute" }));
  program.addThing(control("login-card", { parent: "login", align: "center", width: 420, height: 500, className: "max-w-[420px]" }, "panel", Panel, { layout: "stack", padding: 32, gap: 12, frame: "none" }));
  program.addThing(control("login-brand", { parent: "login-card", height: 44, width: 356, className: "w-full" }, "label", Label, { caption: "Wok.AI", alignment: "center" }));
  program.addThing(control("login-sub", { parent: "login-card", height: 28, width: 356, className: "w-full" }, "label", Label, { caption: "워크스페이스에 로그인", alignment: "center" }));
  program.addThing(control("login-email", { parent: "login-card", height: 64, width: 356, className: "min-h-[44px] w-full" }, "edit", Edit, { kind: "email", text: "jimin@hanbit.wok", placeholder: "이메일", label: "이메일" }));
  program.addThing(control("login-password", { parent: "login-card", height: 64, width: 356, className: "min-h-[44px] w-full" }, "edit", Edit, { kind: "password", text: "wok1234", placeholder: "비밀번호", label: "비밀번호", onSubmit: { ...SHELL, action: "onLogin" } }));
  program.addThing(control("login-go", { parent: "login-card", height: 44, width: 356, className: "min-h-[44px] w-full" }, "button", Button, { caption: "로그인", kind: "default", variant: "primary", onClick: { ...SHELL, action: "onLogin" } }));
  program.addThing(control("login-hint", { parent: "login-card", height: 40, width: 356, className: "w-full" }, "label", Label, { caption: "데모 계정  jimin@hanbit.wok  /  wok1234", alignment: "center", wordWrap: true }));
  program.addThing(control("login-back", { parent: "login-card", height: 36, width: 356, className: "w-full" }, "button", Button, { caption: "처음이신가요? 워크스페이스 만들기", variant: "ghost", onClick: { ...SHELL, action: "onShowOnboard" } }));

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
  program.addThing(control("side-workspace", { parent: "sidebar", align: "top", height: 28 }, "label", Label, { caption: "한빛테크 · 무료" }));
  program.addThing(control("side-title", { parent: "sidebar", align: "top", height: 32 }, "label", Label, { caption: "메신저" }));
  program.addThing(control("side-logout", { parent: "sidebar", align: "bottom", height: 36, className: "min-h-[36px]" }, "button", Button, { caption: "로그아웃", variant: "ghost", onClick: { ...SHELL, action: "onLogout" } }));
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
    items: [...MORE_MODULES.map((item) => item.caption), "로그아웃"],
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

  addCalendarDialogs(program);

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

const TITLES = ["대표 / 임원", "PM / 기획", "개발 / 엔지니어", "디자인", "마케팅 / 영업", "운영 / HR", "프리랜서 / 개인", "기타"];
const BIZ_SIZES = ["1–10명", "11–50명", "51–200명", "201–1,000명", "1,000명 이상"];
const INDUSTRIES = ["IT / 소프트웨어", "AI / 딥테크", "제조 / 하드웨어", "커머스 / 유통", "금융 / 핀테크", "교육", "콘텐츠 / 미디어", "컨설팅 / 에이전시", "기타"];
const REGIONS = ["대한민국", "미국", "일본", "싱가포르", "홍콩", "기타"];
const COUNTRY_CODES = ["+82", "+1", "+81", "+86", "+852", "+65"];
const STORAGE_MODES = [
  "Wok.AI 기본 ECM 스토리지 (무료 시작 · 용량 초과 시 Pro 전환 가능)",
  "고객 본인 스토리지(BYOS) 연결 예정 (ECM 포함 무료)",
];

function onboardField(program: Program, id: string, parent: string, height: number, key: string, widget: ComponentSpec["type"], widgetProps: Record<string, unknown> = {}): void {
  program.addThing(control(id, { parent, height, width: 520, className: "w-full min-h-[40px]" }, key, widget, widgetProps));
}

function addOnboarding(program: Program): void {
  program.addThing(control("onboard", { parent: "app", align: "client", className: "flex items-center justify-center" }, "panel", Panel, { layout: "absolute" }));
  program.addThing(control("onboard-card", { parent: "onboard", align: "center", width: 560, height: 860, className: "max-w-[560px]" }, "panel", Panel, { layout: "cards", padding: 0, frame: "none" }));

  program.addThing(control("onboard-step1", { parent: "onboard-card", align: "client" }, "panel", Panel, { layout: "stack", padding: 28, gap: 12, scroll: true }));
  onboardField(program, "onboard-brand", "onboard-step1", 36, "label", Label, { caption: "Wok.AI", alignment: "center" });
  onboardField(program, "onboard-login-link", "onboard-step1", 32, "button", Button, { caption: "이미 계정이 있으신가요? 로그인", variant: "ghost", onClick: { ...SHELL, action: "onShowLogin" } });
  onboardField(program, "onboard-title", "onboard-step1", 40, "label", Label, { caption: "Wok.AI를 어떻게 사용하시겠습니까?", alignment: "center", wordWrap: true });
  onboardField(program, "onboard-sub", "onboard-step1", 28, "label", Label, { caption: "개인 맞춤화된 기능과 리소스를 제안합니다.", alignment: "center", wordWrap: true });
  program.addThing(control("onboard-usage-biz", { parent: "onboard-step1", height: 88, width: 520, hint: "회사·조직·프로젝트 팀 협업 워크스페이스", className: "w-full onboard-choice" }, "button", Button, {
    caption: "비즈니스/팀 전용",
    icon: "💼",
    variant: "secondary",
    toggle: true,
    onClick: { ...SHELL, action: "onPickBusiness" },
  }));
  onboardField(program, "onboard-usage-biz-desc", "onboard-step1", 24, "label", Label, { caption: "회사·조직·프로젝트 팀 협업 워크스페이스", alignment: "center", wordWrap: true });
  program.addThing(control("onboard-usage-personal", { parent: "onboard-step1", height: 88, width: 520, hint: "1인 업무·개인 프로젝트·소규모 개인팀", className: "w-full onboard-choice" }, "button", Button, {
    caption: "개인 사용용",
    icon: "💻",
    variant: "secondary",
    toggle: true,
    onClick: { ...SHELL, action: "onPickPersonal" },
  }));
  onboardField(program, "onboard-usage-personal-desc", "onboard-step1", 24, "label", Label, { caption: "1인 업무·개인 프로젝트·소규모 개인팀", alignment: "center", wordWrap: true });
  onboardField(program, "onboard-price", "onboard-step1", 168, "label", Label, {
    caption: "기본 무료 사용: Wok.AI는 무료로 시작하고 사용할 수 있습니다.  Pro 버전 안내: 제공되는 클라우드 ECM(파일·문서) 스토리지 용량에 따라 Pro 유료 요금제 전환이 필요할 수 있습니다.  자체 스토리지(BYOS) 완전 무료: ECM도 고객 본인의 스토리지(자체 S3 등)를 연결해 이용하면 무료로 사용할 수 있습니다.",
    wordWrap: true,
    layout: "top",
  });
  program.addThing(control("onboard-start", { parent: "onboard-step1", height: 48, width: 520, enabled: false, className: "w-full min-h-[44px]" }, "button", Button, {
    caption: "시작하기",
    variant: "primary",
    onClick: { ...SHELL, action: "onOnboardStart" },
  }));
  onboardField(program, "onboard-demo", "onboard-step1", 36, "button", Button, { caption: "데모 워크스페이스 둘러보기 (jimin@hanbit.wok)", variant: "ghost", onClick: { ...SHELL, action: "onDemo" } });

  program.addThing(control("onboard-step2", { parent: "onboard-card", align: "client" }, "panel", Panel, { layout: "stack", padding: 24, gap: 8, scroll: true }));
  onboardField(program, "onboard-back", "onboard-step2", 36, "button", Button, { caption: "← 이전", variant: "ghost", onClick: { ...SHELL, action: "onOnboardBack" } });
  onboardField(program, "onboard-step2-title", "onboard-step2", 36, "label", Label, { caption: "기업 생성", alignment: "center" });
  onboardField(program, "onboard-profile-label", "onboard-step2", 24, "label", Label, { caption: "프로필" });
  program.addThing(control("onboard-name-row", { parent: "onboard-step2", height: 72, width: 520, className: "w-full" }, "panel", Panel, { layout: "grid", columns: 2, gap: 8 }));
  program.addThing(control("onboard-first", { parent: "onboard-name-row", height: 64, width: 240, className: "w-full min-h-[44px]" }, "edit", Edit, { label: "이름", placeholder: "이름" }));
  program.addThing(control("onboard-last", { parent: "onboard-name-row", height: 64, width: 240, className: "w-full min-h-[44px]" }, "edit", Edit, { label: "성", placeholder: "성" }));
  onboardField(program, "onboard-title-label", "onboard-step2", 20, "label", Label, { caption: "직함" });
  onboardField(program, "onboard-job", "onboard-step2", 44, "combo-box", ComboBox, { items: TITLES, itemIndex: 0, onChange: { ...SHELL, action: "onJobPick" } });
  onboardField(program, "onboard-email", "onboard-step2", 64, "edit", Edit, { kind: "email", label: "이메일", placeholder: "이메일" });
  onboardField(program, "onboard-password", "onboard-step2", 64, "edit", Edit, { kind: "password", label: "비밀번호", placeholder: "6자 이상" });
  onboardField(program, "onboard-org-label", "onboard-step2", 24, "label", Label, { caption: "기업" });
  onboardField(program, "onboard-org", "onboard-step2", 64, "edit", Edit, { label: "기업 이름", placeholder: "기업 이름" });
  program.addThing(control("onboard-phone-row", { parent: "onboard-step2", height: 72, width: 520, className: "w-full" }, "panel", Panel, { layout: "grid", columns: 2, gap: 8 }));
  program.addThing(control("onboard-cc", { parent: "onboard-phone-row", height: 64, width: 140, className: "w-full" }, "combo-box", ComboBox, { items: COUNTRY_CODES, itemIndex: 0, onChange: { ...SHELL, action: "onCountryPick" } }));
  program.addThing(control("onboard-phone", { parent: "onboard-phone-row", height: 64, width: 280, className: "w-full min-h-[44px]" }, "edit", Edit, { kind: "tel", label: "전화번호", placeholder: "전화번호" }));
  onboardField(program, "onboard-size-label", "onboard-step2", 20, "label", Label, { caption: "기업 규모" });
  onboardField(program, "onboard-size", "onboard-step2", 44, "combo-box", ComboBox, { items: BIZ_SIZES, itemIndex: 0, onChange: { ...SHELL, action: "onSizePick" } });
  onboardField(program, "onboard-industry-label", "onboard-step2", 20, "label", Label, { caption: "업종" });
  onboardField(program, "onboard-industry", "onboard-step2", 44, "combo-box", ComboBox, { items: INDUSTRIES, itemIndex: 0, onChange: { ...SHELL, action: "onIndustryPick" } });
  onboardField(program, "onboard-region-label", "onboard-step2", 20, "label", Label, { caption: "지역" });
  onboardField(program, "onboard-region", "onboard-step2", 44, "combo-box", ComboBox, { items: REGIONS, itemIndex: 0, onChange: { ...SHELL, action: "onRegionPick" } });
  onboardField(program, "onboard-storage-label", "onboard-step2", 20, "label", Label, { caption: "ECM 스토리지 방식 선택" });
  onboardField(program, "onboard-storage", "onboard-step2", 120, "radio-group", RadioGroup, {
    caption: "ECM 스토리지",
    items: STORAGE_MODES,
    itemIndex: 0,
    onClick: { ...SHELL, action: "onStoragePick" },
  });
  onboardField(program, "onboard-price2", "onboard-step2", 104, "label", Label, {
    caption: "Wok.AI는 무료로 사용할 수 있습니다. Pro 버전 전환은 ECM(파일·문서) 용량에 따라 유료 요금제가 필요할 수 있으며, ECM도 고객 본인의 스토리지를 이용하는 경우 무료로 제공됩니다.",
    wordWrap: true,
    layout: "top",
  });
  onboardField(program, "onboard-marketing", "onboard-step2", 72, "check-box", CheckBox, {
    caption: "Wok.AI는 업데이트 및 제품 소식을 나에게 보낼 수 있습니다. 언제든지 구독을 취소할 수 있다는 것을 이해합니다.",
    onClick: { ...SHELL, action: "onMarketing" },
  });
  program.addThing(control("onboard-create", { parent: "onboard-step2", height: 48, width: 520, className: "w-full min-h-[44px]" }, "button", Button, {
    caption: "무료 생성",
    variant: "primary",
    onClick: { ...SHELL, action: "onOnboardSubmit" },
  }));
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
  program.addThing(control("page-calendar", { parent: "workspace", align: "client", className: "overflow-hidden" }, "panel", Panel, { layout: "absolute", padding: 0 }));
  program.addThing(control("cal-toolbar", { parent: "page-calendar", align: "top", height: 52, className: "px-2" }, "panel", Panel, { layout: "absolute", padding: 6 }));
  program.addThing(control("cal-nav", { parent: "cal-toolbar", align: "left", width: 148 }, "button-group", ButtonGroup, {
    buttons: [
      { name: "prev", caption: "‹" },
      { name: "today", caption: "오늘" },
      { name: "next", caption: "›" },
    ],
    onClick: { ...CAL, action: "onCalAction" },
  }));
  program.addThing(control("cal-heading", { parent: "cal-toolbar", align: "left", width: 140 }, "label", Label, { caption: "캘린더" }));
  program.addThing(control("cal-views", { parent: "cal-toolbar", align: "left", width: 260 }, "button-group", ButtonGroup, {
    wrap: true,
    buttons: [
      { name: "agenda", caption: "일정", kind: "check", group: "view" },
      { name: "day", caption: "일", kind: "check", group: "view" },
      { name: "3day", caption: "3일", kind: "check", group: "view", down: true },
      { name: "week", caption: "주", kind: "check", group: "view", down: true },
      { name: "month", caption: "월", kind: "check", group: "view" },
    ],
    onClick: { ...CAL, action: "onCalAction" },
  }));
  program.addThing(control("cal-search", { parent: "cal-toolbar", align: "client", className: "min-h-[40px]" }, "edit", Edit, { kind: "search", placeholder: "일정 검색", onChange: { ...CAL, action: "onCalSearch" }, onSubmit: { ...CAL, action: "onCalSearch" } }));
  program.addThing(control("cal-settings", { parent: "cal-toolbar", align: "right", width: 88, visible: false, hint: "캘린더 설정 / 미니월" }, "button", Button, { caption: "설정", variant: "secondary", onClick: { ...CAL, action: "onOpenSettings" } }));
  program.addThing(control("cal-export", { parent: "cal-toolbar", align: "right", width: 72, hint: "iCalendar 내보내기" }, "button", Button, { caption: "ics", variant: "ghost", onClick: { ...CAL, action: "onExport" } }));
  program.addThing(control("cal-new", { parent: "cal-toolbar", align: "right", width: 108 }, "button", Button, { caption: "+ 새 일정", variant: "primary", onClick: { ...CAL, action: "onNewEvent" } }));

  program.addThing(control("cal-side", { parent: "page-calendar", align: "left", width: 248, className: "overflow-y-auto" }, "panel", Panel, { layout: "stack", padding: 12, gap: 8, scroll: true }));
  program.addThing(control("cal-month", { parent: "cal-side", height: 220, width: 224 }, "calendar", Calendar, {
    firstDayOfWeek: 1,
    dayNames: ["일", "월", "화", "수", "목", "금", "토"],
    monthNames: ["1월", "2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월"],
    onChange: { ...CAL, action: "onCalDate" },
  }));
  program.addThing(control("cal-list-label", { parent: "cal-side", height: 24, width: 224 }, "label", Label, { caption: "내 캘린더" }));
  program.addThing(control("cal-list", { parent: "cal-side", height: 168, width: 224 }, "list-box", ListBox, {
    checkboxes: true,
    onClickCheck: { ...CAL, action: "onCalToggle" },
  }));
  program.addThing(control("cal-add", { parent: "cal-side", height: 40, width: 224 }, "button", Button, { caption: "캘린더 추가", variant: "secondary", onClick: { ...CAL, action: "onAddCalendar" } }));

  program.addThing(control("cal-view", { parent: "page-calendar", align: "client" }, "schedule-view", ScheduleView, {
    view: "week",
    firstDayOfWeek: 1,
    hourStart: 8,
    hourEnd: 20,
    locale: "ko-KR",
    showToolbar: false,
    calendars: [
      { id: "personal", name: "내 캘린더", color: "#3370ff", visible: true },
      { id: "team", name: "팀 일정", color: "#0ea5e9", visible: true },
      { id: "product", name: "제품·출시", color: "#10b981", visible: true },
      { id: "company", name: "회사 행사/공휴일", color: "#f59e0b", visible: true },
    ],
    onSelectSlot: { ...CAL, action: "onCalSlot" },
    onSelectEvent: { ...CAL, action: "onCalEvent" },
    onNavigate: { ...CAL, action: "onCalNavigate" },
  }));
  program.addThing(control("cal-fab", { parent: "page-calendar", left: 318, top: 620, width: 56, height: 56, visible: false, className: "rounded-full" }, "button", Button, {
    caption: "+",
    variant: "primary",
    onClick: { ...CAL, action: "onNewEvent" },
  }));
}

function field(program: Program, id: string, parent: string, height: number, key: string, widget: ComponentSpec["type"], widgetProps: Record<string, unknown> = {}): void {
  program.addThing(control(id, { parent, height, width: 480, className: "w-full min-h-[40px]" }, key, widget, widgetProps));
}

function addCalendarDialogs(program: Program): void {
  program.addThing({
    id: "event-editor",
    components: [
      use("control", Control, { width: 560, height: 720, visible: false, className: "max-w-[100vw]" }),
      use("form", Form, { caption: "새 일정", borderStyle: "dialog", modal: true }),
    ],
  });
  program.addThing(control("event-editor-body", { parent: "event-editor", align: "client" }, "panel", Panel, { layout: "stack", padding: 16, gap: 8, scroll: true }));
  field(program, "event-title", "event-editor-body", 64, "edit", Edit, { label: "제목", placeholder: "일정 제목" });
  field(program, "event-allday", "event-editor-body", 36, "check-box", CheckBox, { caption: "종일", onClick: { ...CAL, action: "onAllDay" } });
  field(program, "event-start-date-label", "event-editor-body", 20, "label", Label, { caption: "시작 날짜" });
  field(program, "event-start-date", "event-editor-body", 44, "date-picker", DatePicker, { kind: "date", onChange: { ...CAL, action: "onStartDate" } });
  field(program, "event-end-date-label", "event-editor-body", 20, "label", Label, { caption: "종료 날짜" });
  field(program, "event-end-date", "event-editor-body", 44, "date-picker", DatePicker, { kind: "date", onChange: { ...CAL, action: "onEndDate" } });
  field(program, "event-start-label", "event-editor-body", 20, "label", Label, { caption: "시작" });
  field(program, "event-start", "event-editor-body", 44, "date-picker", DatePicker, { kind: "datetime", onChange: { ...CAL, action: "onStartAt" } });
  field(program, "event-end-label", "event-editor-body", 20, "label", Label, { caption: "종료" });
  field(program, "event-end", "event-editor-body", 44, "date-picker", DatePicker, { kind: "datetime", onChange: { ...CAL, action: "onEndAt" } });
  field(program, "event-calendar-label", "event-editor-body", 20, "label", Label, { caption: "캘린더" });
  field(program, "event-calendar", "event-editor-body", 44, "combo-box", ComboBox, { items: ["내 캘린더", "팀 일정", "제품·출시", "회사 행사/공휴일"], onChange: { ...CAL, action: "onCalendarPick" } });
  field(program, "event-color-label", "event-editor-body", 20, "label", Label, { caption: "색상" });
  field(program, "event-color", "event-editor-body", 44, "combo-box", ComboBox, { items: ["파랑", "하늘", "초록", "노랑", "주황", "빨강", "보라", "회색"], onChange: { ...CAL, action: "onColorPick" } });
  field(program, "event-recurrence-label", "event-editor-body", 20, "label", Label, { caption: "반복" });
  field(program, "event-recurrence", "event-editor-body", 44, "combo-box", ComboBox, { items: ["없음", "매일", "평일(월~금)", "매주", "매월", "매년"], onChange: { ...CAL, action: "onRecurrencePick" } });
  field(program, "event-until-label", "event-editor-body", 20, "label", Label, { caption: "반복 종료일" });
  field(program, "event-until", "event-editor-body", 44, "date-picker", DatePicker, { kind: "date", onChange: { ...CAL, action: "onUntil" } });
  field(program, "event-reminder-label", "event-editor-body", 20, "label", Label, { caption: "알림" });
  field(program, "event-reminder", "event-editor-body", 44, "combo-box", ComboBox, { items: ["없음", "정시", "10분 전", "30분 전", "1시간 전", "1일 전"], itemIndex: 3, onChange: { ...CAL, action: "onReminderPick" } });
  field(program, "event-location", "event-editor-body", 64, "edit", Edit, { label: "장소" });
  field(program, "event-video", "event-editor-body", 64, "edit", Edit, { kind: "url", label: "화상회의 링크" });
  field(program, "event-meet", "event-editor-body", 40, "button", Button, { caption: "Wok 미팅 링크 생성", variant: "secondary", onClick: { ...CAL, action: "onMakeMeet" } });
  field(program, "event-attendees-label", "event-editor-body", 20, "label", Label, { caption: "참석자" });
  field(program, "event-attendees", "event-editor-body", 140, "list-box", ListBox, { checkboxes: true, multiSelect: true });
  field(program, "event-busy-label", "event-editor-body", 20, "label", Label, { caption: "표시 상태" });
  field(program, "event-busy", "event-editor-body", 44, "combo-box", ComboBox, { items: ["바쁨", "한가함"], onChange: { ...CAL, action: "onBusyPick" } });
  field(program, "event-visibility-label", "event-editor-body", 20, "label", Label, { caption: "공개 범위" });
  field(program, "event-visibility", "event-editor-body", 44, "combo-box", ComboBox, { items: ["기본", "공개", "비공개"], onChange: { ...CAL, action: "onVisibilityPick" } });
  field(program, "event-desc-label", "event-editor-body", 20, "label", Label, { caption: "설명" });
  field(program, "event-desc", "event-editor-body", 88, "memo", Memo, { placeholder: "일정 설명" });
  field(program, "event-save", "event-editor-body", 44, "button", Button, { caption: "저장", variant: "primary", onClick: { ...CAL, action: "onSaveEvent" } });

  program.addThing({
    id: "event-detail",
    components: [
      use("control", Control, { width: 480, height: 640, visible: false, className: "max-w-[100vw]" }),
      use("form", Form, { caption: "일정", borderStyle: "dialog", modal: true }),
    ],
  });
  program.addThing(control("event-detail-body", { parent: "event-detail", align: "client" }, "panel", Panel, { layout: "stack", padding: 16, gap: 8, scroll: true }));
  field(program, "detail-color", "event-detail-body", 8, "panel", Panel, { layout: "absolute" });
  field(program, "detail-title", "event-detail-body", 32, "label", Label, { caption: "일정" });
  field(program, "detail-when", "event-detail-body", 40, "label", Label, { caption: "", wordWrap: true });
  field(program, "detail-repeat", "event-detail-body", 24, "label", Label, { caption: "반복 없음" });
  field(program, "detail-calendar", "event-detail-body", 24, "label", Label, { caption: "캘린더" });
  field(program, "detail-location", "event-detail-body", 24, "label", Label, { caption: "장소" });
  field(program, "detail-video", "event-detail-body", 40, "label", Label, { caption: "화상회의", wordWrap: true });
  field(program, "detail-reminder", "event-detail-body", 24, "label", Label, { caption: "알림" });
  field(program, "detail-status", "event-detail-body", 24, "label", Label, { caption: "바쁨" });
  field(program, "detail-desc", "event-detail-body", 64, "label", Label, { caption: "", wordWrap: true });
  field(program, "detail-attendees", "event-detail-body", 88, "label", Label, { caption: "", wordWrap: true });
  program.addThing(control("detail-rsvp", { parent: "event-detail-body", height: 44, width: 480 }, "button-group", ButtonGroup, {
    buttons: [
      { name: "accepted", caption: "수락" },
      { name: "tentative", caption: "미정" },
      { name: "declined", caption: "거절" },
    ],
    onClick: { ...CAL, action: "onRsvp" },
  }));
  program.addThing(control("detail-actions", { parent: "event-detail-body", height: 44, width: 480 }, "button-group", ButtonGroup, {
    buttons: [
      { name: "edit", caption: "수정" },
      { name: "dup", caption: "복제" },
      { name: "delete", caption: "삭제" },
    ],
    onClick: { ...CAL, action: "onDetailAction" },
  }));

  program.addThing({
    id: "cal-drawer",
    components: [
      use("control", Control, { width: 390, height: 640, visible: false, className: "max-w-[100vw]" }),
      use("form", Form, { caption: "캘린더 설정 / 미니월", borderStyle: "dialog", modal: true }),
    ],
  });
  program.addThing(control("cal-drawer-body", { parent: "cal-drawer", align: "client" }, "panel", Panel, { layout: "stack", padding: 12, gap: 8, scroll: true }));
  program.addThing(control("cal-search-mobile", { parent: "cal-drawer-body", height: 44, width: 340 }, "edit", Edit, { kind: "search", placeholder: "일정 검색", onChange: { ...CAL, action: "onCalSearch" }, onSubmit: { ...CAL, action: "onCalSearch" } }));

  program.addThing({
    id: "calendar",
    components: [use("wok-calendar", WokCalendar)],
  });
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
