import { mkdir, readFile, writeFile } from "node:fs/promises";
import { projects } from "./src/projects.mjs";

const out = "dist/server";
await mkdir(out, {recursive: true});
await mkdir("dist/.openai", {recursive: true});
const sources = [
  ["/", "index.html", "text/html; charset=utf-8"],
  ["/board.css", "board.css", "text/css; charset=utf-8"],
  ["/board.mjs", "board.mjs", "text/javascript; charset=utf-8"],
  ["/projects.mjs", "projects.mjs", "text/javascript; charset=utf-8"],
  ["/type-display.ttf", "type-display.ttf", "font/ttf"],
  ["/type-body.ttf", "type-body.ttf", "font/ttf"],
  ...projects.map(({id}) => [`/art/${id}.webp`, `art/${id}.webp`, "image/webp"]),
];

const entries = await Promise.all(sources.map(async ([path, file, type]) => {
  const bytes = await readFile(`src/${file}`);
  return `${JSON.stringify(path)}: [Uint8Array.from(atob(${JSON.stringify(bytes.toString("base64"))}), value => value.charCodeAt(0)), ${JSON.stringify(type)}]`;
}));
const catalog = (await readFile("src/projects.mjs", "utf8")).replaceAll("export const ", "const ");
const worker = (await readFile("src/worker.mjs", "utf8")).replace(/^import .*\n/gm, "");
const assets = `const assets = Object.assign(Object.create(null), {\n${entries.join(",\n")}\n});\n`;
const votes = (await readFile("src/votes.mjs", "utf8")).replace(/^import .*\n/gm, "").replaceAll("export ", "");
await writeFile(`${out}/index.js`, catalog + assets + votes + worker);
const hosting = await readFile(".openai/hosting.json").catch(error => {
  if (error.code !== "ENOENT") throw error;
  return readFile(".openai/hosting.example.json");
});
await writeFile("dist/.openai/hosting.json", hosting);
