-- CreateEnum
CREATE TYPE "RecallSource" AS ENUM ('FDA', 'FSIS');

-- CreateTable
CREATE TABLE "NormalizedRecall" (
    "id" TEXT NOT NULL,
    "source" "RecallSource" NOT NULL,
    "sourceRecallId" TEXT NOT NULL,
    "announcedAt" TIMESTAMP(3) NOT NULL,
    "brandNames" TEXT[],
    "productDescription" TEXT NOT NULL,
    "productTokens" TEXT[],
    "upcs" TEXT[],
    "lotCodes" TEXT[],
    "bestByDates" DATE[],
    "reason" TEXT NOT NULL,
    "classification" TEXT,
    "sourceUrl" TEXT,
    "rawPayload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NormalizedRecall_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NormalizedRecall_announcedAt_idx" ON "NormalizedRecall"("announcedAt");

-- CreateIndex
CREATE UNIQUE INDEX "NormalizedRecall_source_sourceRecallId_key" ON "NormalizedRecall"("source", "sourceRecallId");
