-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "bookedWithId" TEXT;

-- CreateIndex
CREATE INDEX "Appointment_bookedWithId_idx" ON "Appointment"("bookedWithId");
