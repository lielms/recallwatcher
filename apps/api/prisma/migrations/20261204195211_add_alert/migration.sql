-- CreateEnum
CREATE TYPE "AlertTier" AS ENUM ('CONFIRMED', 'POSSIBLE', 'SAME_PRODUCT_LOT_UNLISTED');

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "groceryItemId" TEXT NOT NULL,
    "recallId" TEXT NOT NULL,
    "tier" "AlertTier" NOT NULL,
    "reasons" JSONB NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Alert_userId_createdAt_idx" ON "Alert"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_userId_groceryItemId_recallId_key" ON "Alert"("userId", "groceryItemId", "recallId");

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_groceryItemId_fkey" FOREIGN KEY ("groceryItemId") REFERENCES "GroceryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_recallId_fkey" FOREIGN KEY ("recallId") REFERENCES "NormalizedRecall"("id") ON DELETE CASCADE ON UPDATE CASCADE;
