/** Single-table keys for the Wok.AI DynamoDB / memory database. */

export const TABLE = "main";
export const TENANT = "hanbit";
export const GLOBAL = "GLOBAL";

export const pk = {
  tenant: (tenant = TENANT) => `TENANT#${tenant}`,
  global: () => GLOBAL,
  channel: (id: string) => `CHANNEL#${id}`,
  doc: (id: string) => `DOC#${id}`,
  wiki: (id: string) => `WIKI#${id}`,
  base: (id: string) => `BASE#${id}`,
  table: (id: string) => `TABLE#${id}`,
  drive: (tenant = TENANT) => `DRIVE#${tenant}`,
  user: (id: string) => `USER#${id}`,
  approval: (id: string) => `APPROVAL#${id}`,
};

export const sk = {
  meta: "META",
  workspace: "WORKSPACE#META",
  email: (email: string) => `EMAIL#${email.trim().toLowerCase()}`,
  user: (id: string) => `USER#${id}`,
  dept: (id: string) => `DEPT#${id}`,
  channel: (id: string) => `CHANNEL#${id}`,
  member: (userId: string) => `MEMBER#${userId}`,
  message: (createdAt: string, id: string) => `MSG#${createdAt}#${id}`,
  doc: (id: string) => `DOC#${id}`,
  comment: (id: string) => `COMMENT#${id}`,
  version: (createdAt: string, id: string) => `VER#${createdAt}#${id}`,
  wiki: (id: string) => `SPACE#${id}`,
  page: (id: string) => `PAGE#${id}`,
  base: (id: string) => `BASE#${id}`,
  table: (id: string) => `TABLE#${id}`,
  record: (id: string) => `REC#${id}`,
  event: (id: string) => `EVENT#${id}`,
  calendar: (id: string) => `CAL#${id}`,
  task: (id: string) => `TASK#${id}`,
  node: (id: string) => `NODE#${id}`,
  approval: (id: string) => `APPROVAL#${id}`,
  mail: (id: string) => `MAIL#${id}`,
  minutes: (id: string) => `MINUTES#${id}`,
  okr: (id: string) => `OKR#${id}`,
  form: (id: string) => `FORM#${id}`,
  notice: (id: string) => `NOTICE#${id}`,
  read: (channelId: string) => `READ#${channelId}`,
  star: (nodeId: string) => `STAR#${nodeId}`,
};

export function gsiUser(userId: string, kind: string, id: string): { GSI1PK: string; GSI1SK: string } {
  return { GSI1PK: `USER#${userId}`, GSI1SK: `${kind}#${id}` };
}

export function gsiSearch(kind: string, id: string): { GSI2PK: string; GSI2SK: string } {
  return { GSI2PK: "SEARCH", GSI2SK: `${kind}#${id}` };
}

export function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function parseBody(body: string): Record<string, unknown> {
  if (!body) return {};
  try {
    return asRecord(JSON.parse(body));
  } catch {
    return {};
  }
}

export function bearer(headers: Record<string, string>): string {
  const raw = headers.authorization ?? headers.Authorization ?? "";
  return raw.toLowerCase().startsWith("bearer ") ? raw.slice(7).trim() : "";
}

export function storageKey(id: string): string {
  return `file-${id.replace(/[^A-Za-z0-9._-]/g, "-")}`;
}
