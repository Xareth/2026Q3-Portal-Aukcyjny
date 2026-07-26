-- CreateTable
CREATE TABLE "ListingAttachment" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "mimeType" TEXT,
    "size" INTEGER,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ListingAttachment_listingId_order_idx" ON "ListingAttachment"("listingId", "order");

-- AddForeignKey
ALTER TABLE "ListingAttachment" ADD CONSTRAINT "ListingAttachment_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
