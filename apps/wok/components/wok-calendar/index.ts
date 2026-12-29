import { type Address, Component } from "vibe-prefab/framework/component.js";
import { asRecord, asString } from "../../keys.js";

export type CalendarMember = { id: string; name: string; title?: string };
export type CalendarDef = { id: string; name: string; color: string; visible?: boolean; ownerId?: string };
export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay?: boolean;
  calendar?: string;
  calendarId?: string;
  color?: string;
  location?: string;
  description?: string;
  videoLink?: string;
  reminder?: number;
  recurrence?: string | Record<string, unknown>;
  recurrenceUntil?: string;
  attendees?: string[];
  rsvp?: Record<string, string>;
  ownerId?: string;
  busy?: string;
  visibility?: string;
};

const VIEWS = ["agenda", "day", "3day", "week", "month"] as const;
const EDITOR_FIELDS = [
  "event-title", "event-allday", "event-start-date-label", "event-start-date", "event-end-date-label", "event-end-date",
  "event-start-label", "event-start", "event-end-label", "event-end", "event-calendar-label", "event-calendar",
  "event-color-label", "event-color", "event-recurrence-label", "event-recurrence", "event-until-label", "event-until",
  "event-reminder-label", "event-reminder", "event-location", "event-video", "event-meet", "event-attendees-label",
  "event-attendees", "event-busy-label", "event-busy", "event-visibility-label", "event-visibility", "event-desc-label",
  "event-desc", "event-save", "detail-color", "detail-title", "detail-when", "detail-repeat", "detail-calendar",
  "detail-location", "detail-video", "detail-reminder", "detail-status", "detail-desc", "detail-attendees",
  "detail-rsvp", "detail-actions", "cal-search-mobile",
];
type ViewMode = (typeof VIEWS)[number];

const RECURRENCE_LABELS = ["없음", "매일", "평일(월~금)", "매주", "매월", "매년"];
const RECURRENCE_VALUES = ["none", "daily", "weekdays", "weekly", "monthly", "yearly"];
const REMINDER_LABELS = ["없음", "정시", "10분 전", "30분 전", "1시간 전", "1일 전"];
const REMINDER_VALUES = [-1, 0, 10, 30, 60, 1440];
const COLOR_LABELS = ["파랑", "하늘", "초록", "노랑", "주황", "빨강", "보라", "회색"];
const COLOR_VALUES = ["#3370ff", "#0ea5e9", "#10b981", "#f59e0b", "#f97316", "#ef4444", "#8b5cf6", "#64748b"];
const BUSY_LABELS = ["바쁨", "한가함"];
const BUSY_VALUES = ["busy", "free"];
const VIS_LABELS = ["기본", "공개", "비공개"];
const VIS_VALUES = ["default", "public", "private"];

const DEFAULT_CALENDARS: CalendarDef[] = [
  { id: "personal", name: "내 캘린더", color: "#3370ff", visible: true },
  { id: "team", name: "팀 일정", color: "#0ea5e9", visible: true },
  { id: "product", name: "제품·출시", color: "#10b981", visible: true },
  { id: "company", name: "회사 행사/공휴일", color: "#f59e0b", visible: true },
];

/**
 * Wok.AI calendar module: Google Calendar-style views, Korean toolbar, event editor, and detail sheet.
 *
 * @platform any
 * @tags wok, ui, calendar
 */
export class WokCalendar extends Component {
  api: Address = { thing: "net", component: "api" };
  toast: Address = { thing: "toast", component: "toast" };
  dialog: Address = { thing: "dialog", component: "message-dialog" };
  download: Address = { thing: "download", component: "file-download" };

  compact = false;
  viewportWidth = 1280;
  viewportHeight = 800;

  start(): void {
    this.#syncTimeFields();
    this.#applyLayout();
  }

  #userId = "";
  #members: CalendarMember[] = [];
  #events: CalendarEvent[] = [];
  #calendars: CalendarDef[] = DEFAULT_CALENDARS.map((item) => ({ ...item }));
  #eventId = "";
  #view: ViewMode = "week";
  #date = "";
  #query = "";
  #userPickedView = false;
  #draftAllDay = false;
  #draftStartDate = "";
  #draftEndDate = "";
  #draftStartAt = "";
  #draftEndAt = "";
  #draftCalendar = 0;
  #draftColor = 0;
  #draftRecurrence = 0;
  #draftReminder = 3;
  #draftBusy = 0;
  #draftVisibility = 0;
  #draftUntil = "";
  #saving = false;

  setSession(payload: { userId?: string; members?: CalendarMember[] }): void {
    this.#userId = payload.userId ?? this.#userId;
    if (payload.members) this.#members = payload.members;
    this.#fillAttendees();
  }

