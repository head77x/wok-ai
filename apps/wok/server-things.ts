import { AuthOtp } from "vibe-prefab/components/auth-otp/index.js";
import { AuthSession } from "vibe-prefab/components/auth-session/index.js";
import { DatabaseDynamodb } from "vibe-prefab/components/database-dynamodb/index.js";
import { DatabaseMemory } from "vibe-prefab/components/database-memory/index.js";
import { EmailMemory } from "vibe-prefab/components/email-memory/index.js";
import { EmailSes } from "vibe-prefab/components/email-ses/index.js";
import { HttpLambda } from "vibe-prefab/components/http-lambda/index.js";
import { HttpMemory } from "vibe-prefab/components/http-memory/index.js";
import { HttpServer } from "vibe-prefab/components/http-server/index.js";
import { StorageMemory } from "vibe-prefab/components/storage-memory/index.js";
import { StorageS3 } from "vibe-prefab/components/storage-s3/index.js";
import { TextSearch } from "vibe-prefab/components/text-search/index.js";
import { type ComponentSpec, Program, type ProgramOptions, use } from "vibe-prefab/framework/program.js";
import { WokApi } from "./components/wok-api/index.js";
import { TABLE } from "./keys.js";

export function wokTables(name = TABLE) {
  return [{ name, partitionKey: "PK", sortKey: "SK" }];
}

export const TABLES = wokTables();

export type ServerKind = "local" | "lambda" | "memory";

export type ServerOptions = {
  kind: ServerKind;
  program?: ProgramOptions;
  port?: number;
  host?: string;
  secret?: string;
  staticHtml?: string;
  tableName?: string;
  bucket?: string;
  region?: string;
  sesRegion?: string;
  sesFromEmail?: string;
  otpTtlSeconds?: number;
  otpCooldownSeconds?: number;
  http?: ComponentSpec;
  database?: ComponentSpec;
  storage?: ComponentSpec;
  email?: ComponentSpec;
};

const API = { thing: "api", component: "wok-api" };

const OTP_SUBJECT = "[Wok.AI] 인증 코드: {{code}}";
const OTP_TEXT = [
  "Wok.AI 인증 코드",
  "",
  "{{code}}",
  "",
  "이 코드는 {{minutes}}분 동안 유효합니다.",
  "본인이 요청하지 않았다면 이 메일을 무시하세요.",
].join("\n");
const OTP_HTML = [
  "<div style=\"font-family:Pretendard,'Noto Sans KR',sans-serif;background:#f5f6f7;padding:32px 16px;\">",
  "<div style=\"max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e5e6eb;border-radius:16px;padding:32px 28px;\">",
  "<p style=\"margin:0 0 8px;color:#3370ff;font-weight:750;font-size:20px;\">Wok.AI</p>",
  "<p style=\"margin:0 0 20px;color:#1f2329;font-size:16px;\">로그인 인증 코드입니다.</p>",
  "<p style=\"margin:0 0 20px;letter-spacing:0.28em;font-size:36px;font-weight:750;color:#1f2329;text-align:center;\">{{code}}</p>",
  "<p style=\"margin:0 0 8px;color:#646a73;font-size:14px;line-height:1.6;\">이 코드는 {{minutes}}분 동안 유효합니다.</p>",
  "<p style=\"margin:0;color:#646a73;font-size:14px;line-height:1.6;\">본인이 요청하지 않았다면 이 메일을 무시하세요.</p>",
  "</div></div>",
].join("");

