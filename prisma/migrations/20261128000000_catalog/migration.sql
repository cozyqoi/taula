-- CreateEnum
CREATE TYPE "PublicationStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "RouteDifficulty" AS ENUM ('EASY', 'MODERATE', 'HARD');

-- CreateEnum
CREATE TYPE "RouteType" AS ENUM ('ONE_WAY', 'OUT_AND_BACK', 'LOOP');

-- CreateTable
CREATE TABLE "Peak" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameKk" TEXT NOT NULL,
    "nameRu" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionKk" TEXT NOT NULL,
    "descriptionRu" TEXT NOT NULL,
    "descriptionEn" TEXT NOT NULL,
    "districtKk" TEXT NOT NULL,
    "districtRu" TEXT NOT NULL,
    "districtEn" TEXT NOT NULL,
    "photos" JSONB NOT NULL DEFAULT '[]',
    "informationSource" TEXT,
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "elevationM" DOUBLE PRECISION,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Peak_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Route" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameKk" TEXT NOT NULL,
    "nameRu" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionKk" TEXT NOT NULL,
    "descriptionRu" TEXT NOT NULL,
    "descriptionEn" TEXT NOT NULL,
    "districtKk" TEXT NOT NULL,
    "districtRu" TEXT NOT NULL,
    "districtEn" TEXT NOT NULL,
    "photos" JSONB NOT NULL DEFAULT '[]',
    "informationSource" TEXT,
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "peakId" TEXT,
    "difficulty" "RouteDifficulty",
    "difficultyScaleKk" TEXT,
    "difficultyScaleRu" TEXT,
    "difficultyScaleEn" TEXT,
    "seasonKk" TEXT,
    "seasonRu" TEXT,
    "seasonEn" TEXT,
    "routeType" "RouteType",
    "startLatitude" DOUBLE PRECISION,
    "startLongitude" DOUBLE PRECISION,
    "finishLatitude" DOUBLE PRECISION,
    "finishLongitude" DOUBLE PRECISION,
    "distanceKm" DOUBLE PRECISION,
    "elevationGainM" DOUBLE PRECISION,
    "durationHours" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Route_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Peak_slug_key" ON "Peak"("slug");

-- CreateIndex
CREATE INDEX "Peak_status_idx" ON "Peak"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Route_slug_key" ON "Route"("slug");

-- CreateIndex
CREATE INDEX "Route_peakId_idx" ON "Route"("peakId");

-- CreateIndex
CREATE INDEX "Route_status_difficulty_routeType_idx" ON "Route"("status", "difficulty", "routeType");

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_peakId_fkey" FOREIGN KEY ("peakId") REFERENCES "Peak"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
