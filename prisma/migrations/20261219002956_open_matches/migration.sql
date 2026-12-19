-- AlterTable
ALTER TABLE "Rental" ADD COLUMN     "level" TEXT,
ADD COLUMN     "playersBooked" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "playersTotal" INTEGER;

-- CreateTable
CREATE TABLE "RentalPlayer" (
    "id" TEXT NOT NULL,
    "studioId" TEXT NOT NULL,
    "rentalId" TEXT NOT NULL,
    "clientId" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "manageTokenHash" TEXT NOT NULL,
    "leftAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RentalPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RentalPlayer_manageTokenHash_key" ON "RentalPlayer"("manageTokenHash");

-- CreateIndex
CREATE INDEX "RentalPlayer_rentalId_idx" ON "RentalPlayer"("rentalId");

-- CreateIndex
CREATE INDEX "Rental_studioId_playersTotal_startsAt_idx" ON "Rental"("studioId", "playersTotal", "startsAt");

-- AddForeignKey
ALTER TABLE "RentalPlayer" ADD CONSTRAINT "RentalPlayer_studioId_fkey" FOREIGN KEY ("studioId") REFERENCES "Studio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalPlayer" ADD CONSTRAINT "RentalPlayer_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "Rental"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalPlayer" ADD CONSTRAINT "RentalPlayer_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "StudentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
