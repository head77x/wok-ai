import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createWokServerProgram } from "../server-things.js";

const here = dirname(fileURLToPath(import.meta.url));
const htmlPath = join(here, "../dist/wok.html");

let staticHtml = "";
try {
  staticHtml = await readFile(htmlPath, "utf8");
} catch {
  staticHtml = "<!doctype html><html lang=\"ko\"><meta charset=\"utf-8\"><title>Wok.AI</title><body><p>먼저 <code>npm run build</code>를 실행하세요.</p></body></html>";
}

const program = createWokServerProgram({
  kind: "local",
  port: Number(process.env.PORT || 8787),
  host: process.env.HOST || "127.0.0.1",
  staticHtml,
});

program.tick(0);
await program.whenIdle();
console.log(`Wok.AI local server http://${process.env.HOST || "127.0.0.1"}:${process.env.PORT || 8787}`);
console.log("Demo workspace: use 데모 워크스페이스 둘러보기 (jimin@hanbit.wok)");
console.log("Local OTP mail is kept in email-memory; production sends through SES.");

setInterval(() => program.tick(0.25), 250);
