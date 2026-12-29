-- AlterTable
ALTER TABLE "patient" DROP COLUMN "prochaineSeance";

-- CreateTable
CREATE TABLE "rendez_vous" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "orthoId" TEXT NOT NULL,
    "debut" TIMESTAMP(3) NOT NULL,
    "dureeMinutes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rendez_vous_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rendez_vous_orthoId_debut_idx" ON "rendez_vous"("orthoId", "debut");

-- CreateIndex
CREATE INDEX "rendez_vous_patientId_debut_idx" ON "rendez_vous"("patientId", "debut");

-- AddForeignKey
ALTER TABLE "rendez_vous" ADD CONSTRAINT "rendez_vous_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rendez_vous" ADD CONSTRAINT "rendez_vous_orthoId_fkey" FOREIGN KEY ("orthoId") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Durée raisonnable (15 min à 3 h)
ALTER TABLE "rendez_vous" ADD CONSTRAINT "rendez_vous_duree_check" CHECK ("dureeMinutes" BETWEEN 15 AND 180);
