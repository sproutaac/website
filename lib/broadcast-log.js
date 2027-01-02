// History of waitlist emails (migrations/0005_broadcast_log.sql). Every
// helper tolerates the table not existing yet, so sending never breaks
// because the migration hasn't been run: history is just off until it is.

// Saves the full draft too once migration 0006 adds the column; before
// that it logs without it
export async function createLog(env, { subject, audience, total, draft }) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO "BroadcastLog" (id, createdAt, subject, audience, total, draft) VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(id, now, subject, audience, total, JSON.stringify(draft)).run();
    return id;
  } catch { /* no draft column yet, or no table */ }
  try {
    await env.DB.prepare(
      `INSERT INTO "BroadcastLog" (id, createdAt, subject, audience, total) VALUES (?, ?, ?, ?, ?)`
    ).bind(id, now, subject, audience, total).run();
    return id;
  } catch {
    return null;
  }
}

// One history row with its draft (null when it wasn't saved), or null
export async function getLog(env, id) {
  try {
    const row = await env.DB.prepare(`SELECT * FROM "BroadcastLog" WHERE id = ?`).bind(id).first();
    if (!row) return null;
    let draft = null;
    try { draft = row.draft ? JSON.parse(row.draft) : null; } catch { /* bad JSON: treat as missing */ }
    return { ...row, draft };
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

// How many waitlist emails went out, and how many deliveries in all; null
// when the table doesn't exist yet
export async function logTotals(env) {
  try {
    const row = await env.DB.prepare(`SELECT COUNT(*) AS emails, COALESCE(SUM(sent), 0) AS deliveries FROM "BroadcastLog"`).first();
    return { emails: row?.emails ?? 0, deliveries: row?.deliveries ?? 0 };
  } catch {
    return null;
  }
}
