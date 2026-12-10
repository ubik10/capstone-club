import {cp, mkdir, readFile, writeFile} from "node:fs/promises";

const target = "dist/pages";
const raw = process.env.CAPSTONE_API_URL?.trim();
const api = raw ? new URL(raw) : null;
if (api && (api.protocol !== "https:" || api.pathname !== "/api/board" || api.username
  || api.password || api.search || api.hash)) {
  throw new Error("CAPSTONE_API_URL must be an HTTPS URL ending in /api/board.");
}
await mkdir(target, {recursive: true});
await Promise.all(["art", "board.css", "board.mjs", "projects.mjs", "type-display.ttf", "type-body.ttf",
  "LICENSE-Inter.txt", "LICENSE-Space-Grotesk.txt"].map(file => cp(`src/${file}`, `${target}/${file}`, {recursive: true})));
const html = await readFile("src/index.html", "utf8");
await writeFile(`${target}/index.html`, html.replace("</head>", `  <meta name="board-api" content="${api?.href ?? ""}">\n</head>`));
await writeFile(`${target}/.nojekyll`, "");
