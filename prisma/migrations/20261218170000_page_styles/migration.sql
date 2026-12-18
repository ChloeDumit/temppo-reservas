-- AlterTable
ALTER TABLE "Studio" ADD COLUMN     "pageChips" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "pageFont" TEXT NOT NULL DEFAULT 'MODERN',
ADD COLUMN     "pageNotice" TEXT,
ADD COLUMN     "pageQuote" TEXT,
ADD COLUMN     "pageQuoteBy" TEXT,
ADD COLUMN     "pageSections" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "pageStyle" TEXT NOT NULL DEFAULT 'CLASSIC',
ADD COLUMN     "pageTagline" TEXT;

-- CreateTable
CREATE TABLE "StudioImage" (
    "id" TEXT NOT NULL,
    "studioId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "data" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudioImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudioImage_studioId_kind_position_idx" ON "StudioImage"("studioId", "kind", "position");

-- AddForeignKey
ALTER TABLE "StudioImage" ADD CONSTRAINT "StudioImage_studioId_fkey" FOREIGN KEY ("studioId") REFERENCES "Studio"("id") ON DELETE CASCADE ON UPDATE CASCADE;
