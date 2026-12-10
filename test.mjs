import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "./dist/server/index.js";
import publicApi from "./public-api/worker.mjs";
import { projects } from "./src/projects.mjs";

const origin = "https://capstone.test";
const database = new DatabaseSync(":memory:");
database.exec(readFileSync("drizzle/0000_create_votes.sql", "utf8"));
const env = {
  DB: {
    prepare(sql) {
      const statement = database.prepare(sql);
      const operation = params => ({
        all: () => ({results: statement.all(...params)}),
        run: () => statement.run(...params),
      });
      return {...operation([]), bind: (...params) => operation(params)};
    },
    async batch(operations) {
      return operations.map(operation => operation.all());
    },
  }
};

function request(path, {user, method = "GET", data, from = origin} = {}) {
  const headers = {"Content-Type": "application/json", Origin: from};
  if (user) headers["oai-authenticated-user-id"] = user;
  return worker.fetch(new Request(origin + path, {method, headers, body: JSON.stringify(data)}), env);
}

const state = user => request("/api/board", {user}).then(response => response.json());
const vote = (user, projectId) => request("/api/board", {user, method: "PUT", data: {projectId}});

test("12 project images and matching board assets are served", async () => {
  assert.equal(projects.length, 12);
  const home = await request("/");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /project-grid/);
  for (const {id} of projects) {
    const response = await request(`/art/${id}.webp`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "image/webp");
    assert.equal((await response.text()).slice(0, 4), "RIFF");
  }
  assert.equal((await request("/type-display.ttf")).status, 200);
  assert.equal((await request("/constructor")).status, 404);
});

test("enforces signed-in users, same-origin writes, and valid project IDs", async () => {
  assert.equal((await request("/api/board")).status, 401);
  assert.equal((await vote(null, 10)).status, 401);
  assert.equal((await vote("student-a", 99)).status, 400);
  assert.equal((await vote("student-a", "10")).status, 400);
  const wrongOrigin = await request("/api/board", {
    user: "student-a", method: "PUT", data: {projectId: 10}, from: "https://another.test",
  });
  assert.equal(wrongOrigin.status, 403);
  assert.deepEqual(await state("student-a"), {counts: {}, mine: null});
});

test("two students share counts, see only their own choice, switch, and leave", async () => {
  await Promise.all([vote("student-a", 10), vote("student-b", 10), vote("student-a", 10)]);
  assert.deepEqual(await state("projector"), {counts: {"10": 2}, mine: null});
  assert.deepEqual(await state("student-a"), {counts: {"10": 2}, mine: 10});
  const changed = await vote("student-a", 21);
  assert.equal(changed.status, 200);
  assert.deepEqual(await changed.json(), {counts: {"10": 1, "21": 1}, mine: 21});
  assert.deepEqual(await state("student-b"), {counts: {"10": 1, "21": 1}, mine: 10});
  await vote("student-b", null);
  assert.deepEqual(await state("projector"), {counts: {"21": 1}, mine: null});
});

test("public Pages viewers read shared votes and browsers can switch independently", async () => {
  database.exec("DELETE FROM votes");
  const pagesOrigin = "https://ubik10.github.io";
  const first = "079d096e-d6de-4180-a11b-b52cc73d24d9";
  const second = "181404db-d3cd-4552-a812-2304e289a402";
  async function api(method, voter, projectId, from = pagesOrigin) {
    const headers = {"Content-Type": "application/json", Origin: from};
    if (voter) headers["X-Capstone-Voter"] = voter;
    return publicApi.fetch(new Request("https://votes.example.com/api/board", {
      method, headers, body: projectId === undefined ? undefined : JSON.stringify({projectId}),
    }), {...env, PAGES_ORIGIN: pagesOrigin});
  }
  assert.equal((await api("OPTIONS")).headers.get("Access-Control-Allow-Origin"), pagesOrigin);
  assert.equal((await api("PUT", first, 10, "https://other.example")).status, 403);
  assert.equal((await api("PUT", "invalid", 10)).status, 400);
  assert.equal((await api("PUT", null, 10)).status, 400);
  assert.equal((await api("PUT", first, 999)).status, 400);
  assert.equal((await api("PUT", first, 10)).status, 200);
  assert.equal((await api("PUT", second, 10)).status, 200);
  assert.deepEqual(await (await api("GET")).json(), {counts: {"10": 2}, mine: null});
  assert.deepEqual(await (await api("PUT", first, 21)).json(), {counts: {"10": 1, "21": 1}, mine: 21});
  assert.deepEqual(await (await api("GET", second)).json(), {counts: {"10": 1, "21": 1}, mine: 10});
  assert.deepEqual(await (await api("PUT", second, null)).json(), {counts: {"21": 1}, mine: null});
});