/** Backend Program: HTTP + database + storage + email + auth-otp + auth-session + Wok.AI API. */
export function createWokServerProgram(options: ServerOptions): Program {
  const program = new Program(options.program);
  const secret = options.secret || process.env.AUTH_SECRET || "wok-ai-dev-secret-change-me";
  const region = options.region || process.env.AWS_REGION || "us-east-1";
  const sesRegion = options.sesRegion || process.env.SES_REGION || process.env.AWS_REGION || "ap-northeast-2";
  const sesFrom = options.sesFromEmail || process.env.SES_FROM_EMAIL || "Wok.AI <noreply@oxcorp.ninja>";
  const tableName = options.tableName || process.env.TABLE_NAME || TABLE;
  const bucket = options.bucket || process.env.FILES_BUCKET || "";
  const tables = wokTables(tableName);
  const cooldownSeconds = options.otpCooldownSeconds ?? 30;

  if (options.http) {
    program.addThing({ id: options.kind === "lambda" ? "lambda" : "http", components: [options.http] });
  } else if (options.kind === "lambda") {
    program.addThing({
      id: "lambda",
      components: [use("http-lambda", HttpLambda, { cors: true, onRequest: { ...API, action: "onRequest" } })],
    });
  } else if (options.kind === "memory") {
    program.addThing({
      id: "http",
      components: [use("http", HttpMemory, { onRequest: { ...API, action: "onRequest" } })],
    });
  } else {
    program.addThing({
      id: "http",
      components: [
        use("http-server", HttpServer, {
          port: options.port ?? Number(process.env.PORT || 8787),
          host: options.host ?? "127.0.0.1",
          cors: true,
          onRequest: { ...API, action: "onRequest" },
        }),
      ],
    });
  }

  if (options.database) {
    program.addThing({ id: "store", components: [options.database] });
  } else if (options.kind === "lambda") {
    program.addThing({
      id: "store",
      components: [use("database", DatabaseDynamodb, { tables, tablePrefix: "", region })],
    });
  } else {
    program.addThing({ id: "store", components: [use("database", DatabaseMemory, { tables })] });
  }

  if (options.storage) {
    program.addThing({ id: "files", components: [options.storage] });
  } else if (options.kind === "lambda") {
    program.addThing({
      id: "files",
      components: [use("storage", StorageS3, { bucket, region, prefix: "drive/", forcePathStyle: false })],
    });
  } else {
    program.addThing({ id: "files", components: [use("storage", StorageMemory)] });
  }

  if (options.email) {
    program.addThing({ id: "mail", components: [options.email] });
  } else if (options.kind === "lambda") {
    program.addThing({
      id: "mail",
      components: [use("email", EmailSes, { from: sesFrom, region: sesRegion })],
    });
  } else {
    program.addThing({
      id: "mail",
      components: [use("email", EmailMemory, { from: sesFrom })],
    });
  }

  program.addThing({
    id: "auth",
    components: [
      use("auth-session", AuthSession, {
        secret,
        issuer: "wok-ai",
        audience: "wok-ai-web",
        expiresIn: 86400,
        rolePermissions: {
          admin: ["*"],
          manager: ["approve", "write"],
          member: ["write"],
        },
      }),
    ],
  });
  program.addThing({
    id: "otp",
    components: [
      use("auth-otp", AuthOtp, {
        secret,
        table: tableName,
        partitionKey: "PK",
        sortKey: "SK",
        keyPrefix: "OTP#",
        sortValue: "CHALLENGE",
        ttlSeconds: options.otpTtlSeconds ?? 600,
        cooldownSeconds,
        subject: OTP_SUBJECT,
        textTemplate: OTP_TEXT,
        htmlTemplate: OTP_HTML,
        database: { thing: "store", component: "database" },
        email: { thing: "mail", component: "email" },
      }),
    ],
  });
  program.addThing({ id: "search", components: [use("text-search", TextSearch, { textFields: ["title", "body", "searchTitle", "searchBody"], tagField: "kind", sortField: "created" })] });

  const server =
    options.kind === "lambda"
      ? { thing: "lambda", component: "http-lambda" }
      : options.kind === "memory"
        ? { thing: "http", component: "http" }
        : { thing: "http", component: "http-server" };

  program.addThing({
    id: "api",
    components: [
      use("wok-api", WokApi, {
        server,
        serveStatic: options.kind === "local",
        staticHtml: options.staticHtml ?? "",
        presignUploads: options.kind === "lambda",
        table: tableName,
        otpCooldownSeconds: cooldownSeconds,
        devMailbox: options.kind === "local",
      }),
    ],
  });
  return program;
}
