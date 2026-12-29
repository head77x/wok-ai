import { Probe } from "vibe-prefab/framework/testing.js";
import { createWokServerProgram } from "../server-things.js";
import type { LambdaHttpEvent, LambdaHttpResponse } from "vibe-prefab/components/http-lambda/index.js";

const received: Array<{ action: string; payload: unknown }> = [];
const program = createWokServerProgram({ kind: "lambda", secret: process.env.AUTH_SECRET });
program.addThing({ id: "bridge", components: [{ key: "probe", type: Probe, props: { received } }] });

let started = false;

async function ensureStarted(): Promise<void> {
  if (started) return;
  program.tick(0);
  await program.whenIdle();
  started = true;
}

type StagedEvent = LambdaHttpEvent & { requestContext?: { stage?: string; http?: { method?: string; path?: string } } };

/**
 * API Gateway HTTP API named stages (e.g. "prod") can appear at the front of the request path.
 * Strip "/<stage>" so routes such as /api/health match.
 */
export function stripStage(event: LambdaHttpEvent): LambdaHttpEvent {
  const staged = event as StagedEvent;
  const stage = staged.requestContext?.stage;
  if (!stage || stage === "$default") return event;
  const prefix = `/${stage}`;
  const strip = (path: string | undefined): string | undefined => {
    if (path === undefined) return undefined;
    if (path === prefix) return "/";
    return path.startsWith(`${prefix}/`) ? path.slice(prefix.length) : path;
  };
  const http = staged.requestContext?.http;
  return {
    ...event,
    rawPath: strip(event.rawPath),
    path: strip(event.path),
    requestContext: staged.requestContext ? { ...staged.requestContext, http: http ? { ...http, path: strip(http.path) } : http } : event.requestContext,
  };
}

export async function handler(rawEvent: LambdaHttpEvent): Promise<LambdaHttpResponse> {
  const event = stripStage(rawEvent);
  await ensureStarted();
  received.length = 0;
  program.send({ thing: "lambda", component: "http-lambda" }, "handle", {
    event,
    reply: { to: { thing: "bridge", component: "probe" }, action: "done" },
  });
  await program.whenIdle();
  const answer = received.find((item) => item.action === "done")?.payload as LambdaHttpResponse | undefined;
  return answer ?? { statusCode: 500, headers: { "content-type": "application/json" }, body: JSON.stringify({ error: "empty response" }), isBase64Encoded: false };
}
