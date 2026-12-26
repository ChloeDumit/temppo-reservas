-- AlterTable
ALTER TABLE "Rental" ADD COLUMN     "alertsDueAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "MatchAlert" (
    "id" TEXT NOT NULL,
    "studioId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "level" TEXT,
    "weekdays" INTEGER[],
    "dayparts" TEXT[],
    "pushEndpoint" TEXT,
    "pushP256dh" TEXT,
    "pushAuth" TEXT,
    "token" TEXT NOT NULL,
    "lastNotifiedOn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatchAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MatchAlert_pushEndpoint_key" ON "MatchAlert"("pushEndpoint");

-- CreateIndex
CREATE UNIQUE INDEX "MatchAlert_token_key" ON "MatchAlert"("token");

-- CreateIndex
CREATE INDEX "MatchAlert_studioId_lastNotifiedOn_idx" ON "MatchAlert"("studioId", "lastNotifiedOn");

-- CreateIndex
CREATE INDEX "MatchAlert_studioId_phone_idx" ON "MatchAlert"("studioId", "phone");

-- AddForeignKey
ALTER TABLE "MatchAlert" ADD CONSTRAINT "MatchAlert_studioId_fkey" FOREIGN KEY ("studioId") REFERENCES "Studio"("id") ON DELETE CASCADE ON UPDATE CASCADE;
