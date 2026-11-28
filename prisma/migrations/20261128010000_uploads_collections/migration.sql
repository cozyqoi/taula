-- CreateEnum
CREATE TYPE "UploadKind" AS ENUM ('PHOTO', 'GPX');

-- AlterTable
ALTER TABLE "Route" ADD COLUMN     "gpxAssetId" TEXT;

-- CreateTable
CREATE TABLE "UploadAsset" (
    "id" TEXT NOT NULL,
    "kind" "UploadKind" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameKk" TEXT NOT NULL,
    "nameRu" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeakCollection" (
    "peakId" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,

    CONSTRAINT "PeakCollection_pkey" PRIMARY KEY ("peakId","collectionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "UploadAsset_storageKey_key" ON "UploadAsset"("storageKey");

-- CreateIndex
CREATE INDEX "UploadAsset_uploadedById_idx" ON "UploadAsset"("uploadedById");

-- CreateIndex
CREATE UNIQUE INDEX "Collection_slug_key" ON "Collection"("slug");

-- CreateIndex
CREATE INDEX "PeakCollection_collectionId_idx" ON "PeakCollection"("collectionId");

-- CreateIndex
CREATE UNIQUE INDEX "Route_gpxAssetId_key" ON "Route"("gpxAssetId");

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_gpxAssetId_fkey" FOREIGN KEY ("gpxAssetId") REFERENCES "UploadAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UploadAsset" ADD CONSTRAINT "UploadAsset_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeakCollection" ADD CONSTRAINT "PeakCollection_peakId_fkey" FOREIGN KEY ("peakId") REFERENCES "Peak"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeakCollection" ADD CONSTRAINT "PeakCollection_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "Collection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A named collection only; membership is deliberately left to the administrator.
INSERT INTO "Collection" ("id", "slug", "nameKk", "nameRu", "nameEn", "updatedAt")
VALUES ('alatau-15', 'alatau-15', 'Алатаудың 15 шыңы', '15 вершин Алатау', '15 Peaks of Alatau', CURRENT_TIMESTAMP);
