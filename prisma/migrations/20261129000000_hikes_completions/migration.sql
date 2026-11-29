-- CreateEnum
CREATE TYPE "HikeStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED_TOURIST', 'CANCELLED_HIKE');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID');

-- CreateTable
CREATE TABLE "Hike" (
    "id" TEXT NOT NULL,
    "guideId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "nameKk" TEXT NOT NULL,
    "nameRu" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionKk" TEXT NOT NULL,
    "descriptionRu" TEXT NOT NULL,
    "descriptionEn" TEXT NOT NULL,
    "meetingKk" TEXT NOT NULL,
    "meetingRu" TEXT NOT NULL,
    "meetingEn" TEXT NOT NULL,
    "includedKk" TEXT NOT NULL,
    "includedRu" TEXT NOT NULL,
    "includedEn" TEXT NOT NULL,
    "bringKk" TEXT NOT NULL,
    "bringRu" TEXT NOT NULL,
    "bringEn" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "priceKzt" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,
    "status" "HikeStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hike_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HikeBooking" (
    "id" TEXT NOT NULL,
    "hikeId" TEXT NOT NULL,
    "touristId" TEXT NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
    "priceKzt" INTEGER NOT NULL,
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HikeBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingEvent" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "status" "BookingStatus" NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RouteCompletion" (
    "id" TEXT NOT NULL,
    "touristId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "completedOn" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RouteCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Hike_guideId_idx" ON "Hike"("guideId");

-- CreateIndex
CREATE INDEX "Hike_routeId_status_startsAt_idx" ON "Hike"("routeId", "status", "startsAt");

-- CreateIndex
CREATE INDEX "Hike_status_startsAt_idx" ON "Hike"("status", "startsAt");

-- CreateIndex
CREATE INDEX "HikeBooking_touristId_idx" ON "HikeBooking"("touristId");

-- CreateIndex
CREATE UNIQUE INDEX "HikeBooking_hikeId_touristId_key" ON "HikeBooking"("hikeId", "touristId");

-- CreateIndex
CREATE INDEX "BookingEvent_bookingId_createdAt_idx" ON "BookingEvent"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "RouteCompletion_routeId_idx" ON "RouteCompletion"("routeId");

-- CreateIndex
CREATE UNIQUE INDEX "RouteCompletion_touristId_routeId_key" ON "RouteCompletion"("touristId", "routeId");

-- AddForeignKey
ALTER TABLE "Hike" ADD CONSTRAINT "Hike_guideId_fkey" FOREIGN KEY ("guideId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hike" ADD CONSTRAINT "Hike_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HikeBooking" ADD CONSTRAINT "HikeBooking_hikeId_fkey" FOREIGN KEY ("hikeId") REFERENCES "Hike"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HikeBooking" ADD CONSTRAINT "HikeBooking_touristId_fkey" FOREIGN KEY ("touristId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingEvent" ADD CONSTRAINT "BookingEvent_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "HikeBooking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteCompletion" ADD CONSTRAINT "RouteCompletion_touristId_fkey" FOREIGN KEY ("touristId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RouteCompletion" ADD CONSTRAINT "RouteCompletion_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
