-- AlterTable
ALTER TABLE "Studio" ADD COLUMN     "about" TEXT,
ADD COLUMN     "extras" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "instagram" TEXT,
ADD COLUMN     "seoArea" TEXT;
