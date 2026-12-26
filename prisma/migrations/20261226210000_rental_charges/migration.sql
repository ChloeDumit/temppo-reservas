-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "method" "PaymentMethod",
ADD COLUMN     "rentalId" TEXT;

-- CreateIndex
CREATE INDEX "Transaction_rentalId_idx" ON "Transaction"("rentalId");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_rentalId_fkey" FOREIGN KEY ("rentalId") REFERENCES "Rental"("id") ON DELETE SET NULL ON UPDATE CASCADE;
