import { type Address, Component } from "vibe-prefab/framework/component.js";
import type { DatabaseItem } from "vibe-prefab/interfaces/database.js";
import {
  asBoolean,
  asNumber,
  asRecord,
  asString,
  bearer,
  newId,
  nowIso,
  gsiSearch,
  parseBody,
  pk,
  sk,
  storageKey,
  TABLE,
  TENANT,
} from "../../keys.js";
import { DEMO_PASSWORD, SEED_USERS, seedFiles, seedItems, starterItems } from "../../seed.js";

type Incoming = {
  sender: string;
  id: string;
  method: string;
  path: string;
  query: Record<string, string>;
  params: Record<string, string>;
  headers: Record<string, string>;
  body: string;
};

type Session = { userId: string; tenant: string; roles: string[]; name: string; email: string };

type Job = {
  req: Incoming;
  session?: Session;
  data: Record<string, unknown>;
};

/**
 * Wok.AI HTTP API: auth, messenger, docs, wiki, base, calendar, tasks, drive, approval, contacts, search, and Phase 2 suite lists.
 *
 * @platform any
 * @tags wok, api
 */
export class WokApi extends Component {
  /** document database */
  database: Address = { thing: "store", component: "database" };
  /** object storage */
  storage: Address = { thing: "files", component: "storage" };
  /** password hashing and JWT */
  auth: Address = { thing: "auth", component: "auth-session" };
  /** passwordless email one-time codes */
  otp: Address = { thing: "otp", component: "auth-otp" };
  /** email-memory or email-ses */
  mail: Address = { thing: "mail", component: "email" };
  /** When true, GET /api/dev/mailbox lists email-memory messages for local development. */
  devMailbox = false;
  /** Seconds before another OTP may be requested. */
  otpCooldownSeconds = 30;
  /** http-server, http-lambda, or http-memory */
  server: Address = { thing: "http", component: "http-server" };
  /** text-search */
  search: Address = { thing: "search", component: "text-search" };
  /** Logical table name. */
  table = TABLE;
  /** Tenant id. */
  tenant = TENANT;
  /** When true, GET / and /index.html answer the built frontend HTML. */
  serveStatic = false;
  /** Built single-file HTML for local hosting. */
  staticHtml = "";
  /** Ask storage-s3 for presigned URLs. */
  presignUploads = false;

  #jobs = new Map<string, Job>();
  #seeded = false;
  #hashQueue: string[] = [];
  #hashes: Record<string, string> = {};
  #bootWaiters: Array<{ req: Incoming }> = [];

  start(): void {
    this.#beginSeed();
  }

