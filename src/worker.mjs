import { isVote, readVotes, writeVote } from "./votes.mjs";
import { assets } from "./assets.mjs";

const noCache = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"};

function json(data, status = 200) {
  return Response.json(data, {status, headers: noCache});
}

async function board(request, env, url) {
  const voterId = request.headers.get("oai-authenticated-user-id");
  if (!voterId) return json({error: "Sign in with ChatGPT to open the board."}, 401);

  if (request.method === "PUT") {
    if (request.headers.get("Origin") !== url.origin) return json({error: "Open the board to change your choice."}, 403);
    const type = request.headers.get("Content-Type")?.split(";")[0].trim();
    if (type !== "application/json") return json({error: "Please choose a project from the board."}, 415);
    const payload = await request.json().catch(() => null);
    if (!isVote(payload)) return json({error: "Choose one of the projects on the board."}, 400);
    await writeVote(env.DB, voterId, payload.projectId);
  } else if (request.method !== "GET") {
    return new Response(null, {status: 405, headers: {...noCache, Allow: "GET, PUT"}});
  }
  return json(await readVotes(env.DB, voterId));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/board") {
      try {
        return await board(request, env, url);
      } catch (error) {
        console.error("Board database error", error);
        return json({error: "The board is temporarily unavailable. Please try again."}, 503);
      }
    }
    if (!["GET", "HEAD"].includes(request.method)) return new Response(null, {status: 405});
    const asset = assets[url.pathname];
    if (!asset) return new Response("Page not found", {status: 404});
    const [body, type] = asset;
    const headers = {
      "Content-Type": type,
      "Cache-Control": url.pathname === "/" ? "private, no-cache" : "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "Content-Security-Policy": "default-src 'self'; img-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; form-action 'self'",
    };
    return new Response(request.method === "HEAD" ? null : body, {headers});
  },
};
