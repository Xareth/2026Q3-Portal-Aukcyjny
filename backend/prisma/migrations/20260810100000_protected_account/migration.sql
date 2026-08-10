-- Konto techniczne (break-glass): flaga chroniąca przed usunięciem, dezaktywacją
-- i odebraniem roli ADMIN. Istniejące konta pozostają niechronione.
ALTER TABLE "User" ADD COLUMN "isProtected" BOOLEAN NOT NULL DEFAULT false;
