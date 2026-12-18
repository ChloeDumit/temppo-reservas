-- AlterTable
ALTER TABLE "Rental" ADD COLUMN     "seriesId" TEXT;

-- CreateTable
CREATE TABLE "RentalSeries" (
    "id" TEXT NOT NULL,
    "studioId" TEXT NOT NULL,
    "spaceId" TEXT NOT NULL,
    "clientId" TEXT,
    "contactName" TEXT NOT NULL,
    "contactPhone" TEXT,
    "notes" TEXT,
    "weekday" INTEGER NOT NULL,
    "startMin" INTEGER NOT NULL,
    "durationMin" INTEGER NOT NULL,
    "startsOn" TEXT NOT NULL,
    "endsOn" TEXT,
    "generatedThrough" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RentalSeries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RentalSeries_studioId_isActive_idx" ON "RentalSeries"("studioId", "isActive");

-- CreateIndex
CREATE INDEX "Rental_seriesId_startsAt_idx" ON "Rental"("seriesId", "startsAt");

-- AddForeignKey
ALTER TABLE "Rental" ADD CONSTRAINT "Rental_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "RentalSeries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalSeries" ADD CONSTRAINT "RentalSeries_studioId_fkey" FOREIGN KEY ("studioId") REFERENCES "Studio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalSeries" ADD CONSTRAINT "RentalSeries_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "Space"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalSeries" ADD CONSTRAINT "RentalSeries_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "StudentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
