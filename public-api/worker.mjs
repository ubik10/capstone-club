import { isVote, readVotes, writeVote } from "../src/votes.mjs";

const browserKey = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/board") return new Response("Not found", {status: 404});

    const origin = request.headers.get("Origin");
    const headers = {"Cache-Control": "no-store", Vary: "Origin"};
    if (!origin || origin !== env.PAGES_ORIGIN) return new Response(null, {status: 403, headers});
    headers["Access-Control-Allow-Origin"] = origin;
    if (request.method === "OPTIONS") {
      headers["Access-Control-Allow-Methods"] = "GET, PUT, OPTIONS";
      headers["Access-Control-Allow-Headers"] = "Content-Type, X-Capstone-Voter";
      headers["Access-Control-Max-Age"] = "600";
      return new Response(null, {status: 204, headers});
    }

    const json = (data, status = 200) => Response.json(data, {status, headers});
    const voter = request.headers.get("X-Capstone-Voter") ?? "";
    if (voter && !browserKey.test(voter)) return json({error: "Invalid browser ID."}, 400);
    const voterId = voter ? `browser:${voter.toLowerCase()}` : null;

    try {
      if (request.method === "PUT") {
        if (!voterId) return json({error: "Allow browser storage to join a project."}, 400);
        const type = request.headers.get("Content-Type")?.split(";")[0].trim();
        if (type !== "application/json") return json({error: "Choose a project from the board."}, 415);
        const payload = await request.json().catch(() => null);
        if (!isVote(payload)) return json({error: "Choose one of the projects on the board."}, 400);
        await writeVote(env.DB, voterId, payload.projectId);
      } else if (request.method !== "GET") {
        return new Response(null, {status: 405, headers: {...headers, Allow: "GET, PUT, OPTIONS"}});
      }
      return json(await readVotes(env.DB, voterId));
    } catch {
      return json({error: "The board is temporarily unavailable. Please try again."}, 503);
    }
  },
};
