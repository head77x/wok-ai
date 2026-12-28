import { FilePick } from "vibe-prefab/components/file-pick/index.js";
import { UiDom } from "vibe-prefab/components/ui-dom/index.js";
import { use } from "vibe-prefab/framework/program.js";
import { createWokUiProgram } from "../things.js";

const apiBase = `${location.origin}/api/`;
const program = createWokUiProgram({
  ui: use("ui", UiDom, { root: document.getElementById("app"), colorScheme: "auto" }),
  picker: use("file-pick", FilePick),
  apiBase,
});

let last = performance.now();
const frame = (now: number) => {
  program.tick(Math.min((now - last) / 1000, 0.25));
  last = now;
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
