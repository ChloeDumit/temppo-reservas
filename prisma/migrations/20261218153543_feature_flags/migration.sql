-- CreateEnum
CREATE TYPE "FlagMode" AS ENUM ('OFF', 'SOME', 'ALL');

-- CreateTable
CREATE TABLE "FeatureFlag" (
    "key" TEXT NOT NULL,
    "mode" "FlagMode" NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "FeatureFlag_pkey" PRIMARY KEY ("key")
);
