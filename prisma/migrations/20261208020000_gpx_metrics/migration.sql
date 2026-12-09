-- AlterTable
ALTER TABLE "Route" ADD COLUMN     "elevationLossM" DOUBLE PRECISION,
ADD COLUMN     "elevationMaxM" DOUBLE PRECISION,
ADD COLUMN     "elevationMinM" DOUBLE PRECISION,
ADD COLUMN     "gpxTrackId" TEXT,
ADD COLUMN     "metricSources" JSONB NOT NULL DEFAULT '{}';
