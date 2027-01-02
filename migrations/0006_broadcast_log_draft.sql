-- Keep the full email with each history row, so /admin/broadcast can show
-- exactly what was sent and reuse it as a new draft. JSON of the draft's
-- fields (subject, previewText, heading, body, ctaLabel, ctaUrl).
ALTER TABLE "BroadcastLog" ADD COLUMN "draft" TEXT;
