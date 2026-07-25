-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'IMPORTER_EDITOR', 'DEALER');

-- CreateEnum
CREATE TYPE "FuelType" AS ENUM ('BENZYNA', 'DIESEL', 'HYBRYDA', 'HYBRYDA_PLUG_IN', 'ELEKTRYCZNY', 'LPG', 'CNG', 'WODOR', 'INNE');

-- CreateEnum
CREATE TYPE "GearboxType" AS ENUM ('MANUALNA', 'AUTOMATYCZNA', 'POLAUTOMATYCZNA', 'BEZSTOPNIOWA_CVT');

-- CreateEnum
CREATE TYPE "DriveType" AS ENUM ('PRZEDNI', 'TYLNY', 'NA_CZTERY_KOLA');

-- CreateEnum
CREATE TYPE "WheelsSeason" AS ENUM ('LATO', 'ZIMA', 'WIELOSEZONOWE');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "EquipmentFieldType" AS ENUM ('BOOLEAN', 'ENUM', 'MULTI', 'TEXT');

-- CreateEnum
CREATE TYPE "AuctionStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'ACTIVE', 'ENDED', 'AWARDED', 'CANCELLED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'DEALER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "companyName" TEXT,
    "nip" TEXT,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Listing" (
    "id" TEXT NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "vin" TEXT NOT NULL,
    "numerRejestracyjny" TEXT,
    "rokProdukcji" INTEGER,
    "marka" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "wersja" TEXT,
    "nadwozie" TEXT,
    "segment" TEXT,
    "dataRejestracji" TIMESTAMP(3),
    "data1stRejestracji" TIMESTAMP(3),
    "przebieg" INTEGER,
    "silnikPojemnosc" INTEGER,
    "silnikNazwa" TEXT,
    "moc" INTEGER,
    "rodzajPaliwa" "FuelType",
    "skrzyniaRodzaj" "GearboxType",
    "skrzyniaNazwa" TEXT,
    "naped" "DriveType",
    "kolorZewnetrzny" TEXT,
    "kolorNazwa" TEXT,
    "tapicerkaRodzaj" TEXT,
    "tapicerkaNazwa" TEXT,
    "kola" TEXT,
    "kolaSezon" "WheelsSeason",
    "liczbaMiejsc" INTEGER,
    "liczbaDrzwi" INTEGER,
    "stanBaterii" INTEGER,
    "rodzajZakupu" TEXT,
    "cenaNetto" DECIMAL(12,2),
    "cenaBrutto" DECIMAL(12,2),
    "vat" DECIMAL(12,2),
    "vatStawka" INTEGER,
    "czyPowypadkowy" BOOLEAN NOT NULL DEFAULT false,
    "opis" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Listing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Photo" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "mimeType" TEXT,
    "size" INTEGER,
    "isMain" BOOLEAN NOT NULL DEFAULT false,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentGroup" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EquipmentGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentField" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "EquipmentFieldType" NOT NULL DEFAULT 'BOOLEAN',
    "options" TEXT[],
    "order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EquipmentField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingEquipment" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListingEquipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Auction" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "status" "AuctionStatus" NOT NULL DEFAULT 'DRAFT',
    "startAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "cenaWywolawcza" DECIMAL(12,2),
    "minPostapienie" DECIMAL(12,2) NOT NULL DEFAULT 500,
    "awardedBidId" TEXT,
    "awardedById" TEXT,
    "awardedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Auction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bid" (
    "id" TEXT NOT NULL,
    "auctionId" TEXT NOT NULL,
    "dealerId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bid_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "Listing_status_idx" ON "Listing"("status");

-- CreateIndex
CREATE INDEX "Listing_marka_model_idx" ON "Listing"("marka", "model");

-- CreateIndex
CREATE INDEX "Photo_listingId_idx" ON "Photo"("listingId");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentGroup_code_key" ON "EquipmentGroup"("code");

-- CreateIndex
CREATE INDEX "EquipmentGroup_order_idx" ON "EquipmentGroup"("order");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentField_code_key" ON "EquipmentField"("code");

-- CreateIndex
CREATE INDEX "EquipmentField_groupId_order_idx" ON "EquipmentField"("groupId", "order");

-- CreateIndex
CREATE INDEX "ListingEquipment_listingId_idx" ON "ListingEquipment"("listingId");

-- CreateIndex
CREATE UNIQUE INDEX "ListingEquipment_listingId_fieldId_key" ON "ListingEquipment"("listingId", "fieldId");

-- CreateIndex
CREATE UNIQUE INDEX "Auction_listingId_key" ON "Auction"("listingId");

-- CreateIndex
CREATE UNIQUE INDEX "Auction_awardedBidId_key" ON "Auction"("awardedBidId");

-- CreateIndex
CREATE INDEX "Auction_status_idx" ON "Auction"("status");

-- CreateIndex
CREATE INDEX "Auction_endAt_idx" ON "Auction"("endAt");

-- CreateIndex
CREATE INDEX "Bid_auctionId_amount_idx" ON "Bid"("auctionId", "amount");

-- CreateIndex
CREATE INDEX "Bid_dealerId_idx" ON "Bid"("dealerId");

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentField" ADD CONSTRAINT "EquipmentField_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "EquipmentGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingEquipment" ADD CONSTRAINT "ListingEquipment_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingEquipment" ADD CONSTRAINT "ListingEquipment_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "EquipmentField"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Auction" ADD CONSTRAINT "Auction_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Auction" ADD CONSTRAINT "Auction_awardedBidId_fkey" FOREIGN KEY ("awardedBidId") REFERENCES "Bid"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Auction" ADD CONSTRAINT "Auction_awardedById_fkey" FOREIGN KEY ("awardedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_auctionId_fkey" FOREIGN KEY ("auctionId") REFERENCES "Auction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bid" ADD CONSTRAINT "Bid_dealerId_fkey" FOREIGN KEY ("dealerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
