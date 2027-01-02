-- One row per waitlist email sent from /admin/broadcast (tests aren't
-- logged). sent/failed are updated as the batches and any retry finish.
CREATE TABLE IF NOT EXISTS "BroadcastLog" (
  "id"        TEXT    NOT NULL PRIMARY KEY,
  "createdAt" TEXT    NOT NULL,
  "subject"   TEXT    NOT NULL,
  "audience"  TEXT    NOT NULL,
  "total"     INTEGER NOT NULL DEFAULT 0,
  "sent"      INTEGER NOT NULL DEFAULT 0,
  "failed"    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS "BroadcastLog_createdAt_idx" ON "BroadcastLog"("createdAt" DESC);
