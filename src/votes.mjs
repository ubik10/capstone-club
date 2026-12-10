import { projects } from "./projects.mjs";

const projectIds = new Set(projects.map(project => project.id));

export async function readVotes(db, voterId) {
  const [counts, selection] = await db.batch([
    db.prepare("SELECT project_id, COUNT(*) AS count FROM votes GROUP BY project_id"),
    db.prepare("SELECT project_id FROM votes WHERE voter_id = ?").bind(voterId),
  ]);
  return {
    counts: Object.fromEntries(counts.results.map(row => [row.project_id, row.count])),
    mine: selection.results[0]?.project_id ?? null,
  };
}

export function isVote(payload) {
  return payload !== null && typeof payload === "object" && Object.hasOwn(payload, "projectId")
    && (payload.projectId === null || projectIds.has(payload.projectId));
}

export async function writeVote(db, voterId, projectId) {
  if (projectId === null) {
    await db.prepare("DELETE FROM votes WHERE voter_id = ?").bind(voterId).run();
    return;
  }
  await db.prepare(
    "INSERT INTO votes (voter_id, project_id) VALUES (?, ?) ON CONFLICT (voter_id) DO UPDATE SET project_id = excluded.project_id"
  ).bind(voterId, projectId).run();
}
