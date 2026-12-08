-- CreateEnum
CREATE TYPE "RentalStatus" AS ENUM ('PENDING', 'CONFIRMED', 'ISSUED', 'RETURNED', 'REJECTED', 'CANCELLED_TOURIST', 'CANCELLED_ADMIN');

-- CreateEnum
CREATE TYPE "FulfillmentMethod" AS ENUM ('PICKUP', 'DELIVERY');

-- CreateTable
CREATE TABLE "Equipment" (
    "id" TEXT NOT NULL,
    "nameKk" TEXT NOT NULL,
    "nameRu" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionKk" TEXT NOT NULL,
    "descriptionRu" TEXT NOT NULL,
    "descriptionEn" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "variant" TEXT NOT NULL DEFAULT '',
    "photos" JSONB NOT NULL DEFAULT '[]',
    "dailyPriceKzt" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status" "PublicationStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalSettings" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "pickupAddressKk" TEXT NOT NULL DEFAULT '',
    "pickupAddressRu" TEXT NOT NULL DEFAULT '',
    "pickupAddressEn" TEXT NOT NULL DEFAULT '',
    "pickupInstructionKk" TEXT NOT NULL DEFAULT '',
    "pickupInstructionRu" TEXT NOT NULL DEFAULT '',
    "pickupInstructionEn" TEXT NOT NULL DEFAULT '',
    "deliveryEnabled" BOOLEAN NOT NULL DEFAULT false,
    "deliveryZoneKk" TEXT NOT NULL DEFAULT '',
    "deliveryZoneRu" TEXT NOT NULL DEFAULT '',
    "deliveryZoneEn" TEXT NOT NULL DEFAULT '',
    "deliveryFeeKzt" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RentalSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rental" (
    "id" TEXT NOT NULL,
    "touristId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "startsOn" DATE NOT NULL,
    "returnsOn" DATE NOT NULL,
    "days" INTEGER NOT NULL,
    "status" "RentalStatus" NOT NULL DEFAULT 'PENDING',
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "method" "FulfillmentMethod" NOT NULL,
    "recipientName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "address" TEXT NOT NULL DEFAULT '',
    "comment" TEXT NOT NULL DEFAULT '',
    "desiredTime" TEXT NOT NULL DEFAULT '',
    "fulfillment" JSONB NOT NULL,
    "deliveryFeeKzt" INTEGER NOT NULL,
    "totalKzt" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Rental_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalItem" (
    "id" TEXT NOT NULL,
    "rentalId" TEXT NOT NULL,
    "equipmentId" TEXT NOT NULL,
    "nameKk" TEXT NOT NULL,
    "nameRu" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "dailyPriceKzt" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "subtotalKzt" INTEGER NOT NULL,

    CONSTRAINT "RentalItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalEvent" (
    "id" TEXT NOT NULL,
    "rentalId" TEXT NOT NULL,
    "status" "RentalStatus" NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RentalEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Equipment_status_category_dailyPriceKzt_idx" ON "Equipment"("status", "category", "dailyPriceKzt");

-- CreateIndex
CREATE INDEX "Rental_touristId_createdAt_idx" ON "Rental"("touristId", "createdAt");

-- CreateIndex
CREATE INDEX "Rental_status_startsOn_returnsOn_idx" ON "Rental"("status", "startsOn", "returnsOn");

-- CreateIndex
CREATE UNIQUE INDEX "Rental_touristId_requestKey_key" ON "Rental"("touristId", "requestKey");

-- CreateIndex
CREATE INDEX "RentalItem_equipmentId_idx" ON "RentalItem"("equipmentId");

-- CreateIndex
CREATE UNIQUE INDEX "RentalItem_rentalId_equipmentId_key" ON "RentalItem"("rentalId", "equipmentId");

-- CreateIndex
CREATE INDEX "RentalEvent_rentalId_createdAt_idx" ON "RentalEvent"("rentalId", "createdAt");

-- AddForeignKey
ALTER TABLE "Rental" ADD CONSTRAINT "Rental_touristId_fkey" FOREIGN KEY ("touristId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalItem" ADD CONSTRAINT "RentalItem_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "Rental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalItem" ADD CONSTRAINT "RentalItem_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalEvent" ADD CONSTRAINT "RentalEvent_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "Rental"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
