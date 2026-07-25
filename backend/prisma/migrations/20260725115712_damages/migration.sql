-- CreateTable
CREATE TABLE "ListingDamage" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "opis" TEXT,
    "kwota" DECIMAL(12,2),
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListingDamage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DamagePhoto" (
    "id" TEXT NOT NULL,
    "damageId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "mimeType" TEXT,
    "size" INTEGER,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DamagePhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ListingDamage_listingId_order_idx" ON "ListingDamage"("listingId", "order");

-- CreateIndex
CREATE INDEX "DamagePhoto_damageId_idx" ON "DamagePhoto"("damageId");

-- AddForeignKey
ALTER TABLE "ListingDamage" ADD CONSTRAINT "ListingDamage_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DamagePhoto" ADD CONSTRAINT "DamagePhoto_damageId_fkey" FOREIGN KEY ("damageId") REFERENCES "ListingDamage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
