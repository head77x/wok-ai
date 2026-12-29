# Wok.AI × Lark feature matrix

Status: **P1** ships in this repository, **P2** is the next parity pass, **P3** is later.
Components are Vibe Prefab catalog names. Wok.AI does not fork those components.

| Lark area | Feature | Phase | Wok.AI surface | vibe-prefab |
|---|---|---|---|---|
| Messenger | 1:1 DM | P1 | `/api/channels`, 메신저 | `list-box`, `memo`, `avatar` |
| Messenger | Group channels | P1 | create channel, seed 일반/제품/디자인/엔지니어링 | `list-box`, `button` |
| Messenger | Send / edit / delete | P1 | message CRUD | `memo`, `button-group` |
| Messenger | Threaded replies | P1 | `threadId` | `memo` |
| Messenger | Emoji reactions | P1 | `/reactions` | `button-group` |
| Messenger | @mentions | P1 | stored in message text | `memo` |
| Messenger | Pin | P1 | `/pin` | `list-box` |
| Messenger | Urgent / buzz | P1 | `/urgent` | `toast` |
| Messenger | Read state | P1 | `/read` | `database-*` |
| Messenger | File attachments | P1 | attach via `file-pick` | `file-pick`, `storage-*` |
| Messenger | Search in chat | P1 | global search | `text-search` |
| Messenger | Convert message to task | P1 | `/task` | `kanban-board` |
| Messenger | Message translation | P2 | — | `llm-openai` |
| Messenger | Voice / video calls | P3 | — | `web-socket`, `media-player` |
| Messenger | Bots / open platform | P3 | — | `http-fetch` |
| Docs | Rich-text editor | P1 | Docs module | `document-tree`, `rich-text-editor` |
| Docs | Formatting toolbar | P1 | bold/italic/underline/heading/list | `button-group` |
| Docs | Block helpers | P1 | heading, bullet | `document-tree` |
| Docs | Comments | P1 | `/comments` | `list-box`, `message-dialog` |
| Docs | Version snapshots | P1 | `/versions` | `database-*` |
| Docs | .docx import/export | P1 | zip → ooxml → docx-codec | `zip-codec`, `ooxml-package`, `docx-codec`, `file-pick`, `file-download` |
| Docs | Real-time co-editing | P2 | — | `web-socket` |
| Docs | Templates gallery | P2 | — | `grid` |
| Wiki | Spaces | P1 | `/api/wiki` | `tree-view` |
| Wiki | Hierarchical page tree | P1 | `/pages` | `tree-view` |
| Wiki | Space permissions | P2 | — | `auth-session` |
| Wiki | Page subscriptions | P3 | — | `toast` |
| Base / Bitable | Multi-table database | P1 | 고객 CRM / 계정 | `grid` |
| Base | Field types: Text, Number, Single/Multi Select, Date, Person, Checkbox, URL | P1 | record modal | `edit`, `combo-box`, `date-picker`, `check-box` |
| Base | Grid view | P1 | Base grid | `grid` |
| Base | Kanban view | P1 | Base kanban | `kanban-board` |
| Base | Form view | P1 | Base form + modal | `modal` |
| Base | Filters and sorts | P1 | filter/sort actions | `grid` |
| Base | Record modal editor | P1 | record-modal | `modal` |
| Base | Gallery / Gantt / dashboard | P2 | — | `grid`, `schedule-view` |
| Base | Automations | P2 | — | `timer` |
| Base | Linked records / lookup | P2 | — | `dataset` |
| Calendar | Personal & team calendars | P1 | `/api/calendars`, visibility toggles | `schedule-view`, `calendar` |
| Calendar | Day / 3-day / Week / Month / Agenda | P1 | Korean toolbar, mobile 3-day default | `schedule-view` |
| Calendar | Event CRUD | P1 | `/api/events` full fields | `form`, `date-picker` |
| Calendar | Recurrence | P1 | daily/weekly/weekdays/monthly/yearly | `schedule-view` |
| Calendar | Attendees & RSVP | P1 | `/rsvp` accepted/tentative/declined | `button-group` |
| Calendar | Search & .ics export | P1 | in-module search, iCalendar download | `edit`, `file-download` |
| Calendar | Meeting rooms | P2 | — | `combo-box` |
| Calendar | Third-party calendar sync | P3 | — | `http-fetch` |
| Tasks | My Tasks & lists | P1 | Tasks module | `grid`, `list-box` |
| Tasks | Subtasks | P1 | `parentId` | `grid` |
| Tasks | Assignees, due, priority | P1 | task fields | `avatar`, `date-picker` |
| Tasks | List view | P1 | task grid | `grid` |
| Tasks | Kanban board | P1 | task kanban | `kanban-board` |
| Tasks | Recurring tasks | P2 | — | `timer` |
| Drive | Folder hierarchy | P1 | Drive tree | `tree-view` |
| Drive | Upload / download | P1 | storage-memory locally, S3 presign on AWS | `storage-s3`, `storage-memory`, `file-pick`, `file-download` |
| Drive | Starred | P1 | `/star` | `grid` |
| Drive | Trash / restore | P1 | `/trash`, `/restore` | `grid` |
| Drive | Share link | P1 | `shareToken` | `toast` |
| Drive | Preview office files | P2 | — | `docx-codec` |
| Drive | Fine-grained ACL | P2 | — | `auth-session` |
| Approval | Korean templates: 휴가 신청, 지출 결의, 구매 요청, 일반 품의 | P1 | Approval module | `button-group`, `list-box` |
| Approval | Multi-step workflow | P1 | `steps[]` | `database-*` |
| Approval | Approve / reject / comment | P1 | `/approve` `/reject` `/comment` | `modal`, `memo` |
| Approval | Audit trail | P1 | `trail[]` | `memo` |
| Approval | Conditional branches | P2 | — | `auth-session` |
| Contacts / Org | Department tree | P1 | 조직도 | `tree-view` |
| Contacts | Member directory | P1 | `/api/members` | `list-box`, `avatar` |
| Contacts | Profiles, roles, presence | P1 | profile pane | `avatar` |
| Contacts | External contacts | P2 | — | `list-box` |
| Mail | Inbox list | P1 | Mail rail screen | `list-box` |
| Mail | Compose / IMAP / labels | P2 | — | `smtp`, `memo` |
| Minutes / Meetings | Minutes list | P1 | 회의록 screen | `list-box` |
| Minutes | Live meeting + transcript | P2 | — | `media-player`, `llm-openai` |
| OKR | Objective list + progress | P1 | OKR screen | `list-box`, `progress` |
| OKR | Alignment tree | P2 | — | `tree-view` |
| Forms | Form list + response counts | P1 | 설문 screen | `list-box` |
| Forms | Builder + public fill | P2 | — | `edit`, `combo-box` |
| Workplace | Notices / shortcuts | P1 | 워크플레이스 | `list-box` |
| Workplace | App directory widgets | P2 | — | `panel` |
| Admin | Tenant seed, roles | P1 | `auth-session` roles | `auth-session` |
| Admin | Audit log UI, SSO, SCIM | P2 | — | `grid` |
| Global Search | Cmd/Ctrl+K across messages, docs, wiki, base, tasks, events, files, approvals, members | P1 | search modal | `modal`, `edit`, `list-box`, `text-search` |
| Shell | Left rail + unread-ready badges | P1 | workspace chrome | `button-group`, `avatar` |
| Shell | Collapsible secondary sidebar | P1 | sidebar + `splitter` | `panel`, `splitter` |
| Shell | Light / dark | P1 | theme toggle | `ui-dom`, `control` |
| Shell | Toasts, presence | P1 | toast + avatar | `toast`, `avatar` |
| Platform | Local `http-server` + memory DB/S3 | P1 | `npm run dev` | `http-server`, `database-memory`, `storage-memory` |
| Platform | AWS Lambda + DynamoDB + S3 | P1 | SAM + `http-lambda` | `http-lambda`, `database-dynamodb`, `storage-s3` |
| Platform | Multi-region / HA | P3 | — | — |

## vibe-prefab notes for Phase 2

- `database-dynamodb` queries the table key only. GSI1/GSI2 are provisioned on the table and written on items, but the catalog `database` interface has no GSI query action yet.
- `storage` keys cannot contain `/`; Wok.AI uses `file-<id>` keys.
- Real-time collaboration will need a catalog presence/websocket pattern rather than an app-side fork.
