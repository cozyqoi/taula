-- CreateTable
CREATE TABLE "GuideProfile" (
    "userId" TEXT NOT NULL,
    "publicName" TEXT NOT NULL DEFAULT '',
    "descriptionKk" TEXT NOT NULL DEFAULT '',
    "descriptionRu" TEXT NOT NULL DEFAULT '',
    "descriptionEn" TEXT NOT NULL DEFAULT '',
    "experienceKk" TEXT NOT NULL DEFAULT '',
    "experienceRu" TEXT NOT NULL DEFAULT '',
    "experienceEn" TEXT NOT NULL DEFAULT '',
    "specializationKk" TEXT NOT NULL DEFAULT '',
    "specializationRu" TEXT NOT NULL DEFAULT '',
    "specializationEn" TEXT NOT NULL DEFAULT '',
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "phone" TEXT NOT NULL DEFAULT '',
    "whatsapp" TEXT NOT NULL DEFAULT '',
    "telegram" TEXT NOT NULL DEFAULT '',
    "photoAssetId" TEXT,
    "photo" JSONB,
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuideProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE INDEX "GuideProfile_status_publicName_idx" ON "GuideProfile"("status", "publicName");

-- CreateIndex
CREATE INDEX "GuideProfile_photoAssetId_idx" ON "GuideProfile"("photoAssetId");

-- AddForeignKey
ALTER TABLE "GuideProfile" ADD CONSTRAINT "GuideProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuideProfile" ADD CONSTRAINT "GuideProfile_photoAssetId_fkey" FOREIGN KEY ("photoAssetId") REFERENCES "UploadAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
