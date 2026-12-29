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

export async function handler(event: LambdaHttpEvent): Promise<LambdaHttpResponse> {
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
