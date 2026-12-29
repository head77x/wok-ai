import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSingleHtml } from "vibe-prefab/tools/single-html.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "dist");
await mkdir(dist, { recursive: true });
await mkdir(join(dist, "lambda"), { recursive: true });

const { bytes } = await buildSingleHtml({
  entry: join(here, "web/main.ts"),
  template: join(here, "web/index.html"),
  outfile: join(dist, "wok.html"),
  css: join(here, "web/app.css"),
  tailwind: true,
});

await build({
  entryPoints: [join(here, "test/app.test.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  outfile: join(dist, "app.test.mjs"),
  packages: "external",
  logLevel: "warning",
});

await build({
  entryPoints: [join(here, "test/api.test.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  outfile: join(dist, "api.test.mjs"),
  packages: "external",
  logLevel: "warning",
});

await build({
  entryPoints: [join(here, "server/lambda.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  outfile: join(dist, "lambda/index.mjs"),
  banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" },
  logLevel: "warning",
  legalComments: "eof",
});

console.log(`built apps/wok/dist/wok.html (${(bytes / 1024).toFixed(1)} KB)`);
