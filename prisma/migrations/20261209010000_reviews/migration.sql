-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PUBLISHED', 'HIDDEN');

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "routeId" TEXT,
    "peakId" TEXT,
    "rating" INTEGER NOT NULL,
    "comment" VARCHAR(2000) NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PUBLISHED',
    "moderationReason" VARCHAR(1000),
    "deletedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Review" ADD CONSTRAINT "Review_exactly_one_target" CHECK (("routeId" IS NOT NULL)::int + ("peakId" IS NOT NULL)::int = 1);
ALTER TABLE "Review" ADD CONSTRAINT "Review_valid_rating" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "Review" ADD CONSTRAINT "Review_valid_comment" CHECK (char_length("comment") BETWEEN 10 AND 2000 AND "comment" = btrim("comment"));
ALTER TABLE "Review" ADD CONSTRAINT "Review_hidden_reason" CHECK ("status" <> 'HIDDEN' OR ("moderationReason" IS NOT NULL AND char_length(btrim("moderationReason")) BETWEEN 1 AND 1000));

-- CreateTable
CREATE TABLE "ReviewModeration" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "status" "ReviewStatus" NOT NULL,
    "reason" VARCHAR(1000) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewModeration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Review_routeId_status_deletedAt_publishedAt_id_idx" ON "Review"("routeId", "status", "deletedAt", "publishedAt", "id");

-- CreateIndex
CREATE INDEX "Review_peakId_status_deletedAt_publishedAt_id_idx" ON "Review"("peakId", "status", "deletedAt", "publishedAt", "id");

-- CreateIndex
CREATE INDEX "Review_authorId_publishedAt_id_idx" ON "Review"("authorId", "publishedAt", "id");

-- CreateIndex
CREATE INDEX "Review_status_publishedAt_id_idx" ON "Review"("status", "publishedAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Review_authorId_routeId_key" ON "Review"("authorId", "routeId");

-- CreateIndex
CREATE UNIQUE INDEX "Review_authorId_peakId_key" ON "Review"("authorId", "peakId");

-- CreateIndex
CREATE INDEX "ReviewModeration_reviewId_createdAt_id_idx" ON "ReviewModeration"("reviewId", "createdAt", "id");

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_peakId_fkey" FOREIGN KEY ("peakId") REFERENCES "Peak"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewModeration" ADD CONSTRAINT "ReviewModeration_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewModeration" ADD CONSTRAINT "ReviewModeration_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
