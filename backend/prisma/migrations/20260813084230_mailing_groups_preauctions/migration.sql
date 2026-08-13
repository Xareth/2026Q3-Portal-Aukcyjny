-- Grupy mailingowe (marki dealera) + kierowanie aukcji do grup + przedaukcje.
--
-- Aukcje sprzed tej migracji dostają targetAll = true, czyli pozostają widoczne
-- dla wszystkich dealerów — zmiana nie odbiera nikomu dostępu do trwających aukcji.
-- Dealerzy startują bez przypisanych marek; do aukcji kierowanych do grup nie mają
-- dostępu, dopóki administrator nie przypisze im marek w karcie użytkownika.

-- AlterEnum
ALTER TYPE "AuctionStatus" ADD VALUE 'PREAUCTION';

-- AlterTable
ALTER TABLE "Auction" ADD COLUMN     "plannedAt" TIMESTAMP(3),
ADD COLUMN     "targetAll" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "DealerMake" (
    "dealerId" TEXT NOT NULL,
    "makeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DealerMake_pkey" PRIMARY KEY ("dealerId","makeId")
);

-- CreateTable
CREATE TABLE "AuctionTargetMake" (
    "auctionId" TEXT NOT NULL,
    "makeId" TEXT NOT NULL,

    CONSTRAINT "AuctionTargetMake_pkey" PRIMARY KEY ("auctionId","makeId")
);

-- CreateTable
CREATE TABLE "AuctionMailing" (
    "id" TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "threshold" INTEGER NOT NULL DEFAULT 0,
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "actorId" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuctionMailing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DealerMake_makeId_idx" ON "DealerMake"("makeId");

-- CreateIndex
CREATE INDEX "AuctionTargetMake_makeId_idx" ON "AuctionTargetMake"("makeId");

-- CreateIndex
CREATE INDEX "AuctionMailing_auctionId_sentAt_idx" ON "AuctionMailing"("auctionId", "sentAt");

-- CreateIndex
CREATE INDEX "AuctionMailing_kind_idx" ON "AuctionMailing"("kind");

-- AddForeignKey
ALTER TABLE "DealerMake" ADD CONSTRAINT "DealerMake_dealerId_fkey" FOREIGN KEY ("dealerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealerMake" ADD CONSTRAINT "DealerMake_makeId_fkey" FOREIGN KEY ("makeId") REFERENCES "CarMake"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuctionTargetMake" ADD CONSTRAINT "AuctionTargetMake_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "Auction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuctionTargetMake" ADD CONSTRAINT "AuctionTargetMake_makeId_fkey" FOREIGN KEY ("makeId") REFERENCES "CarMake"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuctionMailing" ADD CONSTRAINT "AuctionMailing_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "Auction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
