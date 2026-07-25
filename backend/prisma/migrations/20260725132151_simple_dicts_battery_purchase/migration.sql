-- Pola baterii + zmiana rodzajPaliwa (enum -> tekst, zachowanie danych)
ALTER TABLE "Listing" ADD COLUMN "pojemnoscBaterii" DOUBLE PRECISION;
ALTER TABLE "Listing" ADD COLUMN "rodzajBaterii" TEXT;
ALTER TABLE "Listing" ALTER COLUMN "rodzajPaliwa" TYPE TEXT USING "rodzajPaliwa"::TEXT;

-- DropEnum
DROP TYPE "FuelType";

-- CreateTable
CREATE TABLE "SimpleDictItem" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "showsBattery" BOOLEAN NOT NULL DEFAULT false,
    "appliesVat" BOOLEAN NOT NULL DEFAULT false,
    "numValue" DOUBLE PRECISION,
    "colorHex" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SimpleDictItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SimpleDictItem_kind_order_idx" ON "SimpleDictItem"("kind", "order");
CREATE UNIQUE INDEX "SimpleDictItem_kind_name_key" ON "SimpleDictItem"("kind", "name");
