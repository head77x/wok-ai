import { AuthSession } from "vibe-prefab/components/auth-session/index.js";
import { DatabaseDynamodb } from "vibe-prefab/components/database-dynamodb/index.js";
import { DatabaseMemory } from "vibe-prefab/components/database-memory/index.js";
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
  http?: ComponentSpec;
  database?: ComponentSpec;
  storage?: ComponentSpec;
};

const API = { thing: "api", component: "wok-api" };

/** Backend Program: HTTP + database + storage + auth-session + Wok.AI API. */
export function createWokServerProgram(options: ServerOptions): Program {
  const program = new Program(options.program);
  const secret = options.secret || process.env.AUTH_SECRET || "wok-ai-dev-secret-change-me";
  const region = options.region || process.env.AWS_REGION || "us-east-1";
  const tableName = options.tableName || process.env.TABLE_NAME || TABLE;
  const bucket = options.bucket || process.env.FILES_BUCKET || "";
  const tables = wokTables(tableName);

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
      }),
    ],
  });
  return program;
}