  /** HTTP servers deliver unmatched routes here. */
  onRequest(payload: Incoming): void {
    const path = payload.path;
    if (this.serveStatic && payload.method === "GET" && (path === "/" || path === "/index.html" || path === "/wok.html")) {
      this.#answer(payload.sender, payload.id, 200, this.staticHtml || "<!doctype html><title>Wok.AI</title><p>Run npm run build.</p>", {
        "content-type": "text/html; charset=utf-8",
      });
      return;
    }
    if (payload.method === "GET" && path === "/api/health") {
      this.#answer(payload.sender, payload.id, 200, { ok: true, name: "Wok.AI", tenant: this.tenant, seeded: this.#seeded });
      return;
    }
    if (!this.#seeded) {
      this.#bootWaiters.push({ req: payload });
      return;
    }
    this.#dispatch(payload);
  }

  /** Seed hashing replies. */
  onHash(payload: { hash?: string; error?: string; context?: { userId: string } }): void {
    const userId = payload.context?.userId ?? "";
    if (payload.hash) this.#hashes[userId] = payload.hash;
    this.#hashNext();
  }

  /** After META lookup during seed. */
  onSeedMeta(payload: { item?: DatabaseItem | null; error?: string }): void {
    if (payload.item) {
      this.#seeded = true;
      this.#flushWaiters();
      return;
    }
    this.#hashQueue = SEED_USERS.map((user) => user.id);
    this.#hashNext();
  }

  onSeedWrite(payload: { error?: string }): void {
    if (payload.error) {
      this.#seeded = true;
      this.#flushWaiters();
      return;
    }
    const files = seedFiles();
    if (!files.length) {
      this.#seeded = true;
      this.#flushWaiters();
      return;
    }
    this.#pendingFiles = files.length;
    for (const file of files) {
      this.send(this.storage, "write", { key: file.key, text: file.text, reply: this.replyTo("onSeedFile") });
    }
  }

  onSeedFile(): void {
    this.#pendingFiles -= 1;
    if (this.#pendingFiles <= 0) {
      this.#seeded = true;
      this.#flushWaiters();
    }
  }

  /** Database and auth replies for in-flight HTTP jobs. */
  onJob(payload: Record<string, unknown>): void {
    const context = asRecord(payload.context);
    const jobId = asString(context.jobId);
    const job = this.#jobs.get(jobId);
    if (!job) return;
    const step = asString(context.step);
    this.#continue(job, step, payload);
  }

  #pendingFiles = 0;

  #beginSeed(): void {
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.tenant), SK: sk.meta },
      reply: this.replyTo("onSeedMeta"),
    });
  }

  #hashNext(): void {
    const userId = this.#hashQueue.shift();
    if (!userId) {
      const items = seedItems(this.#hashes);
      this.send(this.database, "batchWrite", {
        table: this.table,
        puts: items,
        reply: this.replyTo("onSeedWrite"),
      });
      return;
    }
    this.send(this.auth, "hashPassword", { password: DEMO_PASSWORD, reply: this.replyTo("onHash", { userId }) });
  }

  #flushWaiters(): void {
    const waiting = this.#bootWaiters.splice(0);
    for (const item of waiting) this.#dispatch(item.req);
  }

  #dispatch(req: Incoming): void {
    const job: Job = { req, data: {} };
    this.#jobs.set(req.id, job);
    if (this.devMailbox && req.method === "GET" && req.path === "/api/dev/mailbox") {
      this.send(this.mail, "list", { reply: this.replyTo("onJob", { jobId: req.id, step: "dev-mailbox" }) });
      return;
    }
    if (req.method === "POST" && req.path === "/api/auth/otp/request") {
      this.#otpRequest(job);
      return;
    }
    if (req.method === "POST" && req.path === "/api/auth/otp/verify") {
      this.#otpVerify(job);
      return;
    }
    if (req.method === "POST" && req.path === "/api/auth/complete-setup") {
      this.#completeSetup(job);
      return;
    }
    if (req.method === "POST" && req.path === "/api/auth/demo") {
      this.#demo(job);
      return;
    }
    if (req.method === "POST" && req.path === "/api/auth/login") {
      this.#login(job);
      return;
    }
    if (req.method === "POST" && req.path === "/api/auth/onboard") {
      this.#fail(job, 410, "비밀번호 가입은 더 이상 사용하지 않습니다. 이메일 인증으로 시작해 주세요.");
      return;
    }
    const token = bearer(req.headers);
    if (!token) {
      this.#fail(job, 401, "로그인이 필요합니다.");
      return;
    }
    this.send(this.auth, "check", {
      token,
      reply: this.replyTo("onJob", { jobId: req.id, step: "auth" }),
    });
  }

  #login(job: Job): void {
    const body = parseBody(job.req.body);
    const email = asString(body.email).trim().toLowerCase();
    const password = asString(body.password);
    if (!email || !password) {
      this.#fail(job, 400, "이메일과 비밀번호를 입력하세요.");
      return;
    }
    job.data.email = email;
    job.data.password = password;
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.global(), SK: sk.email(email) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "login-email" }),
    });
  }

  #otpRequest(job: Job): void {
    const email = asString(parseBody(job.req.body).email).trim().toLowerCase();
    if (!email || !email.includes("@")) {
      this.#fail(job, 400, "올바른 이메일을 입력하세요.");
      return;
    }
    job.data.email = email;
    this.send(this.otp, "requestCode", {
      email,
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "otp-request" }),
    });
  }

  #otpVerify(job: Job): void {
    const body = parseBody(job.req.body);
    const email = asString(body.email).trim().toLowerCase();
    const code = asString(body.code).trim();
    if (!email || !email.includes("@")) {
      this.#fail(job, 400, "올바른 이메일을 입력하세요.");
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      this.#fail(job, 400, "6자리 인증 코드를 입력하세요.");
      return;
    }
    job.data.email = email;
    this.send(this.otp, "verifyCode", {
      email,
      code,
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "otp-verify" }),
    });
  }

  #completeSetup(job: Job): void {
    const body = parseBody(job.req.body);
    const setupToken = asString(body.setupToken);
    const usageType = asString(body.usageType) === "personal" ? "personal" : asString(body.usageType) === "business" ? "business" : "";
    const workspaceName = asString(body.workspaceName).trim();
    if (!setupToken) {
      this.#fail(job, 400, "설정 토큰이 필요합니다.");
      return;
    }
    if (!usageType || !workspaceName) {
      this.#fail(job, 400, "사용 유형과 워크스페이스 이름을 입력하세요.");
      return;
    }
    job.data.setup = {
      usageType,
      workspaceName,
      displayName: asString(body.displayName).trim(),
      storageMode: asString(body.storageMode) === "byos" ? "byos" : "hosted",
    };
    this.send(this.auth, "verify", {
      token: setupToken,
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "setup-token" }),
    });
  }

  #demo(job: Job): void {
    job.data.email = "jimin@hanbit.wok";
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.global(), SK: sk.email("jimin@hanbit.wok") },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "demo-email" }),
    });
  }

  #continue(job: Job, step: string, payload: Record<string, unknown>): void {
    if (payload.error && step !== "presign") {
      if (step === "otp-request" || step === "otp-verify") {
        this.#fail(job, otpStatus(asString(payload.error)), otpMessage(asString(payload.error)));
        return;
      }
      if (step === "setup-token") {
        this.#fail(job, 401, "설정 토큰이 유효하지 않거나 만료되었습니다.");
        return;
      }
      this.#fail(job, 500, asString(payload.error, "요청을 처리하지 못했습니다."));
      return;
    }
    if (step === "dev-mailbox") {
      this.#ok(job, { messages: payload.messages ?? [] });
      return;
    }
    if (step === "otp-request") {
      this.#ok(job, { ok: true, email: asString(payload.email, asString(job.data.email)), cooldownSeconds: this.otpCooldownSeconds });
      return;
    }
    if (step === "otp-verify") {
      this.send(this.database, "get", {
        table: this.table,
        key: { PK: pk.global(), SK: sk.email(asString(payload.email, asString(job.data.email))) },
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "otp-email" }),
      });
      return;
    }
    if (step === "otp-email") {
      const index = payload.item ? asRecord(payload.item) : null;
      if (index && asString(index.tenant) && asString(index.userId)) {
        job.data.tenant = asString(index.tenant);
        this.send(this.database, "get", {
          table: this.table,
          key: { PK: pk.tenant(asString(index.tenant)), SK: sk.user(asString(index.userId)) },
          reply: this.replyTo("onJob", { jobId: job.req.id, step: "otp-user" }),
        });
        return;
      }
      this.send(this.auth, "sign", {
        claims: { purpose: "setup", email: asString(job.data.email), sub: asString(job.data.email) },
        expiresIn: 900,
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "otp-setup-token" }),
      });
      return;
    }
    if (step === "otp-user") {
      if (!payload.item) {
        this.#fail(job, 401, "계정을 찾을 수 없습니다.");
        return;
      }
      job.data.user = payload.item;
      const user = asRecord(payload.item);
      this.send(this.auth, "sign", {
        claims: {
          sub: asString(user.id),
          tenant: asString(job.data.tenant, asString(user.tenant, this.tenant)),
          role: asString(user.role, "member"),
          roles: [asString(user.role, "member")],
          name: asString(user.name),
          email: asString(user.email),
        },
        expiresIn: 86400,
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "otp-sign" }),
      });
      return;
    }
    if (step === "otp-sign") {
      job.data.token = payload.token;
      this.send(this.database, "get", {
        table: this.table,
        key: { PK: pk.tenant(asString(job.data.tenant, this.tenant)), SK: sk.workspace },
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "otp-workspace" }),
      });
      return;
    }
    if (step === "otp-workspace") {
      this.#ok(job, {
        status: "authenticated",
        token: job.data.token,
        user: publicUser(asRecord(job.data.user)),
        workspace: payload.item ?? { tenant: job.data.tenant },
      });
      return;
    }
    if (step === "otp-setup-token") {
      this.#ok(job, { status: "needs_setup", setupToken: payload.token, email: asString(job.data.email) });
      return;
    }
    if (step === "demo-email") {
      const index = payload.item ? asRecord(payload.item) : null;
      if (!index || !asString(index.userId)) {
        this.#fail(job, 404, "데모 워크스페이스를 찾을 수 없습니다.");
        return;
      }
      job.data.tenant = asString(index.tenant, this.tenant);
      this.send(this.database, "get", {
        table: this.table,
        key: { PK: pk.tenant(asString(job.data.tenant)), SK: sk.user(asString(index.userId)) },
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "otp-user" }),
      });
      return;
    }
    if (step === "setup-token") {
      const claims = asRecord(payload.claims);
      if (asString(claims.purpose) !== "setup" || !asString(claims.email)) {
        this.#fail(job, 401, "설정 토큰이 유효하지 않거나 만료되었습니다.");
        return;
      }
      job.data.email = asString(claims.email).toLowerCase();
      this.send(this.database, "get", {
        table: this.table,
        key: { PK: pk.global(), SK: sk.email(asString(job.data.email)) },
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "setup-email" }),
      });
      return;
    }
    if (step === "setup-email") {
      if (payload.item) {
        this.#fail(job, 409, "이미 등록된 이메일입니다. 인증 코드로 로그인해 주세요.");
        return;
      }
      const setup = asRecord(job.data.setup);
      const email = asString(job.data.email);
      const tenant = `org-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
      const userId = newId("u");
      const displayName = asString(setup.displayName) || email.split("@")[0] || "사용자";
      const usageType = asString(setup.usageType) === "personal" ? "personal" : "business";
      const workspaceName = asString(setup.workspaceName);
      job.data.tenant = tenant;
      job.data.userId = userId;
      job.data.workspace = {
        tenant,
        usageType,
        orgName: workspaceName,
        storageMode: asString(setup.storageMode, "hosted"),
        plan: "free",
        name: workspaceName,
      };
      const user = {
        id: userId,
        email,
        firstName: displayName,
        lastName: "",
        name: displayName,
        title: usageType === "personal" ? "개인" : "관리자",
        phone: "",
        passwordHash: "",
      };
      job.data.user = { ...user, role: "admin", deptId: "d-root", presence: "online", tenant };
      const puts = starterItems({
        tenant,
        usageType,
        orgName: workspaceName,
        orgSize: usageType === "personal" ? "1명 (개인)" : "1–10명",
        industry: "기타",
        region: "대한민국",
        storageMode: asString(setup.storageMode) === "byos" ? "byos" : "hosted",
        marketingOptIn: false,
        createdAt: nowIso(),
        user,
      });
      this.send(this.database, "batchWrite", {
        table: this.table,
        puts,
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "setup-write" }),
      });
      return;
    }
    if (step === "setup-write") {
      const user = asRecord(job.data.user);
      this.send(this.auth, "sign", {
        claims: {
          sub: asString(user.id),
          tenant: asString(job.data.tenant),
          role: "admin",
          roles: ["admin"],
          name: asString(user.name),
          email: asString(user.email),
        },
        expiresIn: 86400,
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "setup-sign" }),
      });
      return;
    }
    if (step === "setup-sign") {
      this.#ok(job, {
        status: "authenticated",
        token: payload.token,
        user: publicUser(asRecord(job.data.user)),
        workspace: job.data.workspace,
      }, 201);
      return;
    }
    if (step === "auth") {
      if (!payload.allowed) {
        this.#fail(job, 401, "세션이 유효하지 않습니다.");
        return;
      }
      const claims = asRecord(payload.claims);
      job.session = {
        userId: asString(claims.sub),
        tenant: asString(claims.tenant, this.tenant),
        roles: Array.isArray(claims.roles) ? claims.roles.map(String) : [],
        name: asString(claims.name),
        email: asString(claims.email),
      };
      this.#route(job);
      return;
    }
    if (step === "login-email") {
      const index = payload.item ? asRecord(payload.item) : null;
      if (index && asString(index.tenant) && asString(index.userId)) {
        job.data.tenant = asString(index.tenant);
        this.send(this.database, "get", {
          table: this.table,
          key: { PK: pk.tenant(asString(index.tenant)), SK: sk.user(asString(index.userId)) },
          reply: this.replyTo("onJob", { jobId: job.req.id, step: "login-user" }),
        });
        return;
      }
      job.data.tenant = this.tenant;
      this.send(this.database, "query", {
        table: this.table,
        partition: pk.tenant(this.tenant),
        sort: "USER#",
        sortOp: "begins_with",
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "login-users" }),
      });
      return;
    }
    if (step === "login-user") {
      if (!payload.item) {
        this.#fail(job, 401, "이메일 또는 비밀번호가 올바르지 않습니다.");
        return;
      }
      job.data.user = payload.item;
      this.send(this.auth, "verifyPassword", {
        password: asString(job.data.password),
        hash: asString(asRecord(payload.item).passwordHash),
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "login-verify" }),
      });
      return;
    }
    if (step === "login-users") {
      const email = asString(job.data.email);
      const users = asItems(payload.items);
      const user = users.find((item) => asString(item.email).toLowerCase() === email);
      if (!user) {
        this.#fail(job, 401, "이메일 또는 비밀번호가 올바르지 않습니다.");
        return;
      }
      job.data.user = user;
      this.send(this.auth, "verifyPassword", {
        password: asString(job.data.password),
        hash: asString(user.passwordHash),
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "login-verify" }),
      });
      return;
    }
    if (step === "login-verify") {
      if (!payload.ok) {
        this.#fail(job, 401, "이메일 또는 비밀번호가 올바르지 않습니다.");
        return;
      }
      const user = asRecord(job.data.user);
      this.send(this.auth, "sign", {
        claims: {
          sub: asString(user.id),
          tenant: asString(job.data.tenant, asString(user.tenant, this.tenant)),
          role: asString(user.role, "member"),
          roles: [asString(user.role, "member")],
          name: asString(user.name),
          email: asString(user.email),
        },
        expiresIn: 86400,
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "login-sign" }),
      });
      return;
    }
    if (step === "login-sign") {
      const user = publicUser(asRecord(job.data.user));
      this.#ok(job, { token: payload.token, user });
      return;
    }
    this.#routeStep(job, step, payload);
  }

  #route(job: Job): void {
    const { method, path } = job.req;
    if (method === "GET" && path === "/api/auth/me") return this.#getMe(job);
    if (method === "GET" && path === "/api/bootstrap") return this.#bootstrap(job);
    if (method === "GET" && path === "/api/search") return this.#searchAll(job);
    if (method === "GET" && path === "/api/members") return this.#listKind(job, "USER#", "members");
    if (method === "GET" && path === "/api/departments") return this.#listKind(job, "DEPT#", "departments");
    if (method === "GET" && path === "/api/channels") return this.#listKind(job, "CHANNEL#", "channels");
    if (method === "POST" && path === "/api/channels") return this.#createChannel(job);
    const channelMessages = path.match(/^\/api\/channels\/([^/]+)\/messages$/);
    if (channelMessages && method === "GET") return this.#listMessages(job, channelMessages[1] as string);
    if (channelMessages && method === "POST") return this.#sendMessage(job, channelMessages[1] as string);
    const messageOne = path.match(/^\/api\/messages\/([^/]+)$/);
    if (messageOne && method === "PATCH") return this.#editMessage(job, messageOne[1] as string);
    if (messageOne && method === "DELETE") return this.#deleteMessage(job, messageOne[1] as string);
    const react = path.match(/^\/api\/messages\/([^/]+)\/reactions$/);
    if (react && method === "POST") return this.#react(job, react[1] as string);
    const pin = path.match(/^\/api\/messages\/([^/]+)\/pin$/);
    if (pin && method === "POST") return this.#flagMessage(job, pin[1] as string, "pinned");
    const urgent = path.match(/^\/api\/messages\/([^/]+)\/urgent$/);
    if (urgent && method === "POST") return this.#flagMessage(job, urgent[1] as string, "urgent");
    const toTask = path.match(/^\/api\/messages\/([^/]+)\/task$/);
    if (toTask && method === "POST") return this.#messageToTask(job, toTask[1] as string);
    const read = path.match(/^\/api\/channels\/([^/]+)\/read$/);
    if (read && method === "POST") return this.#markRead(job, read[1] as string);
    if (method === "GET" && path === "/api/docs") return this.#listKind(job, "DOC#", "docs");
    if (method === "POST" && path === "/api/docs") return this.#createDoc(job);
    const docOne = path.match(/^\/api\/docs\/([^/]+)$/);
    if (docOne && method === "GET") return this.#getDoc(job, docOne[1] as string);
    if (docOne && method === "PUT") return this.#saveDoc(job, docOne[1] as string);
    const comments = path.match(/^\/api\/docs\/([^/]+)\/comments$/);
    if (comments && method === "GET") return this.#listDocPart(job, comments[1] as string, "COMMENT#", "comments");
    if (comments && method === "POST") return this.#addComment(job, comments[1] as string);
    const versions = path.match(/^\/api\/docs\/([^/]+)\/versions$/);
    if (versions && method === "GET") return this.#listDocPart(job, versions[1] as string, "VER#", "versions");
    if (versions && method === "POST") return this.#snapshotDoc(job, versions[1] as string);
    if (method === "GET" && path === "/api/wiki") return this.#listKind(job, "SPACE#", "spaces");
    const wikiPages = path.match(/^\/api\/wiki\/([^/]+)\/pages$/);
    if (wikiPages && method === "GET") return this.#wikiPages(job, wikiPages[1] as string);
    if (method === "GET" && path === "/api/bases") return this.#listKind(job, "BASE#", "bases");
    const baseTables = path.match(/^\/api\/bases\/([^/]+)\/tables$/);
    if (baseTables && method === "GET") return this.#baseTables(job, baseTables[1] as string);
    const tableRecords = path.match(/^\/api\/tables\/([^/]+)\/records$/);
    if (tableRecords && method === "GET") return this.#listRecords(job, tableRecords[1] as string);
    if (tableRecords && method === "POST") return this.#createRecord(job, tableRecords[1] as string);
    const recordOne = path.match(/^\/api\/records\/([^/]+)$/);
    if (recordOne && method === "PATCH") return this.#patchRecord(job, recordOne[1] as string);
    if (method === "GET" && path === "/api/events") return this.#listEvents(job);
    if (method === "POST" && path === "/api/events") return this.#createEvent(job);
    const eventOne = path.match(/^\/api\/events\/([^/]+)$/);
    if (eventOne && method === "GET") return this.#getEvent(job, eventOne[1] as string);
    if (eventOne && method === "PATCH") return this.#patchEvent(job, eventOne[1] as string);
    if (eventOne && method === "DELETE") return this.#deleteEvent(job, eventOne[1] as string);
    const rsvp = path.match(/^\/api\/events\/([^/]+)\/rsvp$/);
    if (rsvp && method === "POST") return this.#rsvp(job, rsvp[1] as string);
    if (method === "GET" && path === "/api/calendars") return this.#listKind(job, "CAL#", "calendars");
    if (method === "POST" && path === "/api/calendars") return this.#createCalendar(job);
    const calendarOne = path.match(/^\/api\/calendars\/([^/]+)$/);
    if (calendarOne && method === "PATCH") return this.#patchCalendar(job, calendarOne[1] as string);
    if (method === "GET" && path === "/api/tasks") return this.#listKind(job, "TASK#", "tasks");
    if (method === "POST" && path === "/api/tasks") return this.#createTask(job);
    const taskOne = path.match(/^\/api\/tasks\/([^/]+)$/);
    if (taskOne && method === "PATCH") return this.#patchTask(job, taskOne[1] as string);
    if (method === "GET" && path === "/api/drive") return this.#listDrive(job);
    if (method === "POST" && path === "/api/drive/folders") return this.#createFolder(job);
    if (method === "POST" && path === "/api/drive/files") return this.#uploadFile(job);
    const driveOne = path.match(/^\/api\/drive\/([^/]+)$/);
    if (driveOne && method === "PATCH") return this.#patchDrive(job, driveOne[1] as string);
    const driveDl = path.match(/^\/api\/drive\/([^/]+)\/download$/);
    if (driveDl && method === "GET") return this.#downloadDrive(job, driveDl[1] as string);
    const driveStar = path.match(/^\/api\/drive\/([^/]+)\/star$/);
    if (driveStar && method === "POST") return this.#starDrive(job, driveStar[1] as string);
    const driveTrash = path.match(/^\/api\/drive\/([^/]+)\/trash$/);
    if (driveTrash && method === "POST") return this.#trashDrive(job, driveTrash[1] as string, true);
    const driveRestore = path.match(/^\/api\/drive\/([^/]+)\/restore$/);
    if (driveRestore && method === "POST") return this.#trashDrive(job, driveRestore[1] as string, false);
    if (method === "GET" && path === "/api/approvals") return this.#listKind(job, "APPROVAL#", "approvals");
    if (method === "POST" && path === "/api/approvals") return this.#createApproval(job);
    const apOne = path.match(/^\/api\/approvals\/([^/]+)$/);
    if (apOne && method === "GET") return this.#getPrefixed(job, "APPROVAL#", apOne[1] as string, "approval");
    const apAct = path.match(/^\/api\/approvals\/([^/]+)\/(approve|reject|comment)$/);
    if (apAct && method === "POST") return this.#actApproval(job, apAct[1] as string, apAct[2] as string);
    if (method === "GET" && path === "/api/mail") return this.#listKind(job, "MAIL#", "mail");
    if (method === "GET" && path === "/api/minutes") return this.#listKind(job, "MINUTES#", "minutes");
    if (method === "GET" && path === "/api/okr") return this.#listKind(job, "OKR#", "okr");
    if (method === "GET" && path === "/api/forms") return this.#listKind(job, "FORM#", "forms");
    if (method === "GET" && path === "/api/workplace") return this.#listKind(job, "NOTICE#", "notices");
    this.#fail(job, 404, "없는 API 경로입니다.");
  }

  #routeStep(job: Job, step: string, payload: Record<string, unknown>): void {
    if (step === "me") {
      this.#ok(job, { user: publicUser(asRecord(payload.item)) });
      return;
    }
    if (step === "list") {
      const key = asString(job.data.listKey, "items");
      this.#ok(job, { [key]: asItems(payload.items).map(stripPrivate) });
      return;
    }
    if (step === "scan-search") {
      const tenant = this.#tenant(job);
      const items = asItems(payload.items).filter((item) => asString(item.tenant, tenant) === tenant).filter((item) => asString(item.searchTitle) || asString(item.searchBody)).filter((item) => item.kind !== "event" || canSeeEvent(item, job.session?.userId ?? ""));
      this.send(this.search, "search", {
        items: items.map((item) => ({
          ...item,
          title: asString(item.searchTitle, asString(item.name, asString(item.title))),
          body: asString(item.searchBody),
          tags: [asString(item.kind)],
          key: asString(item.SK),
          created: asString(item.createdAt, asString(item.updatedAt)),
        })),
        query: job.req.query.q ?? "",
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "search-done" }),
      });
      return;
    }
    if (step === "bootstrap") {
      const tenant = this.#tenant(job);
      const items = asItems(payload.items)
        .filter((item) => asString(item.tenant, tenant) === tenant && item.kind !== "email-index")
        .map(stripPrivate);
      const workspace = items.find((item) => item.kind === "workspace")
        ?? items.find((item) => item.kind === "tenant")
        ?? { name: tenant, orgName: tenant, plan: "free", storageMode: "hosted", tenant };
      this.#ok(job, {
        workspace,
        me: items.find((item) => item.kind === "user" && item.id === job.session?.userId) ?? null,
        members: items.filter((item) => item.kind === "user"),
        departments: items.filter((item) => item.kind === "dept"),
        channels: items.filter((item) => item.kind === "channel"),
        docs: items.filter((item) => item.kind === "doc"),
        spaces: items.filter((item) => item.kind === "wiki"),
        bases: items.filter((item) => item.kind === "base"),
        events: items.filter((item) => item.kind === "event" && canSeeEvent(item, job.session?.userId ?? "")),
        calendars: items.filter((item) => item.kind === "calendar"),
        tasks: items.filter((item) => item.kind === "task"),
        drive: items.filter((item) => item.kind === "drive"),
        approvals: items.filter((item) => item.kind === "approval"),
        mail: items.filter((item) => item.kind === "mail"),
        minutes: items.filter((item) => item.kind === "minutes"),
        okr: items.filter((item) => item.kind === "okr"),
        forms: items.filter((item) => item.kind === "form"),
        notices: items.filter((item) => item.kind === "notice"),
      });
      return;
    }
    if (step === "scan-message") {
      const tenant = this.#tenant(job);
      const found = asItems(payload.items).find((item) => item.kind === "message" && item.id === job.data.messageId && asString(item.tenant, tenant) === tenant);
      if (!found) {
        this.#fail(job, 404, "메시지를 찾지 못했습니다.");
        return;
      }
      this.#mutateMessage(job, found);
      return;
    }
    if (step === "snapshot-load") {
      if (!payload.item) {
        this.#fail(job, 404, "문서를 찾지 못했습니다.");
        return;
      }
      const doc = payload.item as DatabaseItem;
      const id = newId("v");
      const createdAt = nowIso();
      const version: DatabaseItem = {
        PK: pk.doc(asString(doc.id)),
        SK: sk.version(createdAt, id),
        kind: "version",
        id,
        docId: asString(doc.id),
        title: asString(doc.title),
        tree: (doc.tree as DatabaseItem) ?? {},
        createdAt,
        authorId: job.session?.userId ?? "",
        tenant: this.#tenant(job),
      };
      this.#put(job, version, { version });
      return;
    }
    if (step === "event-list") {
      const userId = job.session?.userId ?? "";
      this.#ok(job, { events: asItems(payload.items).filter((item) => canSeeEvent(item, userId)).map(stripPrivate) });
      return;
    }
    if (step === "event-get") {
      if (!payload.item) {
        this.#fail(job, 404, "일정을 찾지 못했습니다.");
        return;
      }
      const event = payload.item as DatabaseItem;
      if (!canSeeEvent(event, job.session?.userId ?? "")) {
        this.#fail(job, 403, "이 일정을 볼 권한이 없습니다.");
        return;
      }
      this.#ok(job, { event: stripPrivate(event) });
      return;
    }
    if (step === "event-patch-load") {
      if (!payload.item) {
        this.#fail(job, 404, "일정을 찾지 못했습니다.");
        return;
      }
      const current = payload.item as DatabaseItem;
      if (!canEditEvent(current, job.session?.userId ?? "")) {
        this.#fail(job, 403, "이 일정을 수정할 권한이 없습니다.");
        return;
      }
      const next = mergeEvent(current, asRecord(job.data.patch), job.session?.userId ?? "");
      this.#put(job, next, { event: next });
      return;
    }
    if (step === "event-delete-load") {
      if (!payload.item) {
        this.#fail(job, 404, "일정을 찾지 못했습니다.");
        return;
      }
      const current = payload.item as DatabaseItem;
      if (!canEditEvent(current, job.session?.userId ?? "")) {
        this.#fail(job, 403, "이 일정을 삭제할 권한이 없습니다.");
        return;
      }
      job.data.result = { ok: true };
      this.send(this.database, "delete", {
        table: this.table,
        key: { PK: pk.tenant(this.#tenant(job)), SK: sk.event(asString(current.id)) },
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "put-ok" }),
      });
      return;
    }
    if (step === "rsvp-load") {
      if (!payload.item) {
        this.#fail(job, 404, "일정을 찾지 못했습니다.");
        return;
      }
      const event = payload.item as DatabaseItem;
      if (!canSeeEvent(event, job.session?.userId ?? "")) {
        this.#fail(job, 403, "이 일정에 응답할 권한이 없습니다.");
        return;
      }
      const rsvp = { ...asRecord(event.rsvp), [job.session?.userId ?? ""]: normalizeRsvp(asString(job.data.rsvp, "accepted")) };
      event.rsvp = rsvp as DatabaseItem;
      this.#put(job, event, { event });
      return;
    }
    if (step === "calendar-patch-load") {
      if (!payload.item) {
        this.#fail(job, 404, "캘린더를 찾지 못했습니다.");
        return;
      }
      const next = { ...(payload.item as DatabaseItem), ...asRecord(job.data.patch) } as DatabaseItem;
      next.searchTitle = asString(next.name, asString(next.id));
      next.searchBody = asString(next.name);
      this.#put(job, next, { calendar: next });
      return;
    }
    if (step === "upload-stored") {
      this.#put(job, job.data.node as DatabaseItem, { node: job.data.node });
      return;
    }
    if (step === "search-done") {
      const hits = Array.isArray(payload.items) ? payload.items : [];
      this.#ok(job, {
        results: hits.map((hit) => {
          const item = asRecord(hit);
          return {
            kind: asString(item.kind),
            id: asString(item.id, asString(item.SK)),
            title: asString(item.title),
            body: asString(item.body),
          };
        }),
      });
      return;
    }
    if (step === "put-ok") {
      this.#ok(job, job.data.result ?? { ok: true });
      return;
    }
    if (step === "get-one") {
      if (!payload.item) {
        this.#fail(job, 404, "대상을 찾지 못했습니다.");
        return;
      }
      const key = asString(job.data.oneKey, "item");
      this.#ok(job, { [key]: stripPrivate(asRecord(payload.item) as DatabaseItem) });
      return;
    }
    if (step === "messages") {
      const tenant = this.#tenant(job);
      const items = asItems(payload.items).filter((item) => asString(item.kind) === "message" && !item.deleted && asString(item.tenant, tenant) === tenant);
      this.#ok(job, { messages: items });
      return;
    }
    if (step === "load-message") {
      const found = asItems(job.data.messages).find((item) => asString(item.id) === asString(job.data.messageId));
      if (!found && !payload.item) {
        this.#fail(job, 404, "메시지를 찾지 못했습니다.");
        return;
      }
      const message = (payload.item as DatabaseItem | undefined) ?? found;
      if (!message) {
        this.#fail(job, 404, "메시지를 찾지 못했습니다.");
        return;
      }
      this.#mutateMessage(job, message);
      return;
    }
    if (step === "channel-messages") {
      job.data.messages = asItems(payload.items);
      const found = asItems(payload.items).find((item) => asString(item.id) === asString(job.data.messageId));
      if (!found) {
        this.#fail(job, 404, "메시지를 찾지 못했습니다.");
        return;
      }
      this.#mutateMessage(job, found);
      return;
    }
    if (step === "doc") {
      if (!payload.item) {
        this.#fail(job, 404, "문서를 찾지 못했습니다.");
        return;
      }
      job.data.doc = payload.item;
      this.send(this.database, "query", {
        table: this.table,
        partition: pk.doc(asString(job.data.docId)),
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "doc-parts" }),
      });
      return;
    }
    if (step === "doc-parts") {
      const parts = asItems(payload.items);
      this.#ok(job, {
        doc: job.data.doc,
        comments: parts.filter((item) => asString(item.kind) === "comment"),
        versions: parts.filter((item) => asString(item.kind) === "version"),
      });
      return;
    }
    if (step === "wiki-pages") {
      this.#ok(job, { pages: asItems(payload.items).filter((item) => asString(item.kind) === "wiki-page") });
      return;
    }
    if (step === "base-tables") {
      this.#ok(job, { tables: asItems(payload.items).filter((item) => asString(item.kind) === "base-table") });
      return;
    }
    if (step === "records") {
      this.#ok(job, { records: asItems(payload.items).filter((item) => asString(item.kind) === "base-record") });
      return;
    }
    if (step === "drive") {
      this.#ok(job, { nodes: asItems(payload.items).filter((item) => asString(item.kind) === "drive") });
      return;
    }
    if (step === "drive-get") {
      if (!payload.item) {
        this.#fail(job, 404, "파일을 찾지 못했습니다.");
        return;
      }
      job.data.node = payload.item;
      const action = asString(job.data.driveAction);
      if (action === "download") {
        const key = asString((payload.item as DatabaseItem).storageKey);
        if (this.presignUploads) {
          this.send(this.storage, "presign", {
            key,
            method: "GET",
            expiresIn: 300,
            reply: this.replyTo("onJob", { jobId: job.req.id, step: "presign" }),
          });
          return;
        }
        this.send(this.storage, "read", { keys: [key], reply: this.replyTo("onJob", { jobId: job.req.id, step: "drive-read" }) });
        return;
      }
      this.#applyDrivePatch(job, payload.item as DatabaseItem);
      return;
    }
    if (step === "presign") {
      if (payload.error || !payload.url) {
        const node = asRecord(job.data.node);
        this.send(this.storage, "read", {
          keys: [asString(node.storageKey)],
          reply: this.replyTo("onJob", { jobId: job.req.id, step: "drive-read" }),
        });
        return;
      }
      this.#ok(job, { url: payload.url, node: job.data.node });
      return;
    }
    if (step === "drive-read") {
      const node = asRecord(job.data.node);
      const key = asString(node.storageKey);
      const raw = payload.entries;
      let text = "";
      if (Array.isArray(raw)) {
        const hit = raw.map((entry) => asRecord(entry)).find((entry) => asString(entry.key) === key);
        text = asString(hit?.text);
      } else {
        text = asString(asRecord(raw)[key]);
      }
      this.#ok(job, { node, text, name: asString(node.name) });
      return;
    }
    if (step === "approval") {
      if (!payload.item) {
        this.#fail(job, 404, "결재 문서를 찾지 못했습니다.");
        return;
      }
      this.#ok(job, { approval: payload.item });
      return;
    }
    if (step === "approval-act") {
      if (!payload.item) {
        this.#fail(job, 404, "결재 문서를 찾지 못했습니다.");
        return;
      }
      this.#applyApproval(job, payload.item as DatabaseItem);
      return;
    }
    if (step === "load-then-put") {
      if (!payload.item) {
        this.#fail(job, 404, "대상을 찾지 못했습니다.");
        return;
      }
      const next = { ...(payload.item as DatabaseItem), ...asRecord(job.data.patch) } as DatabaseItem;
      this.#put(job, next, job.data.result ?? { item: next });
      return;
    }
    this.#fail(job, 500, `처리 단계가 없습니다: ${step}`);
  }

  #getMe(job: Job): void {
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.user(job.session?.userId ?? "") },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "me" }),
    });
  }

  #bootstrap(job: Job): void {
    this.send(this.database, "scan", {
      table: this.table,
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "bootstrap" }),
    });
    job.data.listKey = "bootstrap";
  }

  #searchAll(job: Job): void {
    this.send(this.database, "scan", {
      table: this.table,
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "scan-search" }),
    });
  }

  #listKind(job: Job, prefix: string, listKey: string): void {
    job.data.listKey = listKey;
    if (listKey === "bootstrap") return;
    this.send(this.database, "query", {
      table: this.table,
      partition: pk.tenant(this.#tenant(job)),
      sort: prefix,
      sortOp: "begins_with",
      reply: this.replyTo("onJob", { jobId: job.req.id, step: listKey === "bootstrap" ? "bootstrap" : "list" }),
    });
  }

  #createChannel(job: Job): void {
    const body = parseBody(job.req.body);
    const id = newId("c");
    const memberIds = Array.isArray(body.memberIds) ? body.memberIds.map(String) : [job.session?.userId ?? ""];
    if (job.session?.userId && !memberIds.includes(job.session.userId)) memberIds.push(job.session.userId);
    const channel: DatabaseItem = {
      PK: pk.tenant(this.#tenant(job)),
      SK: sk.channel(id),
      kind: "channel",
      id,
      name: asString(body.name, "새 채널"),
      type: asString(body.type, "group"),
      topic: asString(body.topic),
      memberIds,
      tenant: this.#tenant(job),
      searchTitle: asString(body.name, "새 채널"),
      searchBody: asString(body.topic),
    };
    const puts: DatabaseItem[] = [channel];
    for (const userId of memberIds) {
      puts.push({ PK: pk.channel(id), SK: sk.member(userId), kind: "member", channelId: id, userId, tenant: this.#tenant(job) });
    }
    job.data.result = { channel };
    this.send(this.database, "batchWrite", { table: this.table, puts, reply: this.replyTo("onJob", { jobId: job.req.id, step: "put-ok" }) });
  }

  #listMessages(job: Job, channelId: string): void {
    this.send(this.database, "query", {
      table: this.table,
      partition: pk.channel(channelId),
      sort: "MSG#",
      sortOp: "begins_with",
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "messages" }),
    });
  }

  #sendMessage(job: Job, channelId: string): void {
    const body = parseBody(job.req.body);
    const id = newId("m");
    const createdAt = nowIso();
    const text = asString(body.text).trim();
    if (!text) {
      this.#fail(job, 400, "메시지를 입력하세요.");
      return;
    }
    const message: DatabaseItem = {
      PK: pk.channel(channelId),
      SK: sk.message(createdAt, id),
      kind: "message",
      id,
      channelId,
      authorId: job.session?.userId ?? "",
      text,
      threadId: asString(body.threadId),
      createdAt,
      edited: false,
      deleted: false,
      reactions: {},
      pinned: false,
      urgent: asBoolean(body.urgent),
      attachments: Array.isArray(body.attachments) ? (body.attachments as DatabaseItem[]) : [],
      tenant: this.#tenant(job),
      searchTitle: text.slice(0, 40),
      searchBody: text,
    };
    job.data.result = { message };
    this.#put(job, message, { message });
  }

  #editMessage(job: Job, messageId: string): void {
    job.data.messageId = messageId;
    job.data.messageAction = "edit";
    this.#findMessage(job, messageId);
  }

  #deleteMessage(job: Job, messageId: string): void {
    job.data.messageId = messageId;
    job.data.messageAction = "delete";
    this.#findMessage(job, messageId);
  }

  #react(job: Job, messageId: string): void {
    job.data.messageId = messageId;
    job.data.messageAction = "react";
    this.#findMessage(job, messageId);
  }

  #flagMessage(job: Job, messageId: string, flag: "pinned" | "urgent"): void {
    job.data.messageId = messageId;
    job.data.messageAction = flag;
    this.#findMessage(job, messageId);
  }

  #messageToTask(job: Job, messageId: string): void {
    job.data.messageId = messageId;
    job.data.messageAction = "task";
    this.#findMessage(job, messageId);
  }

  #findMessage(job: Job, messageId: string): void {
    const body = parseBody(job.req.body);
    const channelId = asString(body.channelId, job.req.query.channelId ?? "");
    if (!channelId) {
      this.send(this.database, "scan", {
        table: this.table,
        reply: this.replyTo("onJob", { jobId: job.req.id, step: "scan-message" }),
      });
      job.data.messageId = messageId;
      return;
    }
    this.send(this.database, "query", {
      table: this.table,
      partition: pk.channel(channelId),
      sort: "MSG#",
      sortOp: "begins_with",
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "channel-messages" }),
    });
  }

  #mutateMessage(job: Job, message: DatabaseItem): void {
    const action = asString(job.data.messageAction);
    const body = parseBody(job.req.body);
    if (action === "edit") {
      message.text = asString(body.text, asString(message.text));
      message.edited = true;
      message.searchTitle = asString(message.text).slice(0, 40);
      message.searchBody = asString(message.text);
      this.#put(job, message, { message });
      return;
    }
    if (action === "delete") {
      message.deleted = true;
      message.text = "";
      this.#put(job, message, { ok: true });
      return;
    }
    if (action === "react") {
      const emoji = asString(body.emoji, "👍");
      const reactions = asRecord(message.reactions);
      const list = Array.isArray(reactions[emoji]) ? (reactions[emoji] as string[]) : [];
      const userId = job.session?.userId ?? "";
      reactions[emoji] = list.includes(userId) ? list.filter((id) => id !== userId) : [...list, userId];
      message.reactions = reactions as DatabaseItem;
      this.#put(job, message, { message });
      return;
    }
    if (action === "pinned" || action === "urgent") {
      message[action] = !message[action];
      this.#put(job, message, { message });
      return;
    }
    if (action === "task") {
      const id = newId("t");
      const task: DatabaseItem = {
        PK: pk.tenant(this.#tenant(job)),
        SK: sk.task(id),
        kind: "task",
        id,
        listId: "inbox",
        title: asString(message.text).slice(0, 80) || "메시지에서 만든 할 일",
        status: "todo",
        assigneeId: job.session?.userId ?? "",
        due: "",
        priority: message.urgent ? "high" : "medium",
        parentId: "",
        description: asString(message.text),
        tenant: this.#tenant(job),
        searchTitle: asString(message.text).slice(0, 80),
        searchBody: asString(message.text),
      };
      this.#put(job, task, { task });
    }
  }

  #markRead(job: Job, channelId: string): void {
    const item: DatabaseItem = {
      PK: pk.user(job.session?.userId ?? ""),
      SK: sk.read(channelId),
      kind: "read",
      channelId,
      userId: job.session?.userId ?? "",
      at: nowIso(),
      tenant: this.#tenant(job),
    };
    this.#put(job, item, { ok: true });
  }

  #createDoc(job: Job): void {
    const body = parseBody(job.req.body);
    const id = newId("doc");
    const title = asString(body.title, "제목 없는 문서");
    const tree = (body.tree as DatabaseItem) ?? emptyDoc(title);
    const doc: DatabaseItem = {
      PK: pk.tenant(this.#tenant(job)),
      SK: sk.doc(id),
      kind: "doc",
      id,
      title,
      ownerId: job.session?.userId ?? "",
      updatedAt: nowIso(),
      tree,
      wikiSpaceId: asString(body.wikiSpaceId),
      parentId: asString(body.parentId),
      tenant: this.#tenant(job),
      searchTitle: title,
      searchBody: title,
    };
    this.#put(job, doc, { doc });
  }

  #getDoc(job: Job, docId: string): void {
    job.data.docId = docId;
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.doc(docId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "doc" }),
    });
  }

  #saveDoc(job: Job, docId: string): void {
    const body = parseBody(job.req.body);
    job.data.docId = docId;
    job.data.patch = {
      title: asString(body.title),
      tree: body.tree ?? emptyDoc(asString(body.title, "문서")),
      updatedAt: nowIso(),
      searchTitle: asString(body.title),
    };
    if (!asString(body.title)) delete (job.data.patch as Record<string, unknown>).title;
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.doc(docId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "load-then-put" }),
    });
    job.data.result = { ok: true };
  }

  #listDocPart(job: Job, docId: string, prefix: string, key: string): void {
    job.data.listKey = key;
    this.send(this.database, "query", {
      table: this.table,
      partition: pk.doc(docId),
      sort: prefix,
      sortOp: "begins_with",
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "list" }),
    });
  }

  #addComment(job: Job, docId: string): void {
    const body = parseBody(job.req.body);
    const id = newId("cm");
    const comment: DatabaseItem = {
      PK: pk.doc(docId),
      SK: sk.comment(id),
      kind: "comment",
      id,
      docId,
      authorId: job.session?.userId ?? "",
      text: asString(body.text),
      createdAt: nowIso(),
      tenant: this.#tenant(job),
    };
    this.#put(job, comment, { comment });
  }

  #snapshotDoc(job: Job, docId: string): void {
    job.data.docId = docId;
    job.data.messageAction = "snapshot";
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.doc(docId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "snapshot-load" }),
    });
  }

  #wikiPages(job: Job, spaceId: string): void {
    this.send(this.database, "query", {
      table: this.table,
      partition: pk.wiki(spaceId),
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "wiki-pages" }),
    });
  }

  #baseTables(job: Job, baseId: string): void {
    this.send(this.database, "query", {
      table: this.table,
      partition: pk.base(baseId),
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "base-tables" }),
    });
  }

  #listRecords(job: Job, tableId: string): void {
    this.send(this.database, "query", {
      table: this.table,
      partition: pk.table(tableId),
      sort: "REC#",
      sortOp: "begins_with",
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "records" }),
    });
  }

  #createRecord(job: Job, tableId: string): void {
    const body = parseBody(job.req.body);
    const id = newId("rec");
    const values = asRecord(body.values);
    const record: DatabaseItem = {
      PK: pk.table(tableId),
      SK: sk.record(id),
      kind: "base-record",
      id,
      tableId,
      values: values as DatabaseItem,
      tenant: this.#tenant(job),
      searchTitle: asString(values["f-name"], id),
      searchBody: JSON.stringify(values),
    };
    this.#put(job, record, { record });
  }

  #patchRecord(job: Job, recordId: string): void {
    const body = parseBody(job.req.body);
    const tableId = asString(body.tableId, job.req.query.tableId ?? "tbl-accounts");
    job.data.patch = { values: asRecord(body.values) };
    job.data.result = { ok: true };
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.table(tableId), SK: sk.record(recordId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "load-then-put" }),
    });
  }

  #listEvents(job: Job): void {
    this.send(this.database, "query", {
      table: this.table,
      partition: pk.tenant(this.#tenant(job)),
      sort: "EVENT#",
      sortOp: "begins_with",
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "event-list" }),
    });
  }

  #getEvent(job: Job, eventId: string): void {
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.event(eventId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "event-get" }),
    });
  }

  #createEvent(job: Job): void {
    const body = parseBody(job.req.body);
    const id = newId("ev");
    const event = mergeEvent({
      PK: pk.tenant(this.#tenant(job)),
      SK: sk.event(id),
      kind: "event",
      id,
      ownerId: job.session?.userId ?? "",
      tenant: this.#tenant(job),
      rsvp: { [job.session?.userId ?? ""]: "accepted" },
      ...gsiSearch("event", id),
    }, body, job.session?.userId ?? "");
    this.#put(job, event, { event });
  }

  #patchEvent(job: Job, eventId: string): void {
    job.data.patch = parseBody(job.req.body);
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.event(eventId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "event-patch-load" }),
    });
  }

  #deleteEvent(job: Job, eventId: string): void {
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.event(eventId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "event-delete-load" }),
    });
  }

  #createCalendar(job: Job): void {
    const body = parseBody(job.req.body);
    const id = asString(body.id, newId("cal"));
    const calendar: DatabaseItem = {
      PK: pk.tenant(this.#tenant(job)),
      SK: sk.calendar(id),
      kind: "calendar",
      id,
      name: asString(body.name, "새 캘린더"),
      color: asString(body.color, "#3370ff"),
      ownerId: job.session?.userId ?? "",
      visible: body.visible !== false,
      tenant: this.#tenant(job),
      ...gsiSearch("calendar", id),
      searchTitle: asString(body.name, "새 캘린더"),
      searchBody: asString(body.name, "새 캘린더"),
    };
    this.#put(job, calendar, { calendar });
  }

  #patchCalendar(job: Job, calendarId: string): void {
    const body = parseBody(job.req.body);
    const patch: Record<string, unknown> = {};
    if (typeof body.name === "string") patch.name = body.name;
    if (typeof body.color === "string") patch.color = body.color;
    if (typeof body.visible === "boolean") patch.visible = body.visible;
    job.data.patch = patch;
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.calendar(calendarId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "calendar-patch-load" }),
    });
  }

  #deletePrefixed(job: Job, prefix: string, id: string): void {
    this.send(this.database, "delete", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: `${prefix}${id}` },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "put-ok" }),
    });
    job.data.result = { ok: true };
  }

  #rsvp(job: Job, eventId: string): void {
    job.data.eventId = eventId;
    job.data.rsvp = asString(parseBody(job.req.body).status, "accepted");
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.event(eventId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "rsvp-load" }),
    });
  }

  #createTask(job: Job): void {
    const body = parseBody(job.req.body);
    const id = newId("t");
    const task: DatabaseItem = {
      PK: pk.tenant(this.#tenant(job)),
      SK: sk.task(id),
      kind: "task",
      id,
      listId: asString(body.listId, "inbox"),
      title: asString(body.title, "새 할 일"),
      status: asString(body.status, "todo"),
      assigneeId: asString(body.assigneeId, job.session?.userId ?? ""),
      due: asString(body.due),
      priority: asString(body.priority, "medium"),
      parentId: asString(body.parentId),
      description: asString(body.description),
      tenant: this.#tenant(job),
      searchTitle: asString(body.title, "새 할 일"),
      searchBody: asString(body.description),
    };
    this.#put(job, task, { task });
  }

  #patchTask(job: Job, taskId: string): void {
    job.data.patch = parseBody(job.req.body);
    job.data.result = { ok: true };
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.task(taskId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "load-then-put" }),
    });
  }

  #listDrive(job: Job): void {
    this.send(this.database, "query", {
      table: this.table,
      partition: pk.drive(this.#tenant(job)),
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "drive" }),
    });
  }

  #createFolder(job: Job): void {
    const body = parseBody(job.req.body);
    const id = newId("n");
    const node: DatabaseItem = {
      PK: pk.drive(this.#tenant(job)),
      SK: sk.node(id),
      kind: "drive",
      id,
      parentId: asString(body.parentId, "n-root"),
      name: asString(body.name, "새 폴더"),
      type: "folder",
      mime: "",
      size: 0,
      starred: false,
      trashed: false,
      ownerId: job.session?.userId ?? "",
      shareToken: "",
      tenant: this.#tenant(job),
      searchTitle: asString(body.name, "새 폴더"),
      searchBody: asString(body.name),
    };
    this.#put(job, node, { node });
  }

  #uploadFile(job: Job): void {
    const body = parseBody(job.req.body);
    const id = newId("n");
    const name = asString(body.name, "파일.txt");
    const text = asString(body.text, asString(body.content));
    const key = storageKey(id);
    const node: DatabaseItem = {
      PK: pk.drive(this.#tenant(job)),
      SK: sk.node(id),
      kind: "drive",
      id,
      parentId: asString(body.parentId, "n-root"),
      name,
      type: "file",
      mime: asString(body.mime, "text/plain"),
      size: text.length,
      starred: false,
      trashed: false,
      ownerId: job.session?.userId ?? "",
      storageKey: key,
      shareToken: `share-${id}`,
      tenant: this.#tenant(job),
      searchTitle: name,
      searchBody: name,
    };
    job.data.node = node;
    this.send(this.storage, "write", { key, text, reply: this.replyTo("onJob", { jobId: job.req.id, step: "upload-stored" }) });
  }

  #patchDrive(job: Job, nodeId: string): void {
    job.data.patch = parseBody(job.req.body);
    job.data.result = { ok: true };
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.drive(this.#tenant(job)), SK: sk.node(nodeId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "load-then-put" }),
    });
  }

  #downloadDrive(job: Job, nodeId: string): void {
    job.data.driveAction = "download";
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.drive(this.#tenant(job)), SK: sk.node(nodeId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "drive-get" }),
    });
  }

  #starDrive(job: Job, nodeId: string): void {
    job.data.driveAction = "star";
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.drive(this.#tenant(job)), SK: sk.node(nodeId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "drive-get" }),
    });
  }

  #trashDrive(job: Job, nodeId: string, trashed: boolean): void {
    job.data.driveAction = trashed ? "trash" : "restore";
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.drive(this.#tenant(job)), SK: sk.node(nodeId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "drive-get" }),
    });
  }

  #applyDrivePatch(job: Job, node: DatabaseItem): void {
    const action = asString(job.data.driveAction);
    if (action === "star") node.starred = !node.starred;
    if (action === "trash") node.trashed = true;
    if (action === "restore") node.trashed = false;
    this.#put(job, node, { node });
  }

  #createApproval(job: Job): void {
    const body = parseBody(job.req.body);
    const id = newId("ap");
    const template = asString(body.template, "일반 품의");
    const approval: DatabaseItem = {
      PK: pk.tenant(this.#tenant(job)),
      SK: sk.approval(id),
      kind: "approval",
      id,
      template,
      title: asString(body.title, template),
      requesterId: job.session?.userId ?? "",
      status: "pending",
      body: asString(body.body),
      currentStep: 0,
      steps: [{ role: "manager", userId: asString(body.approverId, "u-jimin"), status: "pending", comment: "" }],
      trail: [{ at: nowIso(), userId: job.session?.userId ?? "", action: "submit", comment: asString(body.body) }],
      createdAt: nowIso(),
      tenant: this.#tenant(job),
      searchTitle: asString(body.title, template),
      searchBody: asString(body.body),
    };
    this.#put(job, approval, { approval });
  }

  #getPrefixed(job: Job, prefix: string, id: string, key: string): void {
    job.data.oneKey = key;
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: `${prefix}${id}` },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: key === "approval" ? "approval" : "get-one" }),
    });
  }

  #actApproval(job: Job, approvalId: string, action: string): void {
    job.data.approvalAction = action;
    this.send(this.database, "get", {
      table: this.table,
      key: { PK: pk.tenant(this.#tenant(job)), SK: sk.approval(approvalId) },
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "approval-act" }),
    });
  }

  #applyApproval(job: Job, approval: DatabaseItem): void {
    const action = asString(job.data.approvalAction);
    const comment = asString(parseBody(job.req.body).comment);
    const steps = Array.isArray(approval.steps) ? (approval.steps as DatabaseItem[]) : [];
    const index = asNumber(approval.currentStep);
    const step = steps[index];
    const trail = Array.isArray(approval.trail) ? [...(approval.trail as DatabaseItem[])] : [];
    trail.push({ at: nowIso(), userId: job.session?.userId ?? "", action, comment });
    approval.trail = trail;
    if (action === "comment") {
      this.#put(job, approval, { approval });
      return;
    }
    if (step) {
      step.status = action === "approve" ? "approved" : "rejected";
      step.comment = comment;
    }
    if (action === "reject") {
      approval.status = "rejected";
    } else if (index + 1 < steps.length) {
      approval.currentStep = index + 1;
      const next = steps[index + 1];
      if (next) next.status = "pending";
    } else {
      approval.status = "approved";
    }
    this.#put(job, approval, { approval });
  }

  #put(job: Job, item: DatabaseItem, result: unknown): void {
    job.data.result = result;
    this.send(this.database, "put", {
      table: this.table,
      item,
      reply: this.replyTo("onJob", { jobId: job.req.id, step: "put-ok" }),
    });
  }

  #tenant(job: Job): string {
    return job.session?.tenant || asString(job.data.tenant, this.tenant);
  }

  #ok(job: Job, body: unknown, status = 200): void {
    this.#jobs.delete(job.req.id);
    this.#answer(job.req.sender, job.req.id, status, body);
  }

  #fail(job: Job, status: number, error: string): void {
    this.#jobs.delete(job.req.id);
    this.#answer(job.req.sender, job.req.id, status, { error });
  }

  #answer(_sender: string, id: string, status: number, body: unknown, headers: Record<string, string> = {}): void {
    this.send(this.server, "respond", { id, status, headers, body });
  }
}

function asItems(value: unknown): DatabaseItem[] {
  return Array.isArray(value) ? (value as DatabaseItem[]) : [];
}

function otpStatus(error: string): number {
  if (/Wait|cooldown/i.test(error)) return 429;
  if (/Too many/i.test(error)) return 429;
  if (/expired/i.test(error)) return 401;
  if (/does not match/i.test(error)) return 401;
  if (/not valid|6-digit/i.test(error)) return 400;
  if (/No code|pending/i.test(error)) return 400;
  return 400;
}

function otpMessage(error: string): string {
  if (/Wait|cooldown/i.test(error)) return "잠시 후 다시 인증 코드를 요청해 주세요.";
  if (/Too many/i.test(error)) return "시도 횟수를 초과했습니다. 인증 코드를 다시 요청해 주세요.";
  if (/expired/i.test(error)) return "인증 코드가 만료되었습니다. 다시 요청해 주세요.";
  if (/does not match/i.test(error)) return "인증 코드가 올바르지 않습니다.";
  if (/not valid/i.test(error)) return "올바른 이메일을 입력하세요.";
  if (/6-digit/i.test(error)) return "6자리 인증 코드를 입력하세요.";
  if (/No code|pending/i.test(error)) return "먼저 인증 코드를 요청해 주세요.";
  return "인증을 완료하지 못했습니다.";
}

function publicUser(user: Record<string, unknown>): Record<string, unknown> {
  const { passwordHash: _, ...rest } = user;
  return rest;
}

function stripPrivate(item: DatabaseItem): DatabaseItem {
  if (item.kind === "user") {
    const { passwordHash: _, ...rest } = item;
    return rest;
  }
  return item;
}

function attendeesOf(event: DatabaseItem): string[] {
  return Array.isArray(event.attendees) ? event.attendees.map(String) : [];
}

function calendarIdOf(event: DatabaseItem): string {
  return asString(event.calendarId, asString(event.calendar, "personal"));
}

function canSeeEvent(event: DatabaseItem, userId: string): boolean {
  const calendarId = calendarIdOf(event);
  const visibility = asString(event.visibility, "default");
  if (asString(event.ownerId) === userId) return true;
  if (attendeesOf(event).includes(userId)) return true;
  if (calendarId === "personal" || visibility === "private") return false;
  return true;
}

function canEditEvent(event: DatabaseItem, userId: string): boolean {
  return asString(event.ownerId) === userId;
}

function normalizeRsvp(status: string): string {
  if (status === "yes" || status === "accepted" || status === "수락") return "accepted";
  if (status === "maybe" || status === "tentative" || status === "미정") return "tentative";
  if (status === "no" || status === "declined" || status === "거절") return "declined";
  return status || "accepted";
}

function mergeEvent(current: DatabaseItem, body: Record<string, unknown>, userId: string): DatabaseItem {
  const title = asString(body.title, asString(current.title, "새 일정"));
  const calendarId = asString(body.calendarId, asString(body.calendar, calendarIdOf(current)));
  const attendees = Array.isArray(body.attendees) ? body.attendees.map(String) : attendeesOf(current).length ? attendeesOf(current) : [userId];
  const location = asString(body.location, asString(current.location));
  const description = asString(body.description, asString(current.description));
  const next: DatabaseItem = {
    ...current,
    title,
    start: asString(body.start, asString(current.start, nowIso())),
    end: asString(body.end, asString(current.end, nowIso())),
    allDay: typeof body.allDay === "boolean" ? body.allDay : asBoolean(current.allDay),
    calendar: calendarId,
    calendarId,
    color: asString(body.color, asString(current.color)),
    recurrence: (body.recurrence !== undefined ? body.recurrence : (current.recurrence ?? "")) as DatabaseItem["recurrence"],
    recurrenceUntil: asString(body.recurrenceUntil, asString(current.recurrenceUntil)),
    reminder: typeof body.reminder === "number" ? body.reminder : asNumber(current.reminder, 10),
    location,
    videoLink: asString(body.videoLink, asString(current.videoLink)),
    attendees,
    busy: asString(body.busy, asString(current.busy, "busy")),
    visibility: asString(body.visibility, asString(current.visibility, "default")),
    description,
    searchTitle: title,
    searchBody: `${title} ${location} ${description}`,
    ...gsiSearch("event", asString(current.id)),
  };
  return next;
}

function emptyDoc(title: string): DatabaseItem {
  return {
    id: "root",
    type: "doc",
    children: [
      { id: "h1", type: "block", props: { style: "heading", level: 1 }, children: [{ id: "h1r", type: "run", props: { text: title } }] },
      { id: "p0", type: "block", props: { style: "paragraph" }, children: [{ id: "p0r", type: "run", props: { text: "" } }] },
    ],
  };
}

export default WokApi;
