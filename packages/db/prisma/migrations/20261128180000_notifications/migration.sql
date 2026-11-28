-- CreateEnum
CREATE TYPE "CanalNotification" AS ENUM ('PUSH', 'EMAIL');

-- CreateEnum
CREATE TYPE "TypeNotification" AS ENUM ('RAPPEL', 'CONSEIL', 'MESSAGE', 'INVITATION', 'ALERTE_INACTIVITE');

-- CreateEnum
CREATE TYPE "StatutNotification" AS ENUM ('EN_ATTENTE', 'ENVOYE', 'IGNORE', 'ECHEC');

-- CreateTable
CREATE TABLE "preferences_notification" (
    "userId" TEXT NOT NULL,
    "toutCouper" BOOLEAN NOT NULL DEFAULT false,
    "rappelJours" "JourSemaine"[],
    "rappelHeure" TEXT,
    "pushConseils" BOOLEAN NOT NULL DEFAULT true,
    "pushMessages" BOOLEAN NOT NULL DEFAULT true,
    "emails" BOOLEAN NOT NULL DEFAULT true,
    "alertesInactivite" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "preferences_notification_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "appareil_push" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "jeton" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appareil_push_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "envoi_notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "patientId" TEXT,
    "canal" "CanalNotification" NOT NULL,
    "type" "TypeNotification" NOT NULL,
    "cle" TEXT NOT NULL,
    "statut" "StatutNotification" NOT NULL DEFAULT 'EN_ATTENTE',
    "tentatives" INTEGER NOT NULL DEFAULT 0,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "envoyeLe" TIMESTAMP(3),

    CONSTRAINT "envoi_notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "appareil_push_jeton_key" ON "appareil_push"("jeton");

-- CreateIndex
CREATE INDEX "appareil_push_userId_idx" ON "appareil_push"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "envoi_notification_cle_key" ON "envoi_notification"("cle");

-- CreateIndex
CREATE INDEX "envoi_notification_statut_creeLe_idx" ON "envoi_notification"("statut", "creeLe");

-- CreateIndex
CREATE INDEX "envoi_notification_userId_idx" ON "envoi_notification"("userId");

-- AddForeignKey
ALTER TABLE "preferences_notification" ADD CONSTRAINT "preferences_notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appareil_push" ADD CONSTRAINT "appareil_push_userId_fkey" FOREIGN KEY ("userId") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envoi_notification" ADD CONSTRAINT "envoi_notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Heure du rappel au format HH:MM ; tentatives positives.
ALTER TABLE "preferences_notification" ADD CONSTRAINT "preferences_heure_check" CHECK ("rappelHeure" IS NULL OR "rappelHeure" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
ALTER TABLE "envoi_notification" ADD CONSTRAINT "envoi_tentatives_check" CHECK ("tentatives" >= 0);
