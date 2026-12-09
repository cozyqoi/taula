-- Preserve all existing reviews. NULL content is permitted only for an erased,
-- author-deleted service record that retains a moderation restriction.
ALTER TABLE "Review"
  ADD COLUMN "purgedAt" TIMESTAMP(3),
  ALTER COLUMN "rating" DROP NOT NULL,
  ALTER COLUMN "comment" DROP NOT NULL;

ALTER TABLE "Review" ADD CONSTRAINT "Review_content_state" CHECK (
  ("purgedAt" IS NULL AND "rating" IS NOT NULL AND "comment" IS NOT NULL)
  OR
  ("purgedAt" IS NOT NULL AND "deletedAt" IS NOT NULL AND "rating" IS NULL AND "comment" IS NULL)
);

ALTER TABLE "Review" DROP CONSTRAINT "Review_hidden_reason";
ALTER TABLE "Review" ADD CONSTRAINT "Review_hidden_reason" CHECK (
  "status" <> 'HIDDEN' OR "purgedAt" IS NOT NULL OR
  ("moderationReason" IS NOT NULL AND char_length(btrim("moderationReason")) BETWEEN 1 AND 1000)
);
