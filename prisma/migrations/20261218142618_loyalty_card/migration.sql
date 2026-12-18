-- CreateEnum
CREATE TYPE "LoyaltyRewardKind" AS ENUM ('CREDIT', 'DISCOUNT', 'GIFT');

-- AlterTable
ALTER TABLE "Coupon" ADD COLUMN     "singleUse" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "LoyaltyProgram" (
    "id" TEXT NOT NULL,
    "studioId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "stampsNeeded" INTEGER NOT NULL DEFAULT 10,
    "rewardKind" "LoyaltyRewardKind" NOT NULL DEFAULT 'GIFT',
    "percentOff" INTEGER,
    "giftText" TEXT,
    "countsFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoyaltyProgram_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyReward" (
    "id" TEXT NOT NULL,
    "studioId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "stamps" INTEGER NOT NULL,
    "kind" "LoyaltyRewardKind" NOT NULL,
    "label" TEXT NOT NULL,
    "couponId" TEXT,
    "couponCode" TEXT,
    "studentPackId" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoyaltyReward_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyProgram_studioId_key" ON "LoyaltyProgram"("studioId");

-- CreateIndex
CREATE INDEX "LoyaltyReward_studioId_createdAt_idx" ON "LoyaltyReward"("studioId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyReward_clientId_studioId_seq_key" ON "LoyaltyReward"("clientId", "studioId", "seq");

-- AddForeignKey
ALTER TABLE "LoyaltyProgram" ADD CONSTRAINT "LoyaltyProgram_studioId_fkey" FOREIGN KEY ("studioId") REFERENCES "Studio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyReward" ADD CONSTRAINT "LoyaltyReward_studioId_fkey" FOREIGN KEY ("studioId") REFERENCES "Studio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyReward" ADD CONSTRAINT "LoyaltyReward_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
