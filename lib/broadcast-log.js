// History of waitlist emails (migrations/0005_broadcast_log.sql). Every
// helper tolerates the table not existing yet, so sending never breaks
// because the migration hasn't been run: history is just off until it is.

export async function createLog(env, { subject, audience, total }) {
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare(
      `INSERT INTO "BroadcastLog" (id, createdAt, subject, audience, total) VALUES (?, ?, ?, ?, ?)`
    ).bind(id, new Date().toISOString(), subject, audience, total).run();
    return id;
  } catch {
    return null;
  }
}

export async function addSent(env, id, n) {
  if (!id || !n) return;
  try {
    await env.DB.prepare(`UPDATE "BroadcastLog" SET sent = sent + ? WHERE id = ?`).bind(n, id).run();
  } catch { /* no history table yet */ }
}

// Failures still outstanding after a round (a retry can bring it down)
export async function setFailed(env, id, n) {
  if (!id) return;
  try {
    await env.DB.prepare(`UPDATE "BroadcastLog" SET failed = ? WHERE id = ?`).bind(n, id).run();
  } catch { /* no history table yet */ }
}

// The latest emails, or null when the table doesn't exist yet
export async function recentLogs(env, limit = 20) {
  try {
    const { results } = await env.DB.prepare(
      `SELECT id, createdAt, subject, audience, total, sent, failed FROM "BroadcastLog" ORDER BY createdAt DESC LIMIT ?`
    ).bind(limit).all();
    return results;
  } catch {
    return null;
  }
}
