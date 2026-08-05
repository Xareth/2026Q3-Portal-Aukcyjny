-- Pokolenie sesji: podbijane przy wylogowaniu i zmianie hasła, unieważnia
-- wcześniej wydane tokeny JWT.
ALTER TABLE "User" ADD COLUMN "sessionEpoch" INTEGER NOT NULL DEFAULT 0;