  setEvents(payload: { events?: CalendarEvent[] }): void {
    this.#events = Array.isArray(payload.events) ? payload.events : [];
    this.#render();
  }

  setCalendars(payload: { calendars?: CalendarDef[] }): void {
    if (Array.isArray(payload.calendars) && payload.calendars.length) {
      const visible = new Map(this.#calendars.map((item) => [item.id, item.visible !== false]));
      this.#calendars = payload.calendars.map((item) => ({ ...item, visible: visible.get(item.id) ?? item.visible !== false }));
    }
    this.#render();
  }

  setCompact(payload: { compact?: boolean; width?: number; height?: number }): void {
    const next = !!payload.compact;
    const changed = next !== this.compact;
    this.compact = next;
    if (payload.width) this.viewportWidth = payload.width;
    if (payload.height) this.viewportHeight = payload.height;
    if (changed && !this.#userPickedView) this.#view = next ? "3day" : "week";
    this.#applyLayout();
    this.#placeForms();
    this.#render();
  }

  open(): void {
    this.#applyLayout();
    this.#api("GET", "events", undefined, "events");
    this.#api("GET", "calendars", undefined, "calendars");
  }

  onNewEvent(): void {
    this.openNew();
  }

  onOpenSettings(): void {
    this.#openDrawer();
  }

  onExport(): void {
    this.#exportIcs();
  }

  onAddCalendar(): void {
    this.#askCalendarName();
  }

  onDetailAction(payload: { name?: string }): void {
    if (payload.name === "edit") this.onEditEvent();
    if (payload.name === "dup") this.onDuplicate();
    if (payload.name === "delete") this.onDeleteEvent();
  }

  openNew(payload: { start?: string; end?: string; allDay?: boolean } = {}): void {
    this.#eventId = "";
    this.#resetDraft(payload);
    this.#fillEditor();
    this.#placeForms();
    this.send({ thing: "event-editor", component: "form" }, "setCaption", { caption: "새 일정" });
    this.send({ thing: "event-editor", component: "form" }, "showModal", {});
  }

  onCalAction(payload: { name?: string }): void {
    const name = payload.name ?? "";
    if (name === "prev") this.send({ thing: "cal-view", component: "schedule-view" }, "prev", {});
    if (name === "next") this.send({ thing: "cal-view", component: "schedule-view" }, "next", {});
    if (name === "today") this.send({ thing: "cal-view", component: "schedule-view" }, "today", {});
    if (name === "new") this.openNew();
    if (name === "settings") this.#openDrawer();
    if (name === "export") this.#exportIcs();
    if (name === "add-calendar") this.#askCalendarName();
    if ((VIEWS as readonly string[]).includes(name)) {
      this.#userPickedView = true;
      this.#view = name as ViewMode;
      this.send({ thing: "cal-view", component: "schedule-view" }, "setView", { view: this.#view });
      this.#markView();
    }
  }

  onCalDate(payload: { date?: string }): void {
    if (!payload.date) return;
    this.#date = payload.date;
    this.send({ thing: "cal-view", component: "schedule-view" }, "setDate", { date: payload.date });
  }

  onCalNavigate(payload: { date?: string; view?: string }): void {
    if (payload.date) {
      this.#date = payload.date;
      this.send({ thing: "cal-month", component: "calendar" }, "setDate", { date: payload.date });
    }
    if (payload.view && (VIEWS as readonly string[]).includes(payload.view)) {
      this.#view = payload.view as ViewMode;
      this.#markView();
    }
    this.#setTitle();
  }

  onCalSlot(payload: { start?: string; end?: string; allDay?: boolean }): void {
    this.openNew({ start: payload.start, end: payload.end, allDay: payload.allDay });
  }

  onCalEvent(payload: { id?: string }): void {
    const event = this.#events.find((item) => item.id === payload.id);
    if (!event) return;
    this.#eventId = event.id;
    this.#fillDetail(event);
    this.#placeForms();
    this.send({ thing: "event-detail", component: "form" }, "setCaption", { caption: event.title });
    this.send({ thing: "event-detail", component: "form" }, "showModal", {});
  }

  onCalSearch(payload: { text?: string }): void {
    this.#query = (payload.text ?? "").trim();
    this.#render();
  }

  onCalToggle(payload: { index?: number; checked?: boolean }): void {
    const calendar = this.#calendars[payload.index ?? -1];
    if (!calendar) return;
    calendar.visible = payload.checked !== false;
    this.send({ thing: "cal-view", component: "schedule-view" }, "toggleCalendar", { id: calendar.id });
    this.#api("PATCH", `calendars/${calendar.id}`, { visible: calendar.visible }, "noop");
  }

  onAllDay(payload: { checked?: boolean }): void {
    this.#draftAllDay = !!payload.checked;
    this.#syncTimeFields();
  }

  onStartDate(payload: { value?: string }): void {
    this.#draftStartDate = payload.value ?? "";
  }

  onEndDate(payload: { value?: string }): void {
    this.#draftEndDate = payload.value ?? "";
  }

  onStartAt(payload: { value?: string }): void {
    this.#draftStartAt = payload.value ?? "";
  }

  onEndAt(payload: { value?: string }): void {
    this.#draftEndAt = payload.value ?? "";
  }

  onUntil(payload: { value?: string }): void {
    this.#draftUntil = payload.value ?? "";
  }

  onCalendarPick(payload: { itemIndex?: number }): void {
    this.#draftCalendar = Math.max(0, payload.itemIndex ?? 0);
    const calendar = this.#calendars[this.#draftCalendar];
    if (calendar) {
      const colorIndex = COLOR_VALUES.indexOf(calendar.color);
      if (colorIndex >= 0) {
        this.#draftColor = colorIndex;
        this.send({ thing: "event-color", component: "combo-box" }, "setItemIndex", { itemIndex: colorIndex });
      }
    }
  }

  onColorPick(payload: { itemIndex?: number }): void {
    this.#draftColor = Math.max(0, payload.itemIndex ?? 0);
  }

  onRecurrencePick(payload: { itemIndex?: number }): void {
    this.#draftRecurrence = Math.max(0, payload.itemIndex ?? 0);
  }

  onReminderPick(payload: { itemIndex?: number }): void {
    this.#draftReminder = Math.max(0, payload.itemIndex ?? 0);
  }

  onBusyPick(payload: { itemIndex?: number }): void {
    this.#draftBusy = Math.max(0, payload.itemIndex ?? 0);
  }

  onVisibilityPick(payload: { itemIndex?: number }): void {
    this.#draftVisibility = Math.max(0, payload.itemIndex ?? 0);
  }

  onMakeMeet(): void {
    const slug = Math.random().toString(36).slice(2, 8);
    this.send({ thing: "event-video", component: "edit" }, "setText", { text: `https://meet.wok.ai/${slug}` });
  }

  onSaveEvent(): void {
    this.send({ thing: "event-title", component: "edit" }, "getText", { reply: this.replyTo("onSaveTitle") });
  }

  onSaveTitle(payload: { text?: string }): void {
    this.send({ thing: "event-location", component: "edit" }, "getText", { reply: this.replyTo("onSaveLocation", { title: payload.text ?? "" }) });
  }

  onSaveLocation(payload: { text?: string; context?: { title: string } }): void {
    this.send({ thing: "event-video", component: "edit" }, "getText", { reply: this.replyTo("onSaveVideo", { title: payload.context?.title ?? "", location: payload.text ?? "" }) });
  }

  onSaveVideo(payload: { text?: string; context?: { title: string; location: string } }): void {
    this.send({ thing: "event-desc", component: "memo" }, "getText", {
      reply: this.replyTo("onSaveDesc", { title: payload.context?.title ?? "", location: payload.context?.location ?? "", videoLink: payload.text ?? "" }),
    });
  }

  onSaveDesc(payload: { text?: string; context?: { title: string; location: string; videoLink: string } }): void {
    this.send({ thing: "event-attendees", component: "list-box" }, "getSelected", {
      reply: this.replyTo("onSaveAttendees", { ...(payload.context ?? { title: "", location: "", videoLink: "" }), description: payload.text ?? "" }),
    });
  }

  onSaveAttendees(payload: { checked?: boolean[]; context?: { title: string; location: string; videoLink: string; description: string } }): void {
    const title = (payload.context?.title ?? "").trim() || "새 일정";
    const times = this.#draftTimes();
    if (!times) {
      this.#toast("시작과 종료 시간을 확인해 주세요.");
      return;
    }
    const calendar = this.#calendars[this.#draftCalendar] ?? this.#calendars[0];
    const attendees = this.#members.filter((_, index) => payload.checked?.[index]).map((member) => member.id);
    if (this.#userId && !attendees.includes(this.#userId)) attendees.unshift(this.#userId);
    const body = {
      title,
      start: times.start,
      end: times.end,
      allDay: this.#draftAllDay,
      calendar: calendar?.id ?? "personal",
      calendarId: calendar?.id ?? "personal",
      color: COLOR_VALUES[this.#draftColor] ?? calendar?.color ?? "#3370ff",
      recurrence: RECURRENCE_VALUES[this.#draftRecurrence] ?? "none",
      recurrenceUntil: this.#draftUntil,
      reminder: REMINDER_VALUES[this.#draftReminder] ?? 10,
      location: payload.context?.location ?? "",
      videoLink: payload.context?.videoLink ?? "",
      attendees,
      busy: BUSY_VALUES[this.#draftBusy] ?? "busy",
      visibility: VIS_VALUES[this.#draftVisibility] ?? "default",
      description: payload.context?.description ?? "",
    };
    this.#saving = true;
    if (this.#eventId) this.#api("PATCH", `events/${this.#eventId}`, body, "event-saved");
    else this.#api("POST", "events", body, "event-saved");
  }

  onEditEvent(): void {
    const event = this.#events.find((item) => item.id === this.#eventId);
    if (!event) return;
    this.send({ thing: "event-detail", component: "form" }, "close", {});
    this.#loadDraft(event);
    this.#fillEditor();
    this.#placeForms();
    this.send({ thing: "event-editor", component: "form" }, "setCaption", { caption: "일정 수정" });
    this.send({ thing: "event-editor", component: "form" }, "showModal", {});
  }

  onDuplicate(): void {
    const event = this.#events.find((item) => item.id === this.#eventId);
    if (!event) return;
    this.#api("POST", "events", {
      title: `${event.title} (복사)`,
      start: event.start,
      end: event.end,
      allDay: !!event.allDay,
      calendar: calendarIdOf(event),
      calendarId: calendarIdOf(event),
      color: event.color,
      recurrence: event.recurrence ?? "none",
      recurrenceUntil: event.recurrenceUntil ?? "",
      reminder: event.reminder ?? 10,
      location: event.location ?? "",
      videoLink: event.videoLink ?? "",
      attendees: event.attendees ?? [],
      busy: event.busy ?? "busy",
      visibility: event.visibility ?? "default",
      description: event.description ?? "",
    }, "event-saved");
  }

  onDeleteEvent(): void {
    if (!this.#eventId) return;
    this.send(this.dialog, "show", {
      message: "이 일정을 삭제할까요?",
      buttons: ["삭제", "취소"],
      reply: this.replyTo("onDeleteConfirm"),
    });
  }

  onDeleteConfirm(payload: { button?: string }): void {
    if (payload.button !== "삭제" || !this.#eventId) return;
    this.#api("DELETE", `events/${this.#eventId}`, undefined, "event-deleted");
  }

  onRsvp(payload: { name?: string }): void {
    if (!this.#eventId) return;
    const status = payload.name === "tentative" || payload.name === "declined" ? payload.name : "accepted";
    this.#api("POST", `events/${this.#eventId}/rsvp`, { status }, "event-rsvp");
  }

  onCalendarName(payload: { button?: string; value?: string }): void {
    const name = (payload.value ?? "").trim();
    if (payload.button !== "추가" || !name) return;
    const color = COLOR_VALUES[this.#calendars.length % COLOR_VALUES.length] ?? "#3370ff";
    this.#api("POST", "calendars", { name, color }, "calendar-created");
  }

  onApi(payload: { ok?: boolean; data?: unknown; error?: string; context?: { kind: string } }): void {
    const kind = payload.context?.kind ?? "";
    const data = asRecord(payload.data);
    if (!payload.ok) {
      this.#saving = false;
      this.#toast(asString(data.error, payload.error ?? "요청에 실패했습니다."));
      return;
    }
    if (kind === "noop") return;
    if (kind === "events") {
      this.#events = asList<CalendarEvent>(data.events);
      this.#render();
      return;
    }
    if (kind === "calendars") {
      this.setCalendars({ calendars: asList<CalendarDef>(data.calendars) });
      return;
    }
    if (kind === "event-saved" || kind === "event-deleted" || kind === "event-rsvp") {
      this.#saving = false;
      this.send({ thing: "event-editor", component: "form" }, "close", {});
      this.send({ thing: "event-detail", component: "form" }, "close", {});
      this.#toast(kind === "event-deleted" ? "일정을 삭제했습니다." : kind === "event-rsvp" ? "참석 여부를 저장했습니다." : "일정을 저장했습니다.");
      this.#api("GET", "events", undefined, "events");
      return;
    }
    if (kind === "calendar-created") {
      this.#toast("캘린더를 추가했습니다.");
      this.#api("GET", "calendars", undefined, "calendars");
    }
  }

  #applyLayout(): void {
    const compact = this.compact;
    this.send({ thing: "cal-side", component: "control" }, "setVisible", { visible: !compact });
    this.send({ thing: "cal-settings", component: "control" }, "setVisible", { visible: compact });
    this.send({ thing: "cal-fab", component: "control" }, "setVisible", { visible: compact });
    this.send({ thing: "cal-new", component: "control" }, "setVisible", { visible: !compact });
    this.send({ thing: "cal-export", component: "control" }, "setVisible", { visible: !compact });
    this.send({ thing: "cal-search", component: "control" }, "setVisible", { visible: !compact });
    this.send({ thing: "cal-heading", component: "control" }, "setVisible", { visible: !compact });
    this.send({ thing: "cal-toolbar", component: "control" }, "setBounds", { height: compact ? 96 : 52 });
    if (compact) {
      this.send({ thing: "cal-nav", component: "control" }, "setAlign", { align: "none" });
      this.send({ thing: "cal-nav", component: "control" }, "setBounds", { left: 4, top: 4, width: 148, height: 40 });
      this.send({ thing: "cal-settings", component: "control" }, "setAlign", { align: "none" });
      this.send({ thing: "cal-settings", component: "control" }, "setBounds", { left: Math.max(160, this.viewportWidth - 84), top: 4, width: 76, height: 40 });
      this.send({ thing: "cal-views", component: "control" }, "setAlign", { align: "none" });
      this.send({ thing: "cal-views", component: "control" }, "setBounds", { left: 4, top: 48, width: Math.max(280, this.viewportWidth - 8), height: 44 });
    } else {
      this.send({ thing: "cal-nav", component: "control" }, "setAlign", { align: "left" });
      this.send({ thing: "cal-views", component: "control" }, "setAlign", { align: "left" });
      this.send({ thing: "cal-settings", component: "control" }, "setAlign", { align: "right" });
    }
    this.send({ thing: "cal-month", component: "control" }, "setParent", { parent: compact ? "cal-drawer-body" : "cal-side" });
    this.send({ thing: "cal-list", component: "control" }, "setParent", { parent: compact ? "cal-drawer-body" : "cal-side" });
    this.send({ thing: "cal-add", component: "control" }, "setParent", { parent: compact ? "cal-drawer-body" : "cal-side" });
    if (compact) {
      this.send({ thing: "cal-fab", component: "control" }, "setBounds", {
        left: Math.max(16, this.viewportWidth - 72),
        top: Math.max(16, this.viewportHeight - 168),
        width: 56,
        height: 56,
      });
    }
    this.send({ thing: "cal-view", component: "schedule-view" }, "setView", { view: this.#view });
    this.#markView();
  }

  #placeForms(): void {
    const fieldWidth = Math.max(240, (this.compact ? this.viewportWidth : Math.min(560, this.viewportWidth - 48)) - 32);
    for (const id of EDITOR_FIELDS) {
      this.send({ thing: id, component: "control" }, "setBounds", { width: fieldWidth });
    }
    if (this.compact) {
      const height = Math.max(420, this.viewportHeight - 52);
      this.send({ thing: "event-editor", component: "control" }, "setBounds", { left: 0, top: 52, width: this.viewportWidth, height });
      this.send({ thing: "event-detail", component: "control" }, "setBounds", { left: 0, top: 52, width: this.viewportWidth, height });
      this.send({ thing: "cal-drawer", component: "control" }, "setBounds", { left: 0, top: 52, width: this.viewportWidth, height: Math.max(360, this.viewportHeight - 116) });
    } else {
      const editorW = Math.min(560, this.viewportWidth - 48);
      const editorH = Math.min(720, this.viewportHeight - 64);
      this.send({ thing: "event-editor", component: "control" }, "setBounds", {
        left: Math.round((this.viewportWidth - editorW) / 2),
        top: Math.round((this.viewportHeight - editorH) / 2),
        width: editorW,
        height: editorH,
      });
      const detailW = Math.min(480, this.viewportWidth - 48);
      const detailH = Math.min(640, this.viewportHeight - 64);
      this.send({ thing: "event-detail", component: "control" }, "setBounds", {
        left: Math.round((this.viewportWidth - detailW) / 2),
        top: Math.round((this.viewportHeight - detailH) / 2),
        width: detailW,
        height: detailH,
      });
    }
  }

  #render(): void {
    const visibleIds = new Set(this.#calendars.filter((item) => item.visible !== false).map((item) => item.id));
    const query = this.#query.toLowerCase();
    const events = this.#events.filter((event) => {
      if (!visibleIds.has(calendarIdOf(event))) return false;
      if (!query) return true;
      return `${event.title} ${event.location ?? ""} ${event.description ?? ""}`.toLowerCase().includes(query);
    });
    this.send({ thing: "cal-view", component: "schedule-view" }, "setCalendars", {
      calendars: this.#calendars.map((item) => ({ id: item.id, name: item.name, color: item.color, visible: item.visible !== false })),
    });
    this.send({ thing: "cal-view", component: "schedule-view" }, "setEvents", {
      events: events.map((event) => ({
        id: event.id,
        title: event.title,
        start: event.start,
        end: event.end,
        allDay: event.allDay,
        color: event.color || this.#calendars.find((item) => item.id === calendarIdOf(event))?.color,
        calendarId: calendarIdOf(event),
        location: event.location,
        description: event.description,
        recurrence: scheduleRecurrence(event),
        rsvp: event.rsvp?.[this.#userId] ? rsvpLabel(event.rsvp[this.#userId]) : undefined,
      })),
    });
    this.send({ thing: "cal-list", component: "list-box" }, "setItems", {
      items: this.#calendars.map((item) => item.name),
      checked: this.#calendars.map((item) => item.visible !== false),
    });
    this.send({ thing: "event-calendar", component: "combo-box" }, "setItems", {
      items: this.#calendars.map((item) => item.name),
      itemIndex: this.#draftCalendar,
    });
    this.#fillAttendees();
    this.#setTitle();
    this.#markView();
  }

  #fillAttendees(): void {
    this.send({ thing: "event-attendees", component: "list-box" }, "setItems", {
      items: this.#members.map((member) => member.name),
      checked: this.#members.map((member) => member.id === this.#userId),
    });
  }

  #resetDraft(payload: { start?: string; end?: string; allDay?: boolean }): void {
    const start = payload.start || localStamp(new Date());
    const end = payload.end || localStamp(new Date(Date.now() + 3600000));
    this.#draftAllDay = !!payload.allDay || /^\d{4}-\d{2}-\d{2}$/.test(start);
    this.#draftStartDate = start.slice(0, 10);
    this.#draftEndDate = (end || start).slice(0, 10);
    this.#draftStartAt = this.#draftAllDay ? `${this.#draftStartDate}T09:00` : toLocalInput(start);
    this.#draftEndAt = this.#draftAllDay ? `${this.#draftEndDate}T10:00` : toLocalInput(end);
    this.#draftCalendar = Math.max(0, this.#calendars.findIndex((item) => item.id === "personal"));
    this.#draftColor = 0;
    this.#draftRecurrence = 0;
    this.#draftReminder = 3;
    this.#draftBusy = 0;
    this.#draftVisibility = 0;
    this.#draftUntil = "";
  }

  #loadDraft(event: CalendarEvent): void {
    this.#draftAllDay = !!event.allDay;
    this.#draftStartDate = dayOf(event.start);
    this.#draftEndDate = dayOf(event.end || event.start);
    this.#draftStartAt = event.allDay ? `${this.#draftStartDate}T09:00` : toLocalInput(event.start);
    this.#draftEndAt = event.allDay ? `${this.#draftEndDate}T10:00` : toLocalInput(event.end);
    this.#draftCalendar = Math.max(0, this.#calendars.findIndex((item) => item.id === calendarIdOf(event)));
    const colorIndex = COLOR_VALUES.indexOf(event.color ?? "");
    this.#draftColor = colorIndex >= 0 ? colorIndex : 0;
    const rec = typeof event.recurrence === "string" ? event.recurrence : asString(asRecord(event.recurrence).freq, "none");
    this.#draftRecurrence = Math.max(0, RECURRENCE_VALUES.indexOf(rec || "none"));
    const reminder = event.reminder ?? 10;
    const reminderIndex = REMINDER_VALUES.indexOf(reminder);
    this.#draftReminder = reminderIndex >= 0 ? reminderIndex : 0;
    this.#draftBusy = Math.max(0, BUSY_VALUES.indexOf(event.busy ?? "busy"));
    this.#draftVisibility = Math.max(0, VIS_VALUES.indexOf(event.visibility ?? "default"));
    this.#draftUntil = event.recurrenceUntil ?? "";
  }

  #fillEditor(): void {
    const event = this.#events.find((item) => item.id === this.#eventId);
    this.send({ thing: "event-title", component: "edit" }, "setText", { text: event?.title ?? "" });
    this.send({ thing: "event-location", component: "edit" }, "setText", { text: event?.location ?? "" });
    this.send({ thing: "event-video", component: "edit" }, "setText", { text: event?.videoLink ?? "" });
    this.send({ thing: "event-desc", component: "memo" }, "setText", { text: event?.description ?? "" });
    this.send({ thing: "event-allday", component: "check-box" }, "setChecked", { checked: this.#draftAllDay });
    this.send({ thing: "event-start-date", component: "date-picker" }, "setValue", { value: this.#draftStartDate });
    this.send({ thing: "event-end-date", component: "date-picker" }, "setValue", { value: this.#draftEndDate });
    this.send({ thing: "event-start", component: "date-picker" }, "setValue", { value: this.#draftStartAt });
    this.send({ thing: "event-end", component: "date-picker" }, "setValue", { value: this.#draftEndAt });
    this.send({ thing: "event-until", component: "date-picker" }, "setValue", { value: this.#draftUntil });
    this.send({ thing: "event-calendar", component: "combo-box" }, "setItems", { items: this.#calendars.map((item) => item.name), itemIndex: this.#draftCalendar });
    this.send({ thing: "event-color", component: "combo-box" }, "setItemIndex", { itemIndex: this.#draftColor });
    this.send({ thing: "event-recurrence", component: "combo-box" }, "setItemIndex", { itemIndex: this.#draftRecurrence });
    this.send({ thing: "event-reminder", component: "combo-box" }, "setItemIndex", { itemIndex: this.#draftReminder });
    this.send({ thing: "event-busy", component: "combo-box" }, "setItemIndex", { itemIndex: this.#draftBusy });
    this.send({ thing: "event-visibility", component: "combo-box" }, "setItemIndex", { itemIndex: this.#draftVisibility });
    const selected = new Set(event?.attendees ?? [this.#userId]);
    this.send({ thing: "event-attendees", component: "list-box" }, "setItems", {
      items: this.#members.map((member) => member.name),
      checked: this.#members.map((member) => selected.has(member.id)),
    });
    this.#syncTimeFields();
  }

  #syncTimeFields(): void {
    const allDay = this.#draftAllDay;
    this.send({ thing: "event-start-date-label", component: "control" }, "setVisible", { visible: allDay });
    this.send({ thing: "event-end-date-label", component: "control" }, "setVisible", { visible: allDay });
    this.send({ thing: "event-start-date", component: "control" }, "setVisible", { visible: allDay });
    this.send({ thing: "event-end-date", component: "control" }, "setVisible", { visible: allDay });
    this.send({ thing: "event-start-label", component: "control" }, "setVisible", { visible: !allDay });
    this.send({ thing: "event-end-label", component: "control" }, "setVisible", { visible: !allDay });
    this.send({ thing: "event-start", component: "control" }, "setVisible", { visible: !allDay });
    this.send({ thing: "event-end", component: "control" }, "setVisible", { visible: !allDay });
  }

  #fillDetail(event: CalendarEvent): void {
    const calendar = this.#calendars.find((item) => item.id === calendarIdOf(event));
    this.send({ thing: "detail-color", component: "control" }, "setStyle", { style: { background: event.color || calendar?.color || "#3370ff" } });
    this.send({ thing: "detail-title", component: "label" }, "setCaption", { caption: event.title });
    this.send({ thing: "detail-when", component: "label" }, "setCaption", { caption: formatWhen(event) });
    this.send({ thing: "detail-repeat", component: "label" }, "setCaption", { caption: recurrenceLabel(event) });
    this.send({ thing: "detail-calendar", component: "label" }, "setCaption", { caption: calendar?.name ?? "캘린더" });
    this.send({ thing: "detail-location", component: "label" }, "setCaption", { caption: event.location ? `장소  ${event.location}` : "장소  없음" });
    this.send({ thing: "detail-video", component: "label" }, "setCaption", { caption: event.videoLink ? `화상회의  ${event.videoLink}` : "화상회의 링크 없음" });
    this.send({ thing: "detail-reminder", component: "label" }, "setCaption", { caption: `알림  ${reminderLabel(event.reminder)}` });
    this.send({ thing: "detail-status", component: "label" }, "setCaption", {
      caption: `${event.busy === "free" ? "한가함" : "바쁨"} · ${visibilityLabel(event.visibility)}`,
    });
    this.send({ thing: "detail-desc", component: "label" }, "setCaption", { caption: event.description || "설명 없음" });
    const attendees = (event.attendees ?? []).map((id) => {
      const name = this.#members.find((member) => member.id === id)?.name ?? id;
      return `${name} · ${rsvpLabel(event.rsvp?.[id])}`;
    });
    this.send({ thing: "detail-attendees", component: "label" }, "setCaption", { caption: attendees.length ? attendees.join("\n") : "참석자 없음" });
  }

  #draftTimes(): { start: string; end: string } | null {
    if (this.#draftAllDay) {
      if (!this.#draftStartDate) return null;
      const end = this.#draftEndDate || this.#draftStartDate;
      return { start: this.#draftStartDate, end };
    }
    if (!this.#draftStartAt || !this.#draftEndAt) return null;
    const start = fromLocalInput(this.#draftStartAt);
    const end = fromLocalInput(this.#draftEndAt);
    if (!start || !end) return null;
    return { start, end };
  }

  #openDrawer(): void {
    this.#placeForms();
    this.send({ thing: "cal-drawer", component: "form" }, "showModal", {});
  }

  #askCalendarName(): void {
    this.send(this.dialog, "show", {
      message: "새 캘린더 이름",
      input: "",
      buttons: ["추가", "취소"],
      reply: this.replyTo("onCalendarName"),
    });
  }

  #exportIcs(): void {
    const visibleIds = new Set(this.#calendars.filter((item) => item.visible !== false).map((item) => item.id));
    const query = this.#query.toLowerCase();
    const events = this.#events.filter((event) => visibleIds.has(calendarIdOf(event)) && (!query || `${event.title} ${event.location ?? ""} ${event.description ?? ""}`.toLowerCase().includes(query)));
    this.send(this.download, "save", { name: "wok-calendar.ics", text: toIcs(events), type: "text/calendar" });
    this.#toast("캘린더를 .ics 파일로 내보냈습니다.");
  }

  #markView(): void {
    for (const view of VIEWS) {
      this.send({ thing: "cal-views", component: "button-group" }, "setDown", { name: view, down: view === this.#view });
    }
  }

  #setTitle(): void {
    const date = this.#date || localDay(new Date());
    const label = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long" }).format(new Date(`${date}T00:00:00`));
    this.send({ thing: "cal-heading", component: "label" }, "setCaption", { caption: label });
  }

  #api(method: string, resource: string, body: unknown, kind: string): void {
    this.send(this.api, "execute", { method, resource, body, reply: this.replyTo("onApi", { kind }) });
  }

  #toast(message: string): void {
    this.send(this.toast, "show", { message });
  }
}

function asList<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function calendarIdOf(event: CalendarEvent): string {
  return event.calendarId || event.calendar || "personal";
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function localDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function localStamp(date: Date): string {
  return `${localDay(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function dayOf(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return localDay(date);
}

function toLocalInput(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T09:00`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 16);
  return localStamp(date);
}

function fromLocalInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}

function formatWhen(event: CalendarEvent): string {
  if (event.allDay) {
    const start = dayOf(event.start);
    const end = dayOf(event.end || event.start);
    return start === end ? `${start} · 종일` : `${start} – ${end} · 종일`;
  }
  const start = new Date(event.start);
  const end = new Date(event.end);
  const day = new Intl.DateTimeFormat("ko-KR", { weekday: "long", month: "long", day: "numeric" }).format(start);
  const time = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day} ${time.format(start)} – ${time.format(end)}`;
}

function recurrenceLabel(event: CalendarEvent): string {
  const rec = typeof event.recurrence === "string" ? event.recurrence : asString(asRecord(event.recurrence).freq);
  if (!rec || rec === "none") return "반복 없음";
  const map: Record<string, string> = { daily: "매일 반복", weekdays: "평일(월~금) 반복", weekly: "매주 반복", monthly: "매월 반복", yearly: "매년 반복" };
  const until = event.recurrenceUntil ? ` · ${event.recurrenceUntil}까지` : "";
  return `${map[rec] ?? rec}${until}`;
}

function reminderLabel(value: number | undefined): string {
  if (value === undefined || value < 0) return "없음";
  if (value === 0) return "정시";
  if (value === 1440) return "1일 전";
  if (value === 60) return "1시간 전";
  return `${value}분 전`;
}

function visibilityLabel(value: string | undefined): string {
  if (value === "public") return "공개";
  if (value === "private") return "비공개";
  return "기본 공개 범위";
}

function rsvpLabel(value: string | undefined): string {
  if (value === "accepted" || value === "yes") return "수락";
  if (value === "tentative" || value === "maybe") return "미정";
  if (value === "declined" || value === "no") return "거절";
  return "미정";
}

function scheduleRecurrence(event: CalendarEvent): string | Record<string, unknown> | undefined {
  const rec = event.recurrence;
  if (!rec || rec === "none") return undefined;
  if (typeof rec === "string" && event.recurrenceUntil) {
    const freq = rec === "weekdays" ? "weekly" : rec;
    if (rec === "weekdays") return { freq: "weekly", byWeekday: [1, 2, 3, 4, 5], until: event.recurrenceUntil };
    return { freq, until: event.recurrenceUntil };
  }
  return rec;
}

function icsStamp(value: string, allDay: boolean): string {
  if (allDay) return dayOf(value).replace(/-/g, "");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.replace(/[-:]/g, "").slice(0, 15);
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function escapeIcs(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function toIcs(events: CalendarEvent[]): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Wok.AI//Calendar//KO", "CALSCALE:GREGORIAN"];
  for (const event of events) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${event.id}@wok.ai`);
    lines.push(`SUMMARY:${escapeIcs(event.title)}`);
    if (event.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${icsStamp(event.start, true)}`);
      lines.push(`DTEND;VALUE=DATE:${icsStamp(event.end || event.start, true)}`);
    } else {
      lines.push(`DTSTART:${icsStamp(event.start, false)}`);
      lines.push(`DTEND:${icsStamp(event.end, false)}`);
    }
    if (event.location) lines.push(`LOCATION:${escapeIcs(event.location)}`);
    if (event.description) lines.push(`DESCRIPTION:${escapeIcs(event.description)}`);
    const rec = typeof event.recurrence === "string" ? event.recurrence : "";
    if (rec === "daily") lines.push("RRULE:FREQ=DAILY");
    if (rec === "weekly") lines.push("RRULE:FREQ=WEEKLY");
    if (rec === "weekdays") lines.push("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR");
    if (rec === "monthly") lines.push("RRULE:FREQ=MONTHLY");
    if (rec === "yearly") lines.push("RRULE:FREQ=YEARLY");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export default WokCalendar;
