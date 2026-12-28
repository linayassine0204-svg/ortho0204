-- CreateEnum
CREATE TYPE "Sexe" AS ENUM ('FEMININ', 'MASCULIN');

-- AlterTable
ALTER TABLE "patient" ADD COLUMN "sexe" "Sexe";
